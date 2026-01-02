-- ============================================
-- CONFIGURACIÓN DE TOLERANCIA HORARIA
-- Permite definir márgenes de flexibilidad para fichajes
-- ============================================

CREATE TABLE IF NOT EXISTS public.schedule_tolerance_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  work_center_id UUID REFERENCES public.work_centers(id) ON DELETE CASCADE,
  
  -- Tolerancia para llegadas (en minutos)
  early_arrival_threshold INTEGER DEFAULT 15, -- Considerado "temprano" si llega X minutos antes
  late_arrival_tolerance INTEGER DEFAULT 10,  -- Tolerancia antes de marcar como "tarde"
  
  -- Tolerancia para salidas (en minutos)
  early_departure_tolerance INTEGER DEFAULT 10, -- Tolerancia para salir antes
  late_departure_threshold INTEGER DEFAULT 30,   -- Considerado "salida tardía" si sale X minutos después
  
  -- Configuración
  enabled BOOLEAN DEFAULT true,
  notify_on_late_arrival BOOLEAN DEFAULT false,
  notify_admin_on_repeated_late BOOLEAN DEFAULT true,
  repeated_late_threshold INTEGER DEFAULT 3, -- Número de llegadas tarde para notificar
  
  -- Auditoría
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  created_by UUID REFERENCES auth.users(id),
  
  -- Un solo registro por empresa/centro
  UNIQUE(company_id, work_center_id)
);

-- Índices
CREATE INDEX IF NOT EXISTS idx_tolerance_company ON public.schedule_tolerance_settings(company_id);
CREATE INDEX IF NOT EXISTS idx_tolerance_work_center ON public.schedule_tolerance_settings(work_center_id);

-- RLS Policies
ALTER TABLE public.schedule_tolerance_settings ENABLE ROW LEVEL SECURITY;

-- Todos pueden leer configuración de su empresa
CREATE POLICY "tolerance_select_company"
  ON public.schedule_tolerance_settings FOR SELECT
  USING (
    company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
  );

-- Solo admins pueden modificar
CREATE POLICY "tolerance_all_admin"
  ON public.schedule_tolerance_settings FOR ALL
  USING (public.is_admin(auth.uid()) AND company_id IN (
    SELECT company_id FROM public.profiles WHERE id = auth.uid()
  ))
  WITH CHECK (public.is_admin(auth.uid()) AND company_id IN (
    SELECT company_id FROM public.profiles WHERE id = auth.uid()
  ));

-- Trigger para updated_at
CREATE OR REPLACE FUNCTION update_tolerance_timestamp()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_tolerance_timestamp
  BEFORE UPDATE ON public.schedule_tolerance_settings
  FOR EACH ROW
  EXECUTE FUNCTION update_tolerance_timestamp();

-- Comentarios
COMMENT ON TABLE public.schedule_tolerance_settings IS 'Configuración de tolerancia horaria para fichajes';
COMMENT ON COLUMN public.schedule_tolerance_settings.early_arrival_threshold IS 'Minutos antes de la hora programada para considerar llegada temprana';
COMMENT ON COLUMN public.schedule_tolerance_settings.late_arrival_tolerance IS 'Minutos de tolerancia antes de marcar como llegada tarde';
COMMENT ON COLUMN public.schedule_tolerance_settings.repeated_late_threshold IS 'Número de llegadas tarde para notificar al admin';
