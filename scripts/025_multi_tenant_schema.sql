-- Multi-Tenant Architecture Implementation
-- This script converts the single-company app to support multiple companies with complete data isolation

-- Step 1: Create companies table (repurpose existing company_settings)
ALTER TABLE company_settings RENAME TO companies;

-- Add missing columns to companies table
ALTER TABLE companies
  ADD COLUMN IF NOT EXISTS subscription_plan TEXT DEFAULT 'free',
  ADD COLUMN IF NOT EXISTS max_employees INTEGER DEFAULT 50,
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT true,
  ADD COLUMN IF NOT EXISTS owner_id UUID REFERENCES auth.users(id);

-- Step 2: Add company_id to all tables
ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES companies(id) ON DELETE CASCADE;

ALTER TABLE time_records
  ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES companies(id) ON DELETE CASCADE;

ALTER TABLE work_centers
  ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES companies(id) ON DELETE CASCADE;

ALTER TABLE vacation_requests
  ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES companies(id) ON DELETE CASCADE;

ALTER TABLE user_sessions
  ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES companies(id) ON DELETE CASCADE;

-- Step 3: Create invitation codes table
CREATE TABLE IF NOT EXISTS invitation_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  code TEXT NOT NULL UNIQUE,
  created_by UUID NOT NULL REFERENCES auth.users(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  expires_at TIMESTAMPTZ DEFAULT NOW() + INTERVAL '7 days',
  max_uses INTEGER DEFAULT 1,
  uses_count INTEGER DEFAULT 0,
  is_active BOOLEAN DEFAULT true,
  role TEXT DEFAULT 'employee' CHECK (role IN ('admin', 'employee'))
);

CREATE INDEX IF NOT EXISTS idx_invitation_codes_code ON invitation_codes(code);
CREATE INDEX IF NOT EXISTS idx_invitation_codes_company ON invitation_codes(company_id);

-- Step 4: Create indexes for company_id on all tables
CREATE INDEX IF NOT EXISTS idx_profiles_company ON profiles(company_id);
CREATE INDEX IF NOT EXISTS idx_time_records_company ON time_records(company_id);
CREATE INDEX IF NOT EXISTS idx_work_centers_company ON work_centers(company_id);
CREATE INDEX IF NOT EXISTS idx_vacation_requests_company ON vacation_requests(company_id);
CREATE INDEX IF NOT EXISTS idx_user_sessions_company ON user_sessions(company_id);

-- Step 5: Update RLS policies for companies table
DROP POLICY IF EXISTS "Users can view their own company" ON companies;
DROP POLICY IF EXISTS "Admins can update their company" ON companies;
DROP POLICY IF EXISTS "Anyone can create a company" ON companies;

