-- Enable replication for time_records table
-- This is required for real-time subscriptions and sync functionality

ALTER TABLE public.time_records REPLICA IDENTITY FULL;

-- Corrected verification query using pg_class directly
-- Verify it's enabled
SELECT relname, relreplident 
FROM pg_class 
WHERE relname = 'time_records';

-- Expected result: relreplident = 'f' (FULL)
