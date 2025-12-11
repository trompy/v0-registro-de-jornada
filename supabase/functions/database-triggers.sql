-- Trigger para enviar notificación cuando un empleado ficha entrada
CREATE OR REPLACE FUNCTION notify_clock_in()
RETURNS TRIGGER AS $$
DECLARE
  admin_ids UUID[];
  user_name TEXT;
  center_name TEXT;
BEGIN
  -- Obtener nombre del usuario
  SELECT full_name INTO user_name FROM profiles WHERE id = NEW.user_id;
  
  -- Obtener nombre del centro
  SELECT name INTO center_name FROM work_centers WHERE id = NEW.work_center_id;
  
  -- Obtener IDs de admins de la empresa
  SELECT ARRAY_AGG(id) INTO admin_ids 
  FROM profiles 
  WHERE company_id = NEW.company_id AND role = 'admin';
  
  -- Llamar a la Edge Function para enviar notificaciones
  PERFORM net.http_post(
    url := current_setting('app.supabase_url') || '/functions/v1/send-fcm-notification',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || current_setting('app.supabase_service_role_key')
    ),
    body := jsonb_build_object(
      'userIds', admin_ids,
      'title', 'Fichaje de Entrada',
      'body', user_name || ' ha fichado entrada en ' || center_name,
      'data', jsonb_build_object(
        'type', 'clock_in',
        'user_id', NEW.user_id,
        'work_center_id', NEW.work_center_id
      )
    )
  );
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger para enviar notificación cuando un empleado ficha salida
CREATE OR REPLACE FUNCTION notify_clock_out()
RETURNS TRIGGER AS $$
DECLARE
  admin_ids UUID[];
  user_name TEXT;
  center_name TEXT;
  hours_worked TEXT;
BEGIN
  -- Solo ejecutar si se actualiza clock_out_time
  IF NEW.clock_out_time IS NOT NULL AND OLD.clock_out_time IS NULL THEN
    -- Obtener nombre del usuario
    SELECT full_name INTO user_name FROM profiles WHERE id = NEW.user_id;
    
    -- Obtener nombre del centro
    SELECT name INTO center_name FROM work_centers WHERE id = NEW.work_center_id;
    
    -- Calcular horas trabajadas
    hours_worked := ROUND(EXTRACT(EPOCH FROM (NEW.clock_out_time - NEW.clock_in_time)) / 3600, 2)::TEXT;
    
    -- Obtener IDs de admins de la empresa
    SELECT ARRAY_AGG(id) INTO admin_ids 
    FROM profiles 
    WHERE company_id = NEW.company_id AND role = 'admin';
    
    -- Llamar a la Edge Function
    PERFORM net.http_post(
      url := current_setting('app.supabase_url') || '/functions/v1/send-fcm-notification',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || current_setting('app.supabase_service_role_key')
      ),
      body := jsonb_build_object(
        'userIds', admin_ids,
        'title', 'Fichaje de Salida',
        'body', user_name || ' ha fichado salida de ' || center_name || ' (' || hours_worked || 'h trabajadas)',
        'data', jsonb_build_object(
          'type', 'clock_out',
          'user_id', NEW.user_id,
          'work_center_id', NEW.work_center_id,
          'hours_worked', hours_worked
        )
      )
    );
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Crear triggers
DROP TRIGGER IF EXISTS trigger_notify_clock_in ON time_records;
CREATE TRIGGER trigger_notify_clock_in
  AFTER INSERT ON time_records
  FOR EACH ROW
  EXECUTE FUNCTION notify_clock_in();

DROP TRIGGER IF EXISTS trigger_notify_clock_out ON time_records;
CREATE TRIGGER trigger_notify_clock_out
  AFTER UPDATE ON time_records
  FOR EACH ROW
  EXECUTE FUNCTION notify_clock_out();

COMMENT ON FUNCTION notify_clock_in IS 'Envía notificación FCM a admins cuando empleado ficha entrada';
COMMENT ON FUNCTION notify_clock_out IS 'Envía notificación FCM a admins cuando empleado ficha salida';
