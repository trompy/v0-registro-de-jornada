-- Script para limpiar triggers duplicados y dejar solo uno funcional
-- Versión: 1.0

-- 1. Eliminar todos los triggers duplicados
DROP TRIGGER IF EXISTS notify_admin_clock_trigger ON time_records;
DROP TRIGGER IF EXISTS trigger_notify_admin_clock_in ON time_records;
DROP TRIGGER IF EXISTS trigger_notify_admin_clock_out ON time_records;

-- 2. Eliminar funciones antiguas
DROP FUNCTION IF EXISTS notify_admin_on_clock_in();
DROP FUNCTION IF EXISTS notify_admin_on_clock_out();

-- 3. Asegurarnos de que la función principal existe y está actualizada
CREATE OR REPLACE FUNCTION notify_admin_on_clock()
RETURNS TRIGGER AS $$
DECLARE
  request_id bigint;
BEGIN
  -- Llamar a la Edge Function con la service_role_key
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

-- 4. Crear UN SOLO trigger para INSERT y UPDATE
CREATE TRIGGER notify_admin_clock_trigger
  AFTER INSERT OR UPDATE ON time_records
  FOR EACH ROW
  EXECUTE FUNCTION notify_admin_on_clock();

-- Verificar que todo quedó bien
SELECT 
  trigger_name,
  event_manipulation,
  action_statement
FROM information_schema.triggers
WHERE event_object_table = 'time_records'
ORDER BY trigger_name;
