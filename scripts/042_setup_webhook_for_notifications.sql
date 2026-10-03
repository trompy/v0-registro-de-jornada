-- Configurar webhook para notificaciones de fichaje
-- Este script debe ejecutarse desde el SQL Editor de Supabase

-- 1. Habilitar la extensión pg_net si no está habilitada
CREATE EXTENSION IF NOT EXISTS pg_net;

-- 2. Eliminar trigger anterior si existe
DROP TRIGGER IF EXISTS notify_admin_clock_trigger ON time_records;
DROP FUNCTION IF EXISTS notify_admin_on_clock();

-- 3. Crear función mejorada que llama a la Edge Function
CREATE OR REPLACE FUNCTION notify_admin_on_clock()
RETURNS TRIGGER AS $$
DECLARE
  request_id bigint;
BEGIN
  -- Realizar llamada HTTP a la Edge Function
  -- IMPORTANTE: Reemplaza YOUR_SERVICE_ROLE_KEY_HERE con tu clave real
  SELECT net.http_post(
    url := 'https://hvprrajzvzsgmrfitmbb.supabase.co/functions/v1/send-fcm-notification',
    headers := '{"Content-Type": "application/json", "Authorization": "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imh2cHJyYWp6dnpzZ21yZml0bWJiIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc2MTAzNjA2NSwiZXhwIjoyMDc2NjEyMDY1fQ.vqNM3B8zI4NNDk5xiAnb88vpiojE6Vwt5rxCBnyXWXA"}'::jsonb,
    body := jsonb_build_object(
      'type', TG_OP,
      'table', TG_TABLE_NAME,
      'record', row_to_json(NEW),
      'old_record', CASE WHEN TG_OP = 'UPDATE' THEN row_to_json(OLD) ELSE NULL END
    )
  ) INTO request_id;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 4. Crear trigger
CREATE TRIGGER notify_admin_clock_trigger
AFTER INSERT OR UPDATE ON time_records
FOR EACH ROW
WHEN (NEW.clock_in_time IS NOT NULL)
EXECUTE FUNCTION notify_admin_on_clock();

-- 5. Dar permisos
GRANT EXECUTE ON FUNCTION notify_admin_on_clock() TO authenticated;
GRANT EXECUTE ON FUNCTION notify_admin_on_clock() TO service_role;
