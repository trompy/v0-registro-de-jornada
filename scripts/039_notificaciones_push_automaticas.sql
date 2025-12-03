-- Script completo para activar notificaciones push a administradores
-- NO requiere configuración manual en Supabase Dashboard
-- Usa la API de Next.js para enviar notificaciones

-- PASO 1: Crear tabla de cola de notificaciones pendientes
CREATE TABLE IF NOT EXISTS notification_queue (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  user_id UUID NOT NULL, -- El empleado que fichó
  admin_ids UUID[] NOT NULL, -- Los admins que deben recibir la notificación
  notification_type TEXT NOT NULL CHECK (notification_type IN ('clock_in', 'clock_out')),
  employee_name TEXT NOT NULL,
  work_center_name TEXT NOT NULL,
  clock_time TIMESTAMP WITH TIME ZONE NOT NULL,
  hours_worked NUMERIC, -- Solo para clock_out
  processed BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  processed_at TIMESTAMP WITH TIME ZONE
);

-- Índices para mejorar rendimiento
CREATE INDEX IF NOT EXISTS idx_notification_queue_processed 
  ON notification_queue(processed, created_at) 
  WHERE NOT processed;

CREATE INDEX IF NOT EXISTS idx_notification_queue_company 
  ON notification_queue(company_id);

-- RLS para la tabla notification_queue
ALTER TABLE notification_queue ENABLE ROW LEVEL SECURITY;

-- Solo admins pueden ver notificaciones de su empresa
CREATE POLICY "Admins can view company notifications"
  ON notification_queue FOR SELECT
  USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid() AND role = 'admin'
    )
  );

-- Sistema puede insertar notificaciones
CREATE POLICY "System can insert notifications"
  ON notification_queue FOR INSERT
  WITH CHECK (true);

-- Sistema puede marcar como procesadas
CREATE POLICY "System can update notifications"
  ON notification_queue FOR UPDATE
  USING (true);

-- PASO 2: Función para agregar notificación de entrada a la cola
CREATE OR REPLACE FUNCTION queue_clock_in_notification()
RETURNS TRIGGER AS $$
DECLARE
  admin_ids UUID[];
  user_name TEXT;
  center_name TEXT;
BEGIN
  -- Obtener nombre del empleado
  SELECT full_name INTO user_name FROM profiles WHERE id = NEW.user_id;
  
  -- Obtener nombre del centro
  SELECT name INTO center_name FROM work_centers WHERE id = NEW.work_center_id;
  
  -- Obtener IDs de todos los admins de la empresa (excepto el usuario actual si es admin)
  SELECT ARRAY_AGG(id) INTO admin_ids 
  FROM profiles 
  WHERE company_id = NEW.company_id 
    AND role = 'admin' 
    AND id != NEW.user_id
    AND is_active = true;
  
  -- Si hay admins, agregar a la cola
  IF admin_ids IS NOT NULL AND array_length(admin_ids, 1) > 0 THEN
    INSERT INTO notification_queue (
      company_id,
      user_id,
      admin_ids,
      notification_type,
      employee_name,
      work_center_name,
      clock_time
    ) VALUES (
      NEW.company_id,
      NEW.user_id,
      admin_ids,
      'clock_in',
      COALESCE(user_name, 'Empleado'),
      COALESCE(center_name, 'Centro desconocido'),
      NEW.clock_in_time
    );
    
    RAISE NOTICE 'Notificación de entrada agregada a la cola para % admins', array_length(admin_ids, 1);
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- PASO 3: Función para agregar notificación de salida a la cola
CREATE OR REPLACE FUNCTION queue_clock_out_notification()
RETURNS TRIGGER AS $$
DECLARE
  admin_ids UUID[];
  user_name TEXT;
  center_name TEXT;
  hours_worked NUMERIC;
