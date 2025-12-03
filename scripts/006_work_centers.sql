-- Create work_centers table
CREATE TABLE IF NOT EXISTS public.work_centers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  address TEXT NOT NULL,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  schedule_start TIME NOT NULL,
  schedule_end TIME NOT NULL,
  max_distance_meters INTEGER NOT NULL DEFAULT 100,
  is_active BOOLEAN DEFAULT true,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enable RLS on work_centers
ALTER TABLE public.work_centers ENABLE ROW LEVEL SECURITY;

-- Work centers policies
CREATE POLICY "work_centers_select_all"
  ON public.work_centers FOR SELECT
  USING (auth.uid() IS NOT NULL);

CREATE POLICY "work_centers_insert_admin"
  ON public.work_centers FOR INSERT
  WITH CHECK (public.is_admin(auth.uid()));

CREATE POLICY "work_centers_update_admin"
  ON public.work_centers FOR UPDATE
  USING (public.is_admin(auth.uid()));

CREATE POLICY "work_centers_delete_admin"
  ON public.work_centers FOR DELETE
  USING (public.is_admin(auth.uid()));

-- Add work_center_id to time_records
ALTER TABLE public.time_records 
ADD COLUMN IF NOT EXISTS work_center_id UUID REFERENCES public.work_centers(id) ON DELETE SET NULL;

-- Create function to calculate distance between two points (Haversine formula)
CREATE OR REPLACE FUNCTION public.calculate_distance(
  lat1 DOUBLE PRECISION,
  lon1 DOUBLE PRECISION,
  lat2 DOUBLE PRECISION,
  lon2 DOUBLE PRECISION
)
RETURNS DOUBLE PRECISION AS $$
DECLARE
  earth_radius DOUBLE PRECISION := 6371000; -- Earth radius in meters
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

-- Create function to find nearest work center
CREATE OR REPLACE FUNCTION public.find_nearest_work_center(
  user_lat DOUBLE PRECISION,
  user_lon DOUBLE PRECISION
)
RETURNS TABLE (
  id UUID,
  name TEXT,
  address TEXT,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  schedule_start TIME,
  schedule_end TIME,
  max_distance_meters INTEGER,
  distance_meters DOUBLE PRECISION
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    wc.id,
    wc.name,
    wc.address,
    wc.latitude,
    wc.longitude,
    wc.schedule_start,
    wc.schedule_end,
    wc.max_distance_meters,
    public.calculate_distance(user_lat, user_lon, wc.latitude, wc.longitude) as distance_meters
  FROM public.work_centers wc
  WHERE wc.is_active = true
  ORDER BY distance_meters ASC
  LIMIT 1;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create trigger to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_work_centers_updated_at ON public.work_centers;
CREATE TRIGGER update_work_centers_updated_at
  BEFORE UPDATE ON public.work_centers
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();
