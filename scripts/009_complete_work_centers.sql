-- Script completo para centros de trabajo con horarios y ubicación GPS
-- Este script crea la tabla work_centers con todos los campos necesarios

-- Eliminar tabla si existe (para empezar limpio)
DROP TABLE IF EXISTS public.work_centers CASCADE;

-- Crear tabla de centros de trabajo
CREATE TABLE public.work_centers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  address TEXT NOT NULL,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  max_distance_meters INTEGER NOT NULL DEFAULT 100,
  
  -- Días laborables (array de días: monday, tuesday, etc.)
  working_days TEXT[] NOT NULL DEFAULT ARRAY['monday', 'tuesday', 'wednesday', 'thursday', 'friday'],
  
  -- Tipo de turno: 'single' (continuo) o 'split' (partido)
  shift_type TEXT NOT NULL DEFAULT 'single' CHECK (shift_type IN ('single', 'split')),
  
  -- Horario turno mañana/único
  morning_start TIME NOT NULL,
  morning_end TIME NOT NULL,
  
  -- Horario turno tarde (solo para turno partido)
  afternoon_start TIME,
  afternoon_end TIME,
  
  created_at TIMESTAMPTZ DEFAULT NOW(),
  created_by UUID REFERENCES auth.users(id)
);

-- Agregar columna work_center_id a time_records si no existe
DO $$ 
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'time_records' AND column_name = 'work_center_id'
  ) THEN
    ALTER TABLE public.time_records 
    ADD COLUMN work_center_id UUID REFERENCES public.work_centers(id);
  END IF;
END $$;

-- Habilitar RLS
ALTER TABLE public.work_centers ENABLE ROW LEVEL SECURITY;

-- Políticas RLS simplificadas (sin función is_admin)
-- Todos los usuarios autenticados pueden leer centros de trabajo
DROP POLICY IF EXISTS "work_centers_select_all" ON public.work_centers;
CREATE POLICY "work_centers_select_all"
  ON public.work_centers FOR SELECT
  TO authenticated
  USING (true);

-- Todos los usuarios autenticados pueden insertar centros
-- (la app controla que solo admins accedan a esta funcionalidad)
DROP POLICY IF EXISTS "work_centers_insert_all" ON public.work_centers;
CREATE POLICY "work_centers_insert_all"
  ON public.work_centers FOR INSERT
  TO authenticated
  WITH CHECK (true);

-- Todos los usuarios autenticados pueden actualizar centros
DROP POLICY IF EXISTS "work_centers_update_all" ON public.work_centers;
CREATE POLICY "work_centers_update_all"
  ON public.work_centers FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (true);

-- Todos los usuarios autenticados pueden eliminar centros
DROP POLICY IF EXISTS "work_centers_delete_all" ON public.work_centers;
CREATE POLICY "work_centers_delete_all"
  ON public.work_centers FOR DELETE
  TO authenticated
  USING (true);

-- Función para calcular distancia entre dos puntos GPS (en metros)
CREATE OR REPLACE FUNCTION calculate_distance(
  lat1 DOUBLE PRECISION,
  lon1 DOUBLE PRECISION,
  lat2 DOUBLE PRECISION,
  lon2 DOUBLE PRECISION
)
RETURNS DOUBLE PRECISION AS $$
DECLARE
  earth_radius CONSTANT DOUBLE PRECISION := 6371000; -- Radio de la Tierra en metros
  dlat DOUBLE PRECISION;
  dlon DOUBLE PRECISION;
  a DOUBLE PRECISION;
  c DOUBLE PRECISION;
BEGIN
  dlat := radians(lat2 - lat1);
  dlon := radians(lon2 - lon1);
  
  a := sin(dlat/2) * sin(dlat/2) + 
       cos(radians(lat1)) * cos(radians(lat2)) * 
       sin(dlon/2) * sin(dlon/2);
  
  c := 2 * atan2(sqrt(a), sqrt(1-a));
  
  RETURN earth_radius * c;
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- Función para encontrar el centro de trabajo más cercano
CREATE OR REPLACE FUNCTION get_nearest_work_center(
  user_lat DOUBLE PRECISION,
  user_lon DOUBLE PRECISION
)
RETURNS TABLE (
  id UUID,
  name TEXT,
  address TEXT,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  distance_meters DOUBLE PRECISION,
  max_distance_meters INTEGER,
  working_days TEXT[],
  shift_type TEXT,
  morning_start TIME,
  morning_end TIME,
  afternoon_start TIME,
  afternoon_end TIME
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    wc.id,
    wc.name,
    wc.address,
    wc.latitude,
    wc.longitude,
    calculate_distance(user_lat, user_lon, wc.latitude, wc.longitude) as distance_meters,
    wc.max_distance_meters,
    wc.working_days,
    wc.shift_type,
    wc.morning_start,
    wc.morning_end,
    wc.afternoon_start,
    wc.afternoon_end
  FROM public.work_centers wc
  ORDER BY distance_meters ASC
  LIMIT 1;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Comentarios para documentación
COMMENT ON TABLE public.work_centers IS 'Centros de trabajo con ubicación GPS y horarios permitidos';
COMMENT ON COLUMN public.work_centers.working_days IS 'Días de la semana en que se puede fichar: monday, tuesday, wednesday, thursday, friday, saturday, sunday';
COMMENT ON COLUMN public.work_centers.shift_type IS 'Tipo de turno: single (continuo) o split (partido con descanso)';
COMMENT ON COLUMN public.work_centers.max_distance_meters IS 'Distancia máxima permitida en metros para poder fichar';
