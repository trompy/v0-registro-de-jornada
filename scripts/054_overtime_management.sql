-- ============================================
-- SISTEMA DE GESTIÓN DE HORAS EXTRAORDINARIAS
-- Seguimiento, aprobación y compensación de horas extras
-- ============================================

-- Tabla de registros de horas extraordinarias
CREATE TABLE IF NOT EXISTS public.overtime_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  time_record_id UUID NOT NULL REFERENCES public.time_records(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  
  -- Detalles de las horas extras
  date DATE NOT NULL,
  regular_hours NUMERIC(5,2) NOT NULL DEFAULT 0, -- Horas ordinarias del día
  overtime_hours NUMERIC(5,2) NOT NULL DEFAULT 0, -- Horas extras totales
  daytime_overtime NUMERIC(5,2) DEFAULT 0, -- Horas extras diurnas (06:00-22:00)
  nighttime_overtime NUMERIC(5,2) DEFAULT 0, -- Horas extras nocturnas (22:00-06:00)
  
  -- Clasificación
  overtime_type VARCHAR(50) DEFAULT 'voluntary', -- voluntary, mandatory, emergency
  reason TEXT,
  
  -- Estado y aprobación
  status VARCHAR(50) DEFAULT 'pending', -- pending, approved, rejected, compensated
  approved_by UUID REFERENCES auth.users(id),
  approved_at TIMESTAMP WITH TIME ZONE,
  rejection_reason TEXT,
  
  -- Compensación
  compensation_type VARCHAR(50), -- payment, time_off
  compensation_rate NUMERIC(5,2) DEFAULT 1.5, -- Multiplicador (1.5x, 2x, etc.)
  compensation_amount NUMERIC(10,2), -- Monto en dinero
  compensation_hours NUMERIC(5,2), -- Horas de descanso compensatorio
  compensated_at TIMESTAMP WITH TIME ZONE,
  
  -- Auditoría
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  -- Restricciones
  CONSTRAINT valid_overtime_hours CHECK (overtime_hours >= 0),
  CONSTRAINT valid_compensation_rate CHECK (compensation_rate >= 1.0),
  CONSTRAINT valid_status CHECK (status IN ('pending', 'approved', 'rejected', 'compensated'))
);

-- Configuración de políticas de horas extraordinarias por empresa
CREATE TABLE IF NOT EXISTS public.overtime_policies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  
  -- Límites legales
  max_daily_overtime NUMERIC(5,2) DEFAULT 2.0, -- Máximo de horas extras por día
  max_weekly_overtime NUMERIC(5,2) DEFAULT 10.0, -- Máximo de horas extras por semana
  max_annual_overtime NUMERIC(5,2) DEFAULT 80.0, -- Máximo de horas extras por año
  
  -- Tasas de compensación
  daytime_overtime_rate NUMERIC(5,2) DEFAULT 1.5, -- 50% extra
  nighttime_overtime_rate NUMERIC(5,2) DEFAULT 1.75, -- 75% extra
  weekend_overtime_rate NUMERIC(5,2) DEFAULT 2.0, -- 100% extra (doble)
  holiday_overtime_rate NUMERIC(5,2) DEFAULT 2.5, -- 150% extra
  
  -- Configuración
  requires_approval BOOLEAN DEFAULT true,
  auto_approve_under_hours NUMERIC(5,2) DEFAULT 1.0, -- Auto-aprobar si es menos de X horas
  allow_time_off_compensation BOOLEAN DEFAULT true,
  require_overtime_reason BOOLEAN DEFAULT true,
  
  -- Auditoría
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  UNIQUE(company_id)
);

-- Índices para rendimiento
CREATE INDEX IF NOT EXISTS idx_overtime_records_user ON public.overtime_records(user_id);
CREATE INDEX IF NOT EXISTS idx_overtime_records_company ON public.overtime_records(company_id);
CREATE INDEX IF NOT EXISTS idx_overtime_records_date ON public.overtime_records(date);
CREATE INDEX IF NOT EXISTS idx_overtime_records_status ON public.overtime_records(status);
CREATE INDEX IF NOT EXISTS idx_overtime_records_time_record ON public.overtime_records(time_record_id);

-- RLS Policies
ALTER TABLE public.overtime_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.overtime_policies ENABLE ROW LEVEL SECURITY;

-- Empleados pueden ver sus propias horas extras
CREATE POLICY "overtime_records_select_own"
  ON public.overtime_records FOR SELECT
  USING (user_id = auth.uid());

-- Admins pueden ver todas las horas extras de su empresa
CREATE POLICY "overtime_records_select_admin"
  ON public.overtime_records FOR SELECT
  USING (
    public.is_admin(auth.uid()) AND 
    company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
  );

-- Solo admins pueden modificar registros de horas extras
CREATE POLICY "overtime_records_all_admin"
  ON public.overtime_records FOR ALL
  USING (
    public.is_admin(auth.uid()) AND 
    company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
  )
  WITH CHECK (
    public.is_admin(auth.uid()) AND 
    company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
  );

-- Políticas para overtime_policies
CREATE POLICY "overtime_policies_select"
  ON public.overtime_policies FOR SELECT
  USING (
    company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
  );

