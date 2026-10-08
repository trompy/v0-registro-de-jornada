-- ============================================================================
-- push_outbox: cola de notificaciones entregables por el servicio nativo
-- Fecha aplicado: 2026-10-08 (producción, vía Python/psycopg)
--
-- Motivo: en dispositivos sin Google Play Services (Huawei P40) FCM/HMS no
-- siempre está disponible. El LocationService ya vive 24/7 en primer plano,
-- así que consultamos esta cola cada 60s y mostramos la notificación local.
--
-- Flujo: trigger notify_company_admins_fcm() INSERTA aquí (además de llamar
--        a pg_net -> edge function send-fcm-notification para canales FCM/web)
--      -> LocationService.poll get_my_pending_pushes() -> notificación local
--      -> mark_push_delivered()
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.push_outbox (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  delivered BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  delivered_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_push_outbox_pending
  ON public.push_outbox (user_id, delivered, created_at DESC);

-- RLS activo SIN políticas: acceso directo denegado; solo via RPCs de abajo
ALTER TABLE public.push_outbox ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.push_outbox FROM anon, authenticated;

-- Lectura de pendientes (15 min de ventana para no reenviar avisos viejos)
CREATE OR REPLACE FUNCTION public.get_my_pending_pushes(p_user_id uuid, p_limit int DEFAULT 10)
RETURNS SETOF public.push_outbox
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT * FROM public.push_outbox
  WHERE user_id = p_user_id
    AND delivered = false
    AND created_at > now() - interval '15 minutes'
  ORDER BY created_at ASC
  LIMIT p_limit;
$$;

-- Marcado de entregados (id + usuario, para que nadie marque ajenos)
CREATE OR REPLACE FUNCTION public.mark_push_delivered(p_ids uuid[], p_user_id uuid)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  UPDATE public.push_outbox
  SET delivered = true, delivered_at = now()
  WHERE id = ANY(p_ids) AND user_id = p_user_id AND delivered = false;
$$;

GRANT EXECUTE ON FUNCTION public.get_my_pending_pushes(uuid, int) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mark_push_delivered(uuid[], uuid) TO anon, authenticated;

-- ----------------------------------------------------------------------------
-- Parche dentro de notify_company_admins_fcm() (4ª generación, ya existente):
-- insertar en push_outbox ANTES del net.http_post, dentro del mismo bloque
-- BEGIN/EXCEPTION, con v_admin_ids = admins activos + el propio usuario que
-- ficha (parche de destinatarios aplicado también el 2026-10-08):
--
--   insert into public.push_outbox (company_id, user_id, title, body)
--   select v_company_id, value::uuid, v_title, v_body
--   from jsonb_array_elements_text(v_admin_ids);
-- ----------------------------------------------------------------------------
