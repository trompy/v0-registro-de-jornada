-- Habilitar la extensión pg_net si no está habilitada (ya verificamos que sí, pero por seguridad)
CREATE EXTENSION IF NOT EXISTS pg_net;

-- Crear la función que invoca a la Edge Function
CREATE OR REPLACE FUNCTION public.handle_new_time_entry()
RETURNS TRIGGER AS $$
DECLARE
  project_url TEXT := 'https://hvprrajzvzsgmrfitmbb.supabase.co'; -- URL de tu proyecto
  service_role_key TEXT := current_setting('app.settings.service_role_key', true); -- Necesitarás configurar esto o hardcodearlo si es seguro en tu contexto (mejor usar secrets)
  -- Alternativa: Usar net.http_post directamente con la URL de la función
BEGIN
  -- Llamar a la Edge Function send-fcm-notification
  PERFORM net.http_post(
    url := project_url || '/functions/v1/send-fcm-notification',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || service_role_key -- Esto requiere que configures el secreto o uses la anon key si la función es pública (no recomendado para admin)
    ),
    body := jsonb_build_object(
      'record', row_to_json(NEW),
      'type', 'CLOCK_IN' -- O lógica para determinar el tipo
    )
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Crear el trigger
DROP TRIGGER IF EXISTS on_time_entry_created ON public.time_entries;
CREATE TRIGGER on_time_entry_created
  AFTER INSERT ON public.time_entries
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_time_entry();
