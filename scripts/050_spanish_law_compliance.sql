-- ============================================
-- ADAPTACIÓN A LEGISLACIÓN ESPAÑOLA
-- Real Decreto-ley 8/2019 + Requisitos 2025
-- ============================================

-- 1. AGREGAR CAMPOS OBLIGATORIOS A TIME_RECORDS
-- =============================================

-- Modalidad de trabajo (presencial/remoto/híbrido)
ALTER TABLE public.time_records
ADD COLUMN IF NOT EXISTS work_modality VARCHAR(50) 
CHECK (work_modality IN ('presencial', 'remoto', 'hibrido'))
DEFAULT 'presencial';

-- Tipo de horas (ordinarias/extraordinarias/nocturnas)
ALTER TABLE public.time_records
ADD COLUMN IF NOT EXISTS hours_type VARCHAR(50)
CHECK (hours_type IN ('ordinarias', 'extraordinarias', 'nocturnas'))
DEFAULT 'ordinarias';

-- Campos para registro de pausas
ALTER TABLE public.time_records
ADD COLUMN IF NOT EXISTS break_minutes INTEGER DEFAULT 0,
ADD COLUMN IF NOT EXISTS break_start_time TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS break_end_time TIMESTAMPTZ;

-- Campos para auditoría de consentimiento de geolocalización
ALTER TABLE public.time_records
ADD COLUMN IF NOT EXISTS geolocation_consent_given BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS geolocation_consent_version VARCHAR(50) DEFAULT 'v1.0';

-- Comentarios para documentación
COMMENT ON COLUMN public.time_records.work_modality IS 'Modalidad de trabajo según legislación española: presencial, remoto o híbrido';
COMMENT ON COLUMN public.time_records.hours_type IS 'Clasificación de horas según legislación española: ordinarias, extraordinarias o nocturnas';
COMMENT ON COLUMN public.time_records.break_minutes IS 'Minutos totales de pausa/descanso';
COMMENT ON COLUMN public.time_records.geolocation_consent_given IS 'Si el empleado dio consentimiento de geolocalización al momento del fichaje';
COMMENT ON COLUMN public.time_records.geolocation_consent_version IS 'Versión del consentimiento de geolocalización activo';


-- 2. TABLA DE CONSENTIMIENTOS DE GEOLOCALIZACIÓN
-- ==============================================

CREATE TABLE IF NOT EXISTS public.geolocation_consents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  consent_given BOOLEAN NOT NULL DEFAULT false,
  consent_date TIMESTAMPTZ,
  consent_revoked_date TIMESTAMPTZ,
  consent_method VARCHAR(100) DEFAULT 'app_interface',
  ip_address INET,
  user_agent TEXT,
  consent_text TEXT,
  valid BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Índices para mejor performance
CREATE INDEX IF NOT EXISTS idx_geolocation_consents_user_id ON public.geolocation_consents(user_id);
CREATE INDEX IF NOT EXISTS idx_geolocation_consents_company_id ON public.geolocation_consents(company_id);
CREATE INDEX IF NOT EXISTS idx_geolocation_consents_valid ON public.geolocation_consents(valid);

-- Constraint: solo un consentimiento activo por usuario/empresa
CREATE UNIQUE INDEX IF NOT EXISTS unique_active_consent 
ON public.geolocation_consents(user_id, company_id) 
WHERE valid = true;

-- RLS Policies
ALTER TABLE public.geolocation_consents ENABLE ROW LEVEL SECURITY;

CREATE POLICY "geolocation_consents_select_own"
  ON public.geolocation_consents FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "geolocation_consents_select_admin"
  ON public.geolocation_consents FOR SELECT
  USING (public.is_admin(auth.uid()));

CREATE POLICY "geolocation_consents_insert_own"
  ON public.geolocation_consents FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "geolocation_consents_update_own"
  ON public.geolocation_consents FOR UPDATE
  USING (auth.uid() = user_id);

-- Comentarios
COMMENT ON TABLE public.geolocation_consents IS 'Registro de consentimientos informados de geolocalización según RGPD y LOPD';
COMMENT ON COLUMN public.geolocation_consents.consent_method IS 'Método de obtención del consentimiento: app_interface, paper, email';
COMMENT ON COLUMN public.geolocation_consents.valid IS 'Si el consentimiento está activo o ha sido revocado';


-- 3. TABLA DE AUDITORÍA DE CONSENTIMIENTOS
-- ========================================

CREATE TABLE IF NOT EXISTS public.geolocation_consent_audit (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  consent_id UUID REFERENCES public.geolocation_consents(id) ON DELETE CASCADE,
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  action VARCHAR(50) CHECK (action IN ('granted', 'revoked', 'requested', 'expired', 'viewed')),
  action_date TIMESTAMPTZ DEFAULT NOW(),
  ip_address INET,
  user_agent TEXT,
  notes TEXT
);

CREATE INDEX IF NOT EXISTS idx_consent_audit_user_id ON public.geolocation_consent_audit(user_id);
CREATE INDEX IF NOT EXISTS idx_consent_audit_consent_id ON public.geolocation_consent_audit(consent_id);
CREATE INDEX IF NOT EXISTS idx_consent_audit_action_date ON public.geolocation_consent_audit(action_date);

-- RLS
ALTER TABLE public.geolocation_consent_audit ENABLE ROW LEVEL SECURITY;

CREATE POLICY "consent_audit_select_own"
  ON public.geolocation_consent_audit FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "consent_audit_select_admin"
  ON public.geolocation_consent_audit FOR SELECT
  USING (public.is_admin(auth.uid()));

COMMENT ON TABLE public.geolocation_consent_audit IS 'Auditoría de todas las acciones relacionadas con consentimientos de geolocalización';


