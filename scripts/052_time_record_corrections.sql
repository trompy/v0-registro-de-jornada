-- ============================================
-- SISTEMA DE CORRECCIÓN DE FICHAJES
-- Permite a empleados solicitar correcciones de fichajes olvidados
-- Administradores pueden aprobar/rechazar con auditoría completa
-- ============================================

-- Tabla de solicitudes de corrección
CREATE TABLE IF NOT EXISTS public.time_record_correction_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  time_record_id UUID REFERENCES public.time_records(id) ON DELETE SET NULL,
  
  -- Tipo de corrección
  correction_type VARCHAR(50) NOT NULL CHECK (correction_type IN (
    'missing_clock_in',      -- Olvidó fichar entrada
    'missing_clock_out',     -- Olvidó fichar salida
    'wrong_time',            -- Hora incorrecta
    'missing_entire_record'  -- Falta registro completo del día
  )),
  
  -- Datos solicitados
  requested_clock_in_time TIMESTAMP WITH TIME ZONE,
  requested_clock_out_time TIMESTAMP WITH TIME ZONE,
  requested_work_center_id UUID REFERENCES public.work_centers(id),
  requested_work_modality VARCHAR(20) CHECK (requested_work_modality IN ('presencial', 'remoto', 'hibrido')),
  requested_break_minutes INTEGER DEFAULT 0,
  
  -- Justificación
  reason TEXT NOT NULL,
  employee_notes TEXT,
  
  -- Estado
  status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled')),
  
  -- Revisión admin
  reviewed_by UUID REFERENCES auth.users(id),
  reviewed_at TIMESTAMP WITH TIME ZONE,
  admin_notes TEXT,
  
  -- Auditoría
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  -- Constraints
  CONSTRAINT valid_times CHECK (
    requested_clock_out_time IS NULL OR 
    requested_clock_in_time IS NULL OR 
    requested_clock_out_time > requested_clock_in_time
  )
);

-- Índices
CREATE INDEX IF NOT EXISTS idx_correction_requests_user ON public.time_record_correction_requests(user_id);
CREATE INDEX IF NOT EXISTS idx_correction_requests_company ON public.time_record_correction_requests(company_id);
CREATE INDEX IF NOT EXISTS idx_correction_requests_status ON public.time_record_correction_requests(status);
CREATE INDEX IF NOT EXISTS idx_correction_requests_created ON public.time_record_correction_requests(created_at DESC);

-- RLS Policies
ALTER TABLE public.time_record_correction_requests ENABLE ROW LEVEL SECURITY;

-- Empleados pueden ver sus propias solicitudes
CREATE POLICY "correction_requests_select_own"
  ON public.time_record_correction_requests FOR SELECT
  USING (auth.uid() = user_id);

-- Empleados pueden crear solicitudes
CREATE POLICY "correction_requests_insert_own"
  ON public.time_record_correction_requests FOR INSERT
  WITH CHECK (auth.uid() = user_id AND status = 'pending');

-- Empleados pueden cancelar sus propias solicitudes pendientes
CREATE POLICY "correction_requests_update_own"
  ON public.time_record_correction_requests FOR UPDATE
  USING (auth.uid() = user_id AND status = 'pending')
  WITH CHECK (status = 'cancelled');

-- Admins pueden ver todas las solicitudes de su empresa
CREATE POLICY "correction_requests_select_admin"
  ON public.time_record_correction_requests FOR SELECT
  USING (public.is_admin(auth.uid()) AND company_id IN (
    SELECT company_id FROM public.profiles WHERE id = auth.uid()
  ));

-- Admins pueden aprobar/rechazar solicitudes
CREATE POLICY "correction_requests_update_admin"
  ON public.time_record_correction_requests FOR UPDATE
  USING (public.is_admin(auth.uid()) AND company_id IN (
    SELECT company_id FROM public.profiles WHERE id = auth.uid()
  ))
  WITH CHECK (status IN ('approved', 'rejected'));

-- Trigger para updated_at
CREATE OR REPLACE FUNCTION update_correction_request_timestamp()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_correction_request_timestamp
  BEFORE UPDATE ON public.time_record_correction_requests
  FOR EACH ROW
  EXECUTE FUNCTION update_correction_request_timestamp();

-- Comentarios
COMMENT ON TABLE public.time_record_correction_requests IS 'Solicitudes de corrección de fichajes olvidados o incorrectos';
COMMENT ON COLUMN public.time_record_correction_requests.correction_type IS 'Tipo de corrección solicitada';
COMMENT ON COLUMN public.time_record_correction_requests.reason IS 'Motivo de la corrección (obligatorio)';
COMMENT ON COLUMN public.time_record_correction_requests.status IS 'Estado: pending, approved, rejected, cancelled';
