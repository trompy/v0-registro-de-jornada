-- Agregar campo de horas máximas diarias a work_centers
ALTER TABLE public.work_centers 
ADD COLUMN IF NOT EXISTS max_daily_hours DECIMAL(4,2) DEFAULT 8.00;

-- Agregar campo de horas calculadas a time_records
ALTER TABLE public.time_records 
ADD COLUMN IF NOT EXISTS calculated_hours DECIMAL(4,2);

-- Comentarios para documentación
COMMENT ON COLUMN public.work_centers.max_daily_hours IS 'Horas máximas que un empleado puede fichar por día en este centro';
COMMENT ON COLUMN public.time_records.calculated_hours IS 'Horas trabajadas ajustadas según horario permitido y regla del 80%';

-- Función para calcular horas trabajadas con reglas de negocio
CREATE OR REPLACE FUNCTION calculate_worked_hours(
  clock_in_time TIMESTAMPTZ,
  clock_out_time TIMESTAMPTZ,
  work_center_id UUID
)
RETURNS DECIMAL(4,2) AS $$
DECLARE
  center_record RECORD;
  clock_in_date DATE;
  clock_in_time_only TIME;
  clock_out_time_only TIME;
  adjusted_clock_in TIME;
  adjusted_clock_out TIME;
  scheduled_start TIME;
  scheduled_end TIME;
  scheduled_hours DECIMAL(4,2);
  worked_hours DECIMAL(4,2);
  day_of_week TEXT;
BEGIN
  -- Obtener información del centro de trabajo
  SELECT * INTO center_record
  FROM public.work_centers
  WHERE id = work_center_id;
  
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  
  -- Extraer fecha y hora
  clock_in_date := clock_in_time::DATE;
  clock_in_time_only := clock_in_time::TIME;
  clock_out_time_only := clock_out_time::TIME;
  
  -- Obtener día de la semana
  day_of_week := LOWER(TO_CHAR(clock_in_date, 'Day'));
  day_of_week := TRIM(day_of_week);
  
  -- Determinar horario permitido según tipo de turno
  IF center_record.shift_type = 'single' THEN
    scheduled_start := center_record.morning_start;
    scheduled_end := center_record.morning_end;
  ELSE
    -- Para turno partido, determinar en qué turno está
    IF clock_in_time_only < center_record.afternoon_start THEN
      -- Turno de mañana
      scheduled_start := center_record.morning_start;
      scheduled_end := center_record.morning_end;
    ELSE
      -- Turno de tarde
      scheduled_start := center_record.afternoon_start;
      scheduled_end := center_record.afternoon_end;
    END IF;
  END IF;
  
  -- Ajustar hora de entrada: no puede ser antes del inicio del horario
  IF clock_in_time_only < scheduled_start THEN
    adjusted_clock_in := scheduled_start;
  ELSE
    adjusted_clock_in := clock_in_time_only;
  END IF;
  
  -- Ajustar hora de salida: no puede ser después del fin del horario
  IF clock_out_time_only > scheduled_end THEN
    adjusted_clock_out := scheduled_end;
  ELSE
    adjusted_clock_out := clock_out_time_only;
  END IF;
  
  -- Calcular horas programadas
  scheduled_hours := EXTRACT(EPOCH FROM (scheduled_end - scheduled_start)) / 3600.0;
  
  -- Calcular horas trabajadas (ajustadas)
  worked_hours := EXTRACT(EPOCH FROM (adjusted_clock_out - adjusted_clock_in)) / 3600.0;
  
  -- Aplicar regla del 80%: si trabajó >= 80% del horario, contar como horario completo
  IF worked_hours >= (scheduled_hours * 0.8) THEN
    worked_hours := scheduled_hours;
  END IF;
  
  -- No puede exceder las horas máximas diarias
  IF worked_hours > center_record.max_daily_hours THEN
    worked_hours := center_record.max_daily_hours;
  END IF;
  
  -- No puede exceder las horas programadas
  IF worked_hours > scheduled_hours THEN
    worked_hours := scheduled_hours;
  END IF;
  
  RETURN ROUND(worked_hours, 2);
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION calculate_worked_hours IS 'Calcula horas trabajadas aplicando reglas: ajuste a horario permitido, regla del 80%, y límite de horas máximas diarias';