BEGIN
  -- Solo ejecutar si realmente se actualizó clock_out_time
  IF NEW.clock_out_time IS NOT NULL AND (OLD.clock_out_time IS NULL OR OLD.clock_out_time != NEW.clock_out_time) THEN
    
    -- Obtener nombre del empleado
    SELECT full_name INTO user_name FROM profiles WHERE id = NEW.user_id;
    
    -- Obtener nombre del centro
    SELECT name INTO center_name FROM work_centers WHERE id = NEW.work_center_id;
    
    -- Calcular horas trabajadas
    hours_worked := ROUND(EXTRACT(EPOCH FROM (NEW.clock_out_time - NEW.clock_in_time)) / 3600, 2);
    
    -- Obtener IDs de todos los admins de la empresa
    SELECT ARRAY_AGG(id) INTO admin_ids 
    FROM profiles 
    WHERE company_id = NEW.company_id 
      AND role = 'admin' 
      AND id != NEW.user_id
      AND is_active = true;
    
    -- Si hay admins, agregar a la cola
    IF admin_ids IS NOT NULL AND array_length(admin_ids, 1) > 0 THEN
      INSERT INTO notification_queue (
        company_id,
        user_id,
        admin_ids,
        notification_type,
        employee_name,
        work_center_name,
        clock_time,
        hours_worked
      ) VALUES (
        NEW.company_id,
        NEW.user_id,
        admin_ids,
        'clock_out',
        COALESCE(user_name, 'Empleado'),
        COALESCE(center_name, 'Centro desconocido'),
        NEW.clock_out_time,
        hours_worked
      );
      
      RAISE NOTICE 'Notificación de salida agregada a la cola para % admins', array_length(admin_ids, 1);
    END IF;
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- PASO 4: Eliminar triggers antiguos si existen
DROP TRIGGER IF EXISTS trigger_notify_clock_in ON time_records;
DROP TRIGGER IF EXISTS trigger_notify_clock_out ON time_records;
DROP TRIGGER IF EXISTS trigger_notify_admin_clock_in ON time_records;
DROP TRIGGER IF EXISTS trigger_notify_admin_clock_out ON time_records;
DROP TRIGGER IF EXISTS trigger_queue_clock_in_notification ON time_records;
DROP TRIGGER IF EXISTS trigger_queue_clock_out_notification ON time_records;

-- PASO 5: Crear nuevos triggers
CREATE TRIGGER trigger_queue_clock_in_notification
  AFTER INSERT ON time_records
  FOR EACH ROW
  EXECUTE FUNCTION queue_clock_in_notification();

CREATE TRIGGER trigger_queue_clock_out_notification
  AFTER UPDATE ON time_records
  FOR EACH ROW
  EXECUTE FUNCTION queue_clock_out_notification();

-- PASO 6: Función para limpiar notificaciones antiguas (ejecutar periódicamente)
CREATE OR REPLACE FUNCTION cleanup_old_notifications()
RETURNS void AS $$
BEGIN
  -- Eliminar notificaciones procesadas de más de 7 días
  DELETE FROM notification_queue 
  WHERE processed = true 
    AND processed_at < NOW() - INTERVAL '7 days';
    
  RAISE NOTICE 'Notificaciones antiguas eliminadas';
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- PASO 7: Verificación final
SELECT 'Sistema de notificaciones push configurado correctamente' AS status;

-- Mostrar triggers activos
SELECT 
  trigger_name,
  event_manipulation,
  event_object_table
FROM information_schema.triggers
WHERE trigger_name IN ('trigger_queue_clock_in_notification', 'trigger_queue_clock_out_notification')
ORDER BY trigger_name;

-- Mostrar resumen
SELECT 
  'Triggers creados' AS componente,
  COUNT(*) AS cantidad
FROM information_schema.triggers
WHERE trigger_name IN ('trigger_queue_clock_in_notification', 'trigger_queue_clock_out_notification')
UNION ALL
SELECT 
  'Tabla notification_queue' AS componente,
  CASE WHEN EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'notification_queue') 
    THEN 1 ELSE 0 
  END AS cantidad;
