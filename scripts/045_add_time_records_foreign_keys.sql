-- Add foreign key constraints to time_records if they don't exist
-- This ensures Supabase can properly resolve relationships in queries

-- Drop existing constraints if they exist (to avoid errors)
ALTER TABLE time_records 
DROP CONSTRAINT IF EXISTS time_records_work_center_id_fkey;

ALTER TABLE time_records 
DROP CONSTRAINT IF EXISTS time_records_user_id_fkey;

-- Add foreign key constraint for work_center_id
ALTER TABLE time_records
ADD CONSTRAINT time_records_work_center_id_fkey
FOREIGN KEY (work_center_id)
REFERENCES work_centers(id)
ON DELETE SET NULL;

-- Add foreign key constraint for user_id
ALTER TABLE time_records
ADD CONSTRAINT time_records_user_id_fkey
FOREIGN KEY (user_id)
REFERENCES profiles(id)
ON DELETE CASCADE;

-- Create indexes for better query performance
CREATE INDEX IF NOT EXISTS idx_time_records_work_center_id ON time_records(work_center_id);
CREATE INDEX IF NOT EXISTS idx_time_records_user_id ON time_records(user_id);
CREATE INDEX IF NOT EXISTS idx_time_records_company_id ON time_records(company_id);
CREATE INDEX IF NOT EXISTS idx_time_records_created_at ON time_records(created_at);
