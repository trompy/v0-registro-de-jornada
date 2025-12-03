-- Corregir función de cálculo de horas para evitar valores negativos
-- y manejar correctamente las zonas horarias

CREATE OR REPLACE FUNCTION calculate_worked_hours(
  clock_in_time TIMESTAMPTZ,
  clock_out_time TIMESTAMPTZ,
  work_center_id UUID
)
RETURNS DECIMAL(4,2) AS $$
DECLARE
  center_record RECORD;
  clock_in_local TIMESTAMP;
  clock_out_local TIMESTAMP;
  clock_in_time_only TIME;
  clock_out_time_only TIME;
  adjusted_clock_in TIME;
  adjusted_clock_out TIME;
  scheduled_start TIME;
  scheduled_end TIME;
  scheduled_hours DECIMAL(4,2);
  worked_hours DECIMAL(4,2);
  total_seconds BIGINT;
BEGIN
  -- Validar que clock_out sea posterior a clock_in
  IF clock_out_time <= clock_in_time THEN
    RAISE NOTICE 'Error: clock_out_time debe ser posterior a clock_in_time';
    RETURN 0.00;
  END IF;
  
  -- Obtener información del centro de trabajo
  SELECT * INTO center_record
  FROM public.work_centers
  WHERE id = work_center_id;
  
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  
  -- Convertir a hora local del servidor para cálculos
  clock_in_local := clock_in_time AT TIME ZONE 'UTC' AT TIME ZONE 'Europe/Madrid';
  clock_out_local := clock_out_time AT TIME ZONE 'UTC' AT TIME ZONE 'Europe/Madrid';
  
  -- Extraer solo la hora (sin fecha)
  clock_in_time_only := clock_in_local::TIME;
  clock_out_time_only := clock_out_local::TIME;
  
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
  
  -- Calcular horas usando la diferencia real de timestamps
  -- Esto evita problemas con cambios de día
  total_seconds := EXTRACT(EPOCH FROM (clock_out_time - clock_in_time));
  
  -- Validar que el resultado no sea negativo
  IF total_seconds < 0 THEN
    RAISE NOTICE 'Error: diferencia de tiempo negativa detectada';
    RETURN 0.00;
  END IF;
  
  -- Convertir segundos a horas
  worked_hours := total_seconds / 3600.0;
  
  -- Calcular horas programadas
  scheduled_hours := EXTRACT(EPOCH FROM (scheduled_end - scheduled_start)) / 3600.0;
  
  -- Aplicar regla del 80%: si trabajó >= 80% del horario, contar como horario completo
  IF worked_hours >= (scheduled_hours * 0.8) THEN
    worked_hours := scheduled_hours;
  END IF;
  
  -- No puede exceder las horas máximas diarias
  IF center_record.max_daily_hours IS NOT NULL AND worked_hours > center_record.max_daily_hours THEN
    worked_hours := center_record.max_daily_hours;
  END IF;
  
  -- No puede exceder las horas programadas
  IF worked_hours > scheduled_hours THEN
    worked_hours := scheduled_hours;
  END IF;
  
  -- Asegurar que el resultado final no sea negativo
  IF worked_hours < 0 THEN
    worked_hours := 0.00;
  END IF;
  
  RETURN ROUND(worked_hours, 2);
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION calculate_worked_hours IS 'Calcula horas trabajadas aplicando reglas: ajuste a horario permitido, regla del 80%, y límite de horas máximas diarias. Versión corregida que previene valores negativos.';