CREATE POLICY "overtime_policies_all_admin"
  ON public.overtime_policies FOR ALL
  USING (
    public.is_admin(auth.uid()) AND 
    company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
  )
  WITH CHECK (
    public.is_admin(auth.uid()) AND 
    company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
  );

-- Función para calcular horas extraordinarias automáticamente
CREATE OR REPLACE FUNCTION calculate_overtime_for_record()
RETURNS TRIGGER AS $$
DECLARE
  v_policy RECORD;
  v_work_center RECORD;
  v_total_hours NUMERIC;
  v_regular_hours NUMERIC;
  v_overtime_hours NUMERIC;
  v_clock_in_hour INTEGER;
  v_clock_out_hour INTEGER;
  v_daytime_overtime NUMERIC := 0;
  v_nighttime_overtime NUMERIC := 0;
BEGIN
  -- Solo procesar cuando hay clock_out_time
  IF NEW.clock_out_time IS NULL THEN
    RETURN NEW;
  END IF;

  -- Obtener política de la empresa
  SELECT * INTO v_policy 
  FROM public.overtime_policies 
  WHERE company_id = NEW.company_id;

  -- Si no hay política, no calcular horas extras
  IF v_policy IS NULL THEN
    RETURN NEW;
  END IF;

  -- Obtener información del centro de trabajo
  SELECT * INTO v_work_center
  FROM public.work_centers
  WHERE id = NEW.work_center_id;

  -- Si no hay centro de trabajo, usar 8 horas como estándar
  v_regular_hours := COALESCE(v_work_center.max_daily_hours, 8.0);

  -- Calcular horas totales trabajadas
  v_total_hours := COALESCE(NEW.calculated_hours, NEW.total_hours, 0);

  -- Si superan las horas regulares, hay horas extras
  IF v_total_hours > v_regular_hours THEN
    v_overtime_hours := v_total_hours - v_regular_hours;

    -- Obtener horas del día para clasificar diurnas/nocturnas
    v_clock_in_hour := EXTRACT(HOUR FROM NEW.clock_in_time AT TIME ZONE 'Europe/Madrid');
    v_clock_out_hour := EXTRACT(HOUR FROM NEW.clock_out_time AT TIME ZONE 'Europe/Madrid');

    -- Clasificar horas extras (simplificado: si sale después de las 22:00 o antes de las 6:00, es nocturno)
    IF v_clock_out_hour >= 22 OR v_clock_out_hour < 6 THEN
      v_nighttime_overtime := LEAST(v_overtime_hours, 2.0); -- Máximo 2 horas nocturnas
      v_daytime_overtime := v_overtime_hours - v_nighttime_overtime;
    ELSE
      v_daytime_overtime := v_overtime_hours;
    END IF;

    -- Insertar o actualizar registro de horas extraordinarias
    INSERT INTO public.overtime_records (
      time_record_id,
      user_id,
      company_id,
      date,
      regular_hours,
      overtime_hours,
      daytime_overtime,
      nighttime_overtime,
      status
    ) VALUES (
      NEW.id,
      NEW.user_id,
      NEW.company_id,
      DATE(NEW.clock_in_time),
      v_regular_hours,
      v_overtime_hours,
      v_daytime_overtime,
      v_nighttime_overtime,
      CASE 
        WHEN v_policy.requires_approval = false OR v_overtime_hours < v_policy.auto_approve_under_hours 
        THEN 'approved' 
        ELSE 'pending' 
      END
    )
    ON CONFLICT (time_record_id) 
    DO UPDATE SET
      regular_hours = EXCLUDED.regular_hours,
      overtime_hours = EXCLUDED.overtime_hours,
      daytime_overtime = EXCLUDED.daytime_overtime,
      nighttime_overtime = EXCLUDED.nighttime_overtime,
      updated_at = NOW();
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Trigger para calcular horas extras automáticamente
DROP TRIGGER IF EXISTS trigger_calculate_overtime ON public.time_records;
CREATE TRIGGER trigger_calculate_overtime
  AFTER INSERT OR UPDATE OF clock_out_time, calculated_hours, total_hours
  ON public.time_records
  FOR EACH ROW
  EXECUTE FUNCTION calculate_overtime_for_record();

-- Constraint para evitar duplicados
ALTER TABLE public.overtime_records 
  DROP CONSTRAINT IF EXISTS unique_time_record_overtime;
ALTER TABLE public.overtime_records 
  ADD CONSTRAINT unique_time_record_overtime UNIQUE (time_record_id);

-- Comentarios
COMMENT ON TABLE public.overtime_records IS 'Registro de horas extraordinarias trabajadas';
COMMENT ON TABLE public.overtime_policies IS 'Políticas de compensación de horas extraordinarias por empresa';
COMMENT ON COLUMN public.overtime_records.daytime_overtime IS 'Horas extras diurnas (06:00-22:00)';
COMMENT ON COLUMN public.overtime_records.nighttime_overtime IS 'Horas extras nocturnas (22:00-06:00)';
COMMENT ON COLUMN public.overtime_records.compensation_rate IS 'Multiplicador de pago (1.5x = 50% extra, 2x = 100% extra)';
