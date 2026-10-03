-- Trigger para enviar notificaciones FCM cuando hay fichajes
-- Este trigger debe ejecutarse en Supabase después de crear la Edge Function

-- Función que se ejecuta al insertar/actualizar en time_records
CREATE OR REPLACE FUNCTION notify_clock_event()
RETURNS TRIGGER AS $$
BEGIN
  -- Llamar a la Edge Function de forma asíncrona
  PERFORM net.http_post(
    url := current_setting('app.supabase_url') || '/functions/v1/send-clock-notification',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || current_setting('app.supabase_service_role_key')
    ),
    body := jsonb_build_object('record', row_to_json(NEW))
  );
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Trigger para fichajes de entrada (INSERT)
DROP TRIGGER IF EXISTS trigger_clock_in_notification ON time_records;
CREATE TRIGGER trigger_clock_in_notification
  AFTER INSERT ON time_records
  FOR EACH ROW
  EXECUTE FUNCTION notify_clock_event();

-- Trigger para fichajes de salida (UPDATE con clock_out_time)
DROP TRIGGER IF EXISTS trigger_clock_out_notification ON time_records;
CREATE TRIGGER trigger_clock_out_notification
  AFTER UPDATE ON time_records
  FOR EACH ROW
  WHEN (OLD.clock_out_time IS NULL AND NEW.clock_out_time IS NOT NULL)
  EXECUTE FUNCTION notify_clock_event();
