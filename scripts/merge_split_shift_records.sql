-- ============================================
-- FUSIONAR REGISTROS DE TURNOS PARTIDOS
-- Combina dos registros separados del mismo día en un solo registro
-- ============================================

-- PASO 1: Identificar registros duplicados del mismo día
WITH daily_records AS (
  SELECT 
    user_id,
    DATE(clock_in_time) as work_date,
    COUNT(*) as record_count,
    ARRAY_AGG(id ORDER BY clock_in_time) as record_ids
  FROM public.time_records
  WHERE clock_in_time IS NOT NULL
  GROUP BY user_id, DATE(clock_in_time)
  HAVING COUNT(*) > 1
)
SELECT 
  dr.user_id,
  p.full_name,
  dr.work_date,
  dr.record_count as registros_duplicados,
  dr.record_ids
FROM daily_records dr
JOIN public.profiles p ON p.id = dr.user_id
ORDER BY dr.work_date DESC;

-- PASO 2: Fusionar registros duplicados (EJECUTAR MANUALMENTE DESPUÉS DE REVISAR)
-- Este script fusiona el primer registro (mañana) con el segundo (tarde)
-- IMPORTANTE: Revisar los IDs antes de ejecutar

-- Ejemplo para el empleado Allompy del día 15:
-- UPDATE public.time_records
-- SET 
--   afternoon_clock_in_time = (SELECT clock_in_time FROM public.time_records WHERE id = '[ID_SEGUNDO_REGISTRO]'),
--   afternoon_clock_out_time = (SELECT clock_out_time FROM public.time_records WHERE id = '[ID_SEGUNDO_REGISTRO]'),
--   afternoon_clock_in_latitude = (SELECT clock_in_latitude FROM public.time_records WHERE id = '[ID_SEGUNDO_REGISTRO]'),
--   afternoon_clock_in_longitude = (SELECT clock_in_longitude FROM public.time_records WHERE id = '[ID_SEGUNDO_REGISTRO]'),
--   afternoon_clock_in_address = (SELECT clock_in_address FROM public.time_records WHERE id = '[ID_SEGUNDO_REGISTRO]'),
--   afternoon_clock_out_latitude = (SELECT clock_out_latitude FROM public.time_records WHERE id = '[ID_SEGUNDO_REGISTRO]'),
--   afternoon_clock_out_longitude = (SELECT clock_out_longitude FROM public.time_records WHERE id = '[ID_SEGUNDO_REGISTRO]'),
--   afternoon_clock_out_address = (SELECT clock_out_address FROM public.time_records WHERE id = '[ID_SEGUNDO_REGISTRO]'),
--   break_minutes = EXTRACT(EPOCH FROM (
--     (SELECT clock_in_time FROM public.time_records WHERE id = '[ID_SEGUNDO_REGISTRO]') -
--     clock_out_time
--   )) / 60,
--   calculated_hours = calculate_split_shift_hours(
--     clock_in_time,
--     clock_out_time,
--     (SELECT clock_in_time FROM public.time_records WHERE id = '[ID_SEGUNDO_REGISTRO]'),
--     (SELECT clock_out_time FROM public.time_records WHERE id = '[ID_SEGUNDO_REGISTRO]'),
--     0
--   ),
--   total_hours = calculate_split_shift_hours(
--     clock_in_time,
--     clock_out_time,
--     (SELECT clock_in_time FROM public.time_records WHERE id = '[ID_SEGUNDO_REGISTRO]'),
--     (SELECT clock_out_time FROM public.time_records WHERE id = '[ID_SEGUNDO_REGISTRO]'),
--     0
--   )
-- WHERE id = '[ID_PRIMER_REGISTRO]';

-- DELETE FROM public.time_records WHERE id = '[ID_SEGUNDO_REGISTRO]';

COMMENT ON TABLE public.time_records IS 'Registros de jornada - En turnos partidos, ambas partes deben estar en el mismo registro';
