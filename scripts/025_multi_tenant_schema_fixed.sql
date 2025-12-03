-- Multi-Tenant Architecture Implementation (Fixed Version)
-- This script converts the single-company app to support multiple companies with complete data isolation

-- Step 1: Create companies table (repurpose existing company_settings)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'company_settings') THEN
    ALTER TABLE company_settings RENAME TO companies;
  END IF;
END $$;

-- Add missing columns to companies table
ALTER TABLE companies
  ADD COLUMN IF NOT EXISTS subscription_plan TEXT DEFAULT 'free',
  ADD COLUMN IF NOT EXISTS max_employees INTEGER DEFAULT 50,
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT true,
  ADD COLUMN IF NOT EXISTS owner_id UUID REFERENCES auth.users(id);

-- Step 2: Create a default company FIRST (before adding columns)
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
    
    RAISE NOTICE 'Created default company with id: %', default_company_id;
  END IF;
END $$;

-- Step 3: Add company_id columns as NULLABLE first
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

-- Step 4: Update ALL existing rows to have the default company_id
DO $$
DECLARE
  default_company_id UUID;
BEGIN
  -- Get the first company (should be the default one we just created)
  SELECT id INTO default_company_id FROM companies ORDER BY created_at LIMIT 1;
  
  IF default_company_id IS NOT NULL THEN
    -- Update all tables with NULL company_id
    UPDATE profiles SET company_id = default_company_id WHERE company_id IS NULL;
    UPDATE time_records SET company_id = default_company_id WHERE company_id IS NULL;
    UPDATE work_centers SET company_id = default_company_id WHERE company_id IS NULL;
    UPDATE vacation_requests SET company_id = default_company_id WHERE company_id IS NULL;
    UPDATE user_sessions SET company_id = default_company_id WHERE company_id IS NULL;
    
    RAISE NOTICE 'Updated all existing records with company_id: %', default_company_id;
  END IF;
END $$;

-- Step 5: Verify no NULL values remain before adding NOT NULL constraint
DO $$
DECLARE
  null_profiles INTEGER;
  null_time_records INTEGER;
  null_work_centers INTEGER;
  null_vacation_requests INTEGER;
  null_user_sessions INTEGER;
BEGIN
  SELECT COUNT(*) INTO null_profiles FROM profiles WHERE company_id IS NULL;
  SELECT COUNT(*) INTO null_time_records FROM time_records WHERE company_id IS NULL;
  SELECT COUNT(*) INTO null_work_centers FROM work_centers WHERE company_id IS NULL;
  SELECT COUNT(*) INTO null_vacation_requests FROM vacation_requests WHERE company_id IS NULL;
  SELECT COUNT(*) INTO null_user_sessions FROM user_sessions WHERE company_id IS NULL;
  
  IF null_profiles > 0 OR null_time_records > 0 OR null_work_centers > 0 OR 
     null_vacation_requests > 0 OR null_user_sessions > 0 THEN
    RAISE EXCEPTION 'Found NULL company_id values: profiles=%, time_records=%, work_centers=%, vacation_requests=%, user_sessions=%',
      null_profiles, null_time_records, null_work_centers, null_vacation_requests, null_user_sessions;
  END IF;
  
  RAISE NOTICE 'All records have company_id assigned. Safe to add NOT NULL constraint.';
END $$;

-- Step 6: NOW add NOT NULL constraints
ALTER TABLE profiles ALTER COLUMN company_id SET NOT NULL;
ALTER TABLE time_records ALTER COLUMN company_id SET NOT NULL;
ALTER TABLE work_centers ALTER COLUMN company_id SET NOT NULL;
ALTER TABLE vacation_requests ALTER COLUMN company_id SET NOT NULL;
ALTER TABLE user_sessions ALTER COLUMN company_id SET NOT NULL;

-- Step 7: Create invitation codes table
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

-- Step 8: Create indexes
CREATE INDEX IF NOT EXISTS idx_invitation_codes_code ON invitation_codes(code);
CREATE INDEX IF NOT EXISTS idx_invitation_codes_company ON invitation_codes(company_id);
CREATE INDEX IF NOT EXISTS idx_profiles_company ON profiles(company_id);
CREATE INDEX IF NOT EXISTS idx_time_records_company ON time_records(company_id);
CREATE INDEX IF NOT EXISTS idx_work_centers_company ON work_centers(company_id);
CREATE INDEX IF NOT EXISTS idx_vacation_requests_company ON vacation_requests(company_id);
CREATE INDEX IF NOT EXISTS idx_user_sessions_company ON user_sessions(company_id);

-- Step 9: Update RLS policies for companies table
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

-- Step 10: Update RLS policies for profiles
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

-- Step 11: Update RLS policies for time_records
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

-- Step 12: Update RLS policies for work_centers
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

-- Step 13: Update RLS policies for vacation_requests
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

-- Step 14: Update RLS policies for user_sessions
DROP POLICY IF EXISTS "Users can manage own sessions" ON user_sessions;

CREATE POLICY "Users can manage own sessions"
  ON user_sessions FOR ALL
  USING (
    user_id = auth.uid() AND
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

-- Step 15: RLS policies for invitation_codes
DROP POLICY IF EXISTS "Admins can manage invitation codes" ON invitation_codes;
DROP POLICY IF EXISTS "Anyone can view valid invitation codes" ON invitation_codes;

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

-- Step 16: Function to generate invitation code
CREATE OR REPLACE FUNCTION generate_invitation_code()
RETURNS TEXT AS $$
DECLARE
  code TEXT;
  exists BOOLEAN;
BEGIN
  LOOP
    code := upper(substring(md5(random()::text) from 1 for 8));
    SELECT EXISTS(SELECT 1 FROM invitation_codes WHERE invitation_codes.code = code) INTO exists;
    EXIT WHEN NOT exists;
  END LOOP;
  RETURN code;
END;
$$ LANGUAGE plpgsql;

-- Step 17: Triggers to auto-set company_id
CREATE OR REPLACE FUNCTION set_company_id_on_time_record()
RETURNS TRIGGER AS $$
BEGIN
  SELECT company_id INTO NEW.company_id FROM profiles WHERE id = NEW.user_id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS set_company_id_time_records ON time_records;
CREATE TRIGGER set_company_id_time_records
  BEFORE INSERT ON time_records
  FOR EACH ROW
  EXECUTE FUNCTION set_company_id_on_time_record();

CREATE OR REPLACE FUNCTION set_company_id_on_vacation_request()
RETURNS TRIGGER AS $$
BEGIN
  SELECT company_id INTO NEW.company_id FROM profiles WHERE id = NEW.user_id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS set_company_id_vacation_requests ON vacation_requests;
CREATE TRIGGER set_company_id_vacation_requests
  BEFORE INSERT ON vacation_requests
  FOR EACH ROW
  EXECUTE FUNCTION set_company_id_on_vacation_request();

CREATE OR REPLACE FUNCTION set_company_id_on_session()
RETURNS TRIGGER AS $$
BEGIN
  SELECT company_id INTO NEW.company_id FROM profiles WHERE id = NEW.user_id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS set_company_id_user_sessions ON user_sessions;
CREATE TRIGGER set_company_id_user_sessions
  BEFORE INSERT ON user_sessions
  FOR EACH ROW
  EXECUTE FUNCTION set_company_id_on_session();

-- Final step: Add comments
COMMENT ON TABLE companies IS 'Stores company information for multi-tenant architecture';
COMMENT ON TABLE invitation_codes IS 'Invitation codes for employees to join companies';
COMMENT ON COLUMN profiles.company_id IS 'Links user to their company for data isolation';
