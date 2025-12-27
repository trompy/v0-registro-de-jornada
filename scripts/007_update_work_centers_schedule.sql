-- Update work_centers table to support days of week and split shifts
ALTER TABLE public.work_centers 
DROP COLUMN IF EXISTS schedule_start,
DROP COLUMN IF EXISTS schedule_end;

ALTER TABLE public.work_centers
ADD COLUMN working_days TEXT[] NOT NULL DEFAULT ARRAY['monday', 'tuesday', 'wednesday', 'thursday', 'friday'],
ADD COLUMN shift_type TEXT NOT NULL DEFAULT 'single' CHECK (shift_type IN ('single', 'split')),
ADD COLUMN morning_start TIME NOT NULL DEFAULT '09:00',
ADD COLUMN morning_end TIME NOT NULL DEFAULT '18:00',
ADD COLUMN afternoon_start TIME,
ADD COLUMN afternoon_end TIME;

-- Add constraint to ensure afternoon times are set for split shifts
ALTER TABLE public.work_centers
ADD CONSTRAINT check_split_shift_times 
CHECK (
  (shift_type = 'single') OR 
  (shift_type = 'split' AND afternoon_start IS NOT NULL AND afternoon_end IS NOT NULL)
);

-- Update the find_nearest_work_center function to return new fields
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
  working_days TEXT[],
  shift_type TEXT,
  morning_start TIME,
  morning_end TIME,
  afternoon_start TIME,
  afternoon_end TIME,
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
    wc.working_days,
    wc.shift_type,
    wc.morning_start,
    wc.morning_end,
    wc.afternoon_start,
    wc.afternoon_end,
    wc.max_distance_meters,
    public.calculate_distance(user_lat, user_lon, wc.latitude, wc.longitude) as distance_meters
  FROM public.work_centers wc
  WHERE wc.is_active = true
  ORDER BY distance_meters ASC
  LIMIT 1;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
