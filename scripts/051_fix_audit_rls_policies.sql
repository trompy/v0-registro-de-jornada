-- ============================================
-- FIX: RLS Policies para geolocation_consent_audit
-- Permitir inserts desde triggers del sistema
-- ============================================

-- Eliminar políticas restrictivas existentes
DROP POLICY IF EXISTS "consent_audit_insert_own" ON public.geolocation_consent_audit;
DROP POLICY IF EXISTS "consent_audit_insert_admin" ON public.geolocation_consent_audit;

-- Política para permitir INSERT desde funciones del sistema (triggers)
CREATE POLICY "consent_audit_insert_system"
  ON public.geolocation_consent_audit FOR INSERT
  WITH CHECK (true);

-- También permitir INSERT manual desde usuarios (opcional, para debugging)
CREATE POLICY "consent_audit_insert_own"
  ON public.geolocation_consent_audit FOR INSERT
  WITH CHECK (auth.uid() = user_id OR public.is_admin(auth.uid()));

-- Comentario explicativo
COMMENT ON POLICY "consent_audit_insert_system" ON public.geolocation_consent_audit 
IS 'Permite inserts desde triggers del sistema sin restricciones RLS';
