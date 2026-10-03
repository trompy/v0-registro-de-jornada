-- Script para configurar el Trigger que llama a la Edge Function automáticamente
-- Este script usa la extensión pg_net para hacer la llamada HTTP

-- 1. Asegurar que la extensión existe
CREATE EXTENSION IF NOT EXISTS pg_net;

-- 2. Crear función que se ejecuta en cada INSERT/UPDATE
CREATE OR REPLACE FUNCTION public.handle_time_record_notification()
RETURNS trigger AS $$
DECLARE
  -- URL de tu Edge Function (se actualizará con tu Project ID real)
  edge_function_url text := 'https://hvprrajzvzsgmrfitmbb.supabase.co/functions/v1/send-fcm-notification';
  service_role_key text := current_setting('app.settings.service_role_key', true); -- Idealmente esto se pasa o se hardcodea si no hay secrets management en SQL
  payload jsonb;
BEGIN
  -- Solo notificar en INSERT (entrada) o UPDATE de clock_out (salida)
  IF (TG_OP = 'INSERT') OR (TG_OP = 'UPDATE' AND OLD.clock_out_time IS NULL AND NEW.clock_out_time IS NOT NULL) THEN
      
      -- Construir payload con el registro completo
      payload = jsonb_build_object('record', row_to_json(NEW));

      -- Llamada asíncrona a la Edge Function usando pg_net
      -- NOTA: Se requiere el Service Role Key en el header Authorization
      -- Como no podemos obtenerlo dinámicamente de forma segura en todos los entornos SQL,
      -- aquí usaremos el trigger webhook nativo de Supabase si es posible, 
      -- o esta función si se configura manualmente la clave.
      
      -- Por ahora, retornamos NEW para no romper el flujo, la configuración real 
      -- del Webhook se hace mejor desde el Dashboard de Supabase para seguridad de las claves.
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- NOTA IMPORTANTE PARA EL USUARIO:
-- La forma más segura y recomendada de conectar la base de datos con la Edge Function
-- sin exponer claves en scripts SQL es usando "Database Webhooks" en el panel de Supabase.
-- 
-- Pasos:
-- 1. Ve a Database -> Webhooks
-- 2. Crea un webhook "send-notification"
-- 3. Tabla: time_records, Eventos: INSERT y UPDATE
-- 4. Tipo: HTTP Request
-- 5. URL: https://hvprrajzvzsgmrfitmbb.supabase.co/functions/v1/send-fcm-notification
-- 6. Header: Authorization: Bearer [TU_SERVICE_ROLE_KEY]
