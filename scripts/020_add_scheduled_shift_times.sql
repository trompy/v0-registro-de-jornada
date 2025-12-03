-- Add columns to store the shift schedule at the time of clock-in
-- This preserves historical data even if work center schedules change later

ALTER TABLE public.time_records
ADD COLUMN IF NOT EXISTS scheduled_shift_start TIME,
ADD COLUMN IF NOT EXISTS scheduled_shift_end TIME,
ADD COLUMN IF NOT EXISTS shift_type TEXT CHECK (shift_type IN ('morning', 'afternoon', 'both'));

-- Add comment explaining the purpose
COMMENT ON COLUMN public.time_records.scheduled_shift_start IS 'Shift start time that was in effect when this record was created';
COMMENT ON COLUMN public.time_records.scheduled_shift_end IS 'Shift end time that was in effect when this record was created';
COMMENT ON COLUMN public.time_records.shift_type IS 'Type of shift (morning, afternoon, or both) at the time of clock-in';