CREATE POLICY "Users can view their own company"
  ON companies FOR SELECT
  USING (
    id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY "Admins can update their company"
  ON companies FOR UPDATE
  USING (
    id IN (
      SELECT company_id FROM profiles 
      WHERE id = auth.uid() AND role = 'admin'
    )
  );

CREATE POLICY "Anyone can create a company"
  ON companies FOR INSERT
  WITH CHECK (true);

-- Step 6: Update RLS policies for profiles
DROP POLICY IF EXISTS "Users can view profiles in their company" ON profiles;
DROP POLICY IF EXISTS "Users can view own profile" ON profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON profiles;
DROP POLICY IF EXISTS "Admins can manage profiles in their company" ON profiles;

CREATE POLICY "Users can view profiles in their company"
  ON profiles FOR SELECT
  USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY "Users can update own profile"
  ON profiles FOR UPDATE
  USING (id = auth.uid());

CREATE POLICY "Admins can manage profiles in their company"
  ON profiles FOR ALL
  USING (
    company_id IN (
      SELECT company_id FROM profiles 
      WHERE id = auth.uid() AND role = 'admin'
    )
  );

-- Step 7: Update RLS policies for time_records
DROP POLICY IF EXISTS "Users can view time records in their company" ON time_records;
DROP POLICY IF EXISTS "Users can insert own time records" ON time_records;
DROP POLICY IF EXISTS "Users can update own time records" ON time_records;

CREATE POLICY "Users can view time records in their company"
  ON time_records FOR SELECT
  USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY "Users can insert own time records"
  ON time_records FOR INSERT
  WITH CHECK (
    user_id = auth.uid() AND
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY "Users can update own time records"
  ON time_records FOR UPDATE
  USING (
    user_id = auth.uid() AND
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

-- Step 8: Update RLS policies for work_centers
DROP POLICY IF EXISTS "Users can view work centers in their company" ON work_centers;
DROP POLICY IF EXISTS "Admins can manage work centers" ON work_centers;

CREATE POLICY "Users can view work centers in their company"
  ON work_centers FOR SELECT
  USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY "Admins can manage work centers"
  ON work_centers FOR ALL
  USING (
    company_id IN (
      SELECT company_id FROM profiles 
      WHERE id = auth.uid() AND role = 'admin'
    )
  );

-- Step 9: Update RLS policies for vacation_requests
DROP POLICY IF EXISTS "Users can view vacation requests in their company" ON vacation_requests;
DROP POLICY IF EXISTS "Users can manage own vacation requests" ON vacation_requests;
DROP POLICY IF EXISTS "Admins can manage all vacation requests" ON vacation_requests;

CREATE POLICY "Users can view vacation requests in their company"
  ON vacation_requests FOR SELECT
  USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY "Users can manage own vacation requests"
  ON vacation_requests FOR ALL
  USING (
    user_id = auth.uid() AND
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY "Admins can manage all vacation requests"
  ON vacation_requests FOR ALL
  USING (
    company_id IN (
      SELECT company_id FROM profiles 
      WHERE id = auth.uid() AND role = 'admin'
    )
  );

-- Step 10: Update RLS policies for user_sessions
DROP POLICY IF EXISTS "Users can manage own sessions" ON user_sessions;

CREATE POLICY "Users can manage own sessions"
  ON user_sessions FOR ALL
  USING (
    user_id = auth.uid() AND
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

-- Step 11: RLS policies for invitation_codes
CREATE POLICY "Admins can manage invitation codes"
  ON invitation_codes FOR ALL
  USING (
    company_id IN (
      SELECT company_id FROM profiles 
      WHERE id = auth.uid() AND role = 'admin'
    )
  );

CREATE POLICY "Anyone can view valid invitation codes"
  ON invitation_codes FOR SELECT
  USING (
    is_active = true AND
    expires_at > NOW() AND
    uses_count < max_uses
  );

-- Step 12: Function to generate invitation code
CREATE OR REPLACE FUNCTION generate_invitation_code()
RETURNS TEXT AS $$
DECLARE
  code TEXT;
  exists BOOLEAN;
BEGIN
  LOOP
    -- Generate 8-character alphanumeric code
    code := upper(substring(md5(random()::text) from 1 for 8));
    
    -- Check if code already exists
    SELECT EXISTS(SELECT 1 FROM invitation_codes WHERE invitation_codes.code = code) INTO exists;
    
    EXIT WHEN NOT exists;
  END LOOP;
  
  RETURN code;
END;
$$ LANGUAGE plpgsql;

-- Step 13: Trigger to auto-set company_id on time_records
CREATE OR REPLACE FUNCTION set_company_id_on_time_record()
RETURNS TRIGGER AS $$
BEGIN
  -- Get company_id from user's profile
  SELECT company_id INTO NEW.company_id
  FROM profiles
  WHERE id = NEW.user_id;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS set_company_id_time_records ON time_records;
CREATE TRIGGER set_company_id_time_records
  BEFORE INSERT ON time_records
  FOR EACH ROW
  EXECUTE FUNCTION set_company_id_on_time_record();

-- Step 14: Trigger to auto-set company_id on vacation_requests
CREATE OR REPLACE FUNCTION set_company_id_on_vacation_request()
RETURNS TRIGGER AS $$
BEGIN
  -- Get company_id from user's profile
  SELECT company_id INTO NEW.company_id
  FROM profiles
  WHERE id = NEW.user_id;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS set_company_id_vacation_requests ON vacation_requests;
CREATE TRIGGER set_company_id_vacation_requests
  BEFORE INSERT ON vacation_requests
  FOR EACH ROW
  EXECUTE FUNCTION set_company_id_on_vacation_request();

-- Step 15: Trigger to auto-set company_id on user_sessions
CREATE OR REPLACE FUNCTION set_company_id_on_session()
RETURNS TRIGGER AS $$
BEGIN
  -- Get company_id from user's profile
  SELECT company_id INTO NEW.company_id
  FROM profiles
  WHERE id = NEW.user_id;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS set_company_id_user_sessions ON user_sessions;
CREATE TRIGGER set_company_id_user_sessions
  BEFORE INSERT ON user_sessions
  FOR EACH ROW
  EXECUTE FUNCTION set_company_id_on_session();

-- Step 16: For existing data, create a default company and assign all users to it
DO $$
DECLARE
  default_company_id UUID;
BEGIN
  -- Check if there are any companies
  IF NOT EXISTS (SELECT 1 FROM companies LIMIT 1) THEN
    -- Create a default company for existing data
    INSERT INTO companies (company_name, is_active)
    VALUES ('Mi Empresa', true)
    RETURNING id INTO default_company_id;
    
    -- Assign all existing profiles to this company
    UPDATE profiles SET company_id = default_company_id WHERE company_id IS NULL;
    
    -- Assign all existing records to this company
    UPDATE time_records SET company_id = default_company_id WHERE company_id IS NULL;
    UPDATE work_centers SET company_id = default_company_id WHERE company_id IS NULL;
    UPDATE vacation_requests SET company_id = default_company_id WHERE company_id IS NULL;
    UPDATE user_sessions SET company_id = default_company_id WHERE company_id IS NULL;
  END IF;
END $$;

-- Step 17: Make company_id NOT NULL after assigning existing data
ALTER TABLE profiles ALTER COLUMN company_id SET NOT NULL;
ALTER TABLE time_records ALTER COLUMN company_id SET NOT NULL;
ALTER TABLE work_centers ALTER COLUMN company_id SET NOT NULL;
ALTER TABLE vacation_requests ALTER COLUMN company_id SET NOT NULL;
ALTER TABLE user_sessions ALTER COLUMN company_id SET NOT NULL;

COMMENT ON TABLE companies IS 'Stores company information for multi-tenant architecture';
COMMENT ON TABLE invitation_codes IS 'Invitation codes for employees to join companies';
COMMENT ON COLUMN profiles.company_id IS 'Links user to their company for data isolation';
