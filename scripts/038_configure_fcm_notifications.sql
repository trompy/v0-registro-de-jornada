-- Script para configurar notificaciones push FCM a administradores
-- Este script configura los triggers que envían notificaciones cuando un empleado ficha

-- PASO 1: Habilitar la extensión pg_net (si no está habilitada)
CREATE EXTENSION IF NOT EXISTS pg_net;

-- PASO 2: Configurar variables de entorno para los triggers
-- Estas se configuran desde el panel de Supabase → Project Settings → Database → Connection Pooling
-- Necesitas agregar:
--   app.supabase_url = https://tu-proyecto.supabase.co
--   app.supabase_service_role_key = tu-service-role-key

-- PASO 3: Función para enviar notificación cuando un empleado ficha entrada
CREATE OR REPLACE FUNCTION notify_admin_on_clock_in()
RETURNS TRIGGER AS $$
DECLARE
  admin_ids UUID[];
  user_name TEXT;
  center_name TEXT;
  supabase_url TEXT;
  service_key TEXT;
BEGIN
  -- Obtener configuración
  supabase_url := current_setting('app.supabase_url', true);
  service_key := current_setting('app.supabase_service_role_key', true);
  
  -- Validar configuración
  IF supabase_url IS NULL OR service_key IS NULL THEN
    RAISE NOTICE 'Configuración FCM no disponible. Las notificaciones no se enviarán.';
    RETURN NEW;
  END IF;
  
  -- Obtener nombre del empleado
  SELECT full_name INTO user_name FROM profiles WHERE id = NEW.user_id;
  
  -- Obtener nombre del centro
  SELECT name INTO center_name FROM work_centers WHERE id = NEW.work_center_id;
  
  -- Obtener IDs de todos los admins de la empresa
  SELECT ARRAY_AGG(id) INTO admin_ids 
  FROM profiles 
  WHERE company_id = NEW.company_id AND role = 'admin' AND id != NEW.user_id;
  
  -- Si hay admins, enviar notificación
  IF admin_ids IS NOT NULL AND array_length(admin_ids, 1) > 0 THEN
    PERFORM net.http_post(
      url := supabase_url || '/functions/v1/send-fcm-notification',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || service_key
      ),
      body := jsonb_build_object(
        'userIds', admin_ids,
        'title', '✅ Fichaje de Entrada',
        'body', user_name || ' ha fichado entrada en ' || center_name || ' a las ' || 
                to_char(NEW.clock_in_time AT TIME ZONE 'Europe/Madrid', 'HH24:MI'),
        'data', jsonb_build_object(
          'type', 'clock_in',
          'user_id', NEW.user_id::TEXT,
          'work_center_id', NEW.work_center_id::TEXT,
          'time_record_id', NEW.id::TEXT
        )
      )
    );
    
    RAISE NOTICE 'Notificación de fichaje de entrada enviada a % admins', array_length(admin_ids, 1);
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- PASO 4: Función para enviar notificación cuando un empleado ficha salida
CREATE OR REPLACE FUNCTION notify_admin_on_clock_out()
RETURNS TRIGGER AS $$
DECLARE
  admin_ids UUID[];
  user_name TEXT;
  center_name TEXT;
  hours_worked NUMERIC;
  supabase_url TEXT;
  service_key TEXT;
BEGIN
  -- Solo ejecutar si realmente se actualizó clock_out_time
  IF NEW.clock_out_time IS NOT NULL AND (OLD.clock_out_time IS NULL OR OLD.clock_out_time != NEW.clock_out_time) THEN
    
    -- Obtener configuración
    supabase_url := current_setting('app.supabase_url', true);
    service_key := current_setting('app.supabase_service_role_key', true);
    
    -- Validar configuración
    IF supabase_url IS NULL OR service_key IS NULL THEN
      RAISE NOTICE 'Configuración FCM no disponible. Las notificaciones no se enviarán.';
      RETURN NEW;
    END IF;
    
    -- Obtener nombre del empleado
    SELECT full_name INTO user_name FROM profiles WHERE id = NEW.user_id;
    
    -- Obtener nombre del centro
    SELECT name INTO center_name FROM work_centers WHERE id = NEW.work_center_id;
    
    -- Calcular horas trabajadas
    hours_worked := ROUND(EXTRACT(EPOCH FROM (NEW.clock_out_time - NEW.clock_in_time)) / 3600, 2);
    
    -- Obtener IDs de todos los admins de la empresa
    SELECT ARRAY_AGG(id) INTO admin_ids 
    FROM profiles 
    WHERE company_id = NEW.company_id AND role = 'admin' AND id != NEW.user_id;
    
    -- Si hay admins, enviar notificación
    IF admin_ids IS NOT NULL AND array_length(admin_ids, 1) > 0 THEN
      PERFORM net.http_post(
        url := supabase_url || '/functions/v1/send-fcm-notification',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'Authorization', 'Bearer ' || service_key
        ),
        body := jsonb_build_object(
          'userIds', admin_ids,
          'title', '🏁 Fichaje de Salida',
          'body', user_name || ' ha fichado salida de ' || center_name || ' a las ' || 
                  to_char(NEW.clock_out_time AT TIME ZONE 'Europe/Madrid', 'HH24:MI') || 
                  '. ' || hours_worked || 'h trabajadas',
          'data', jsonb_build_object(
            'type', 'clock_out',
            'user_id', NEW.user_id::TEXT,
            'work_center_id', NEW.work_center_id::TEXT,
            'time_record_id', NEW.id::TEXT,
            'hours_worked', hours_worked::TEXT
          )
        )
      );
      
      RAISE NOTICE 'Notificación de fichaje de salida enviada a % admins', array_length(admin_ids, 1);
    END IF;
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- PASO 5: Eliminar triggers antiguos si existen
DROP TRIGGER IF EXISTS trigger_notify_clock_in ON time_records;
DROP TRIGGER IF EXISTS trigger_notify_clock_out ON time_records;
DROP TRIGGER IF EXISTS trigger_notify_admin_clock_in ON time_records;
DROP TRIGGER IF EXISTS trigger_notify_admin_clock_out ON time_records;

-- PASO 6: Crear triggers para fichajes
CREATE TRIGGER trigger_notify_admin_clock_in
  AFTER INSERT ON time_records
  FOR EACH ROW
  EXECUTE FUNCTION notify_admin_on_clock_in();

CREATE TRIGGER trigger_notify_admin_clock_out
  AFTER UPDATE ON time_records
  FOR EACH ROW
  EXECUTE FUNCTION notify_admin_on_clock_out();

-- PASO 7: Verificación
SELECT 'Triggers de notificaciones FCM configurados correctamente' AS status;

-- Mostrar triggers activos
SELECT 
  trigger_name,
  event_manipulation,
  event_object_table,
  action_statement
FROM information_schema.triggers
WHERE trigger_name IN ('trigger_notify_admin_clock_in', 'trigger_notify_admin_clock_out');