-- 4. TABLA DE PAUSAS/DESCANSOS (OPCIONAL, para registro detallado)
-- =================================================================

CREATE TABLE IF NOT EXISTS public.breaks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  time_record_id UUID NOT NULL REFERENCES public.time_records(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  break_start TIMESTAMPTZ NOT NULL,
  break_end TIMESTAMPTZ,
  break_type VARCHAR(50) CHECK (break_type IN ('almuerzo', 'descanso', 'pausa_legal')),
  duration_minutes INTEGER,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_breaks_time_record_id ON public.breaks(time_record_id);
CREATE INDEX IF NOT EXISTS idx_breaks_user_id ON public.breaks(user_id);

-- RLS
ALTER TABLE public.breaks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "breaks_select_own"
  ON public.breaks FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "breaks_select_admin"
  ON public.breaks FOR SELECT
  USING (public.is_admin(auth.uid()));

CREATE POLICY "breaks_insert_own"
  ON public.breaks FOR INSERT
  WITH CHECK (auth.uid() = user_id);

COMMENT ON TABLE public.breaks IS 'Registro detallado de pausas y descansos durante la jornada laboral';


-- 5. POLÍTICA DE RETENCIÓN DE DATOS (4 años mínimo)
-- ==================================================

CREATE TABLE IF NOT EXISTS public.data_retention_policy (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  retention_years INTEGER NOT NULL DEFAULT 4,
  last_cleanup_date TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Insertar política por defecto
INSERT INTO public.data_retention_policy (retention_years)
VALUES (4)
ON CONFLICT DO NOTHING;

-- Función para marcar registros antiguos (no los elimina automáticamente)
CREATE OR REPLACE FUNCTION mark_old_records_for_review()
RETURNS TABLE (
  record_id UUID,
  user_id UUID,
  clock_in_time TIMESTAMPTZ,
  age_years NUMERIC
) AS $$
DECLARE
  retention_date TIMESTAMPTZ;
BEGIN
  SELECT NOW() - (retention_years || ' years')::INTERVAL
  INTO retention_date
  FROM public.data_retention_policy
  LIMIT 1;
  
  RETURN QUERY
  SELECT 
    tr.id,
    tr.user_id,
    tr.clock_in_time,
    EXTRACT(YEAR FROM AGE(NOW(), tr.clock_in_time)) as age_years
  FROM public.time_records tr
  WHERE tr.clock_in_time < retention_date
  ORDER BY tr.clock_in_time ASC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION mark_old_records_for_review IS 'Identifica registros más antiguos que la política de retención (4 años). No elimina automáticamente, solo lista.';


-- 6. FUNCIÓN PARA VERIFICAR CONSENTIMIENTO ACTIVO
-- ================================================

CREATE OR REPLACE FUNCTION check_geolocation_consent(p_user_id UUID, p_company_id UUID)
RETURNS TABLE (
  has_consent BOOLEAN,
  consent_date TIMESTAMPTZ,
  consent_version VARCHAR(50)
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    COALESCE(gc.consent_given, false) as has_consent,
    gc.consent_date,
    'v1.0'::VARCHAR(50) as consent_version
  FROM public.geolocation_consents gc
  WHERE gc.user_id = p_user_id
    AND gc.company_id = p_company_id
    AND gc.valid = true
  LIMIT 1;
  
  -- Si no hay registro, devolver false
  IF NOT FOUND THEN
    RETURN QUERY SELECT false, NULL::TIMESTAMPTZ, 'v1.0'::VARCHAR(50);
  END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION check_geolocation_consent IS 'Verifica si un usuario tiene consentimiento activo de geolocalización';


-- 7. TRIGGER PARA AUDITAR CREACIÓN DE CONSENTIMIENTOS
-- ====================================================

CREATE OR REPLACE FUNCTION audit_consent_change()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.geolocation_consent_audit (consent_id, user_id, action, notes)
    VALUES (NEW.id, NEW.user_id, 'granted', 'Consentimiento otorgado');
  ELSIF TG_OP = 'UPDATE' AND NEW.valid = false AND OLD.valid = true THEN
    INSERT INTO public.geolocation_consent_audit (consent_id, user_id, action, notes)
    VALUES (NEW.id, NEW.user_id, 'revoked', 'Consentimiento revocado por el usuario');
    
    UPDATE public.geolocation_consents
    SET consent_revoked_date = NOW()
    WHERE id = NEW.id;
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS audit_consent_trigger ON public.geolocation_consents;
CREATE TRIGGER audit_consent_trigger
  AFTER INSERT OR UPDATE ON public.geolocation_consents
  FOR EACH ROW
  EXECUTE FUNCTION audit_consent_change();


-- 8. ACTUALIZAR REGISTROS EXISTENTES (MIGRACIÓN)
-- ===============================================

-- Marcar todos los registros existentes como que tienen consentimiento implícito
UPDATE public.time_records
SET 
  work_modality = 'presencial',
  hours_type = 'ordinarias',
  geolocation_consent_given = true,
  geolocation_consent_version = 'v1.0_migration'
WHERE work_modality IS NULL;

-- Crear consentimientos implícitos para usuarios existentes
INSERT INTO public.geolocation_consents (user_id, company_id, consent_given, consent_date, consent_method, valid, consent_text)
SELECT DISTINCT 
  tr.user_id,
  tr.company_id,
  true,
  MIN(tr.clock_in_time),
  'implicit_migration',
  true,
  'Consentimiento implícito por uso previo del sistema antes de implementación de RGPD'
FROM public.time_records tr
WHERE NOT EXISTS (
  SELECT 1 FROM public.geolocation_consents gc
  WHERE gc.user_id = tr.user_id AND gc.company_id = tr.company_id
)
GROUP BY tr.user_id, tr.company_id
ON CONFLICT DO NOTHING;
