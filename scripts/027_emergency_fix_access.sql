-- EMERGENCY FIX: Restore access to all accounts
-- This script fixes NULL company_id values and ensures everyone can log in

-- Step 1: Create default company if it doesn't exist
DO $$
DECLARE
  default_company_id UUID;
BEGIN
  -- Check if default company exists
  SELECT id INTO default_company_id FROM companies WHERE company_name = 'Mi Empresa' LIMIT 1;
  
  -- If not, create it
  IF default_company_id IS NULL THEN
    INSERT INTO companies (id, company_name, is_active, max_employees, subscription_plan)
    VALUES (
      gen_random_uuid(),
      'Mi Empresa',
      true,
      1000,
      'standard'
    )
    RETURNING id INTO default_company_id;
    
    RAISE NOTICE 'Created default company with ID: %', default_company_id;
  ELSE
    RAISE NOTICE 'Default company already exists with ID: %', default_company_id;
  END IF;
  
  -- Step 2: Fix all profiles with NULL company_id
  UPDATE profiles 
  SET company_id = default_company_id,
      is_active = COALESCE(is_active, true)
  WHERE company_id IS NULL;
  
  RAISE NOTICE 'Updated % profiles with NULL company_id', (SELECT COUNT(*) FROM profiles WHERE company_id = default_company_id);
  
  -- Step 3: Fix all time_records with NULL company_id
  UPDATE time_records tr
  SET company_id = p.company_id
  FROM profiles p
  WHERE tr.user_id = p.id AND tr.company_id IS NULL;
  
  -- Step 4: Fix all work_centers with NULL company_id
  UPDATE work_centers wc
  SET company_id = default_company_id
  WHERE wc.company_id IS NULL;
  
  -- Step 5: Fix all vacation_requests with NULL company_id
  UPDATE vacation_requests vr
  SET company_id = p.company_id
  FROM profiles p
  WHERE vr.user_id = p.id AND vr.company_id IS NULL;
  
  -- Step 6: Fix all user_sessions with NULL company_id
  UPDATE user_sessions us
  SET company_id = p.company_id
  FROM profiles p
  WHERE us.user_id = p.id AND us.company_id IS NULL;
  
  -- Step 7: Set owner_id for the default company if not set
  UPDATE companies c
  SET owner_id = (SELECT id FROM profiles WHERE role = 'admin' AND company_id = c.id LIMIT 1)
  WHERE c.id = default_company_id AND c.owner_id IS NULL;
  
END $$;

-- Step 8: Verify all profiles have company_id
DO $$
DECLARE
  null_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO null_count FROM profiles WHERE company_id IS NULL;
  
  IF null_count > 0 THEN
    RAISE EXCEPTION 'Still have % profiles with NULL company_id!', null_count;
  ELSE
    RAISE NOTICE 'SUCCESS: All profiles have valid company_id';
  END IF;
END $$;

-- Step 9: Temporarily disable RLS to allow access (we'll re-enable with proper policies)
ALTER TABLE profiles DISABLE ROW LEVEL SECURITY;
ALTER TABLE time_records DISABLE ROW LEVEL SECURITY;
ALTER TABLE work_centers DISABLE ROW LEVEL SECURITY;
ALTER TABLE vacation_requests DISABLE ROW LEVEL SECURITY;
ALTER TABLE user_sessions DISABLE ROW LEVEL SECURITY;
ALTER TABLE companies DISABLE ROW LEVEL SECURITY;
ALTER TABLE invitation_codes DISABLE ROW LEVEL SECURITY;

-- Step 10: Drop all existing RLS policies
DROP POLICY IF EXISTS "Users can view their own profile" ON profiles;
DROP POLICY IF EXISTS "Users can update their own profile" ON profiles;
DROP POLICY IF EXISTS "Admins can view all profiles in their company" ON profiles;
DROP POLICY IF EXISTS "Admins can update profiles in their company" ON profiles;
DROP POLICY IF EXISTS "Admins can insert profiles in their company" ON profiles;
DROP POLICY IF EXISTS "Admins can delete profiles in their company" ON profiles;

DROP POLICY IF EXISTS "Users can view their own time records" ON time_records;
DROP POLICY IF EXISTS "Users can insert their own time records" ON time_records;
DROP POLICY IF EXISTS "Users can update their own time records" ON time_records;
DROP POLICY IF EXISTS "Admins can view all time records in their company" ON time_records;
DROP POLICY IF EXISTS "Admins can manage time records in their company" ON time_records;

DROP POLICY IF EXISTS "Users can view work centers in their company" ON work_centers;
DROP POLICY IF EXISTS "Admins can manage work centers in their company" ON work_centers;

DROP POLICY IF EXISTS "Users can view their own vacation requests" ON vacation_requests;
DROP POLICY IF EXISTS "Users can insert their own vacation requests" ON vacation_requests;
DROP POLICY IF EXISTS "Admins can view all vacation requests in their company" ON vacation_requests;
DROP POLICY IF EXISTS "Admins can manage vacation requests in their company" ON vacation_requests;

DROP POLICY IF EXISTS "Users can view their own sessions" ON user_sessions;
DROP POLICY IF EXISTS "Users can manage their own sessions" ON user_sessions;

DROP POLICY IF EXISTS "Users can view their own company" ON companies;
DROP POLICY IF EXISTS "Admins can update their own company" ON companies;

DROP POLICY IF EXISTS "Admins can manage invitation codes in their company" ON invitation_codes;
DROP POLICY IF EXISTS "Anyone can view active invitation codes" ON invitation_codes;

-- Step 11: Create simple, working RLS policies
-- Profiles policies
CREATE POLICY "profiles_select_own" ON profiles FOR SELECT USING (auth.uid() = id);
CREATE POLICY "profiles_select_company" ON profiles FOR SELECT USING (
  company_id IN (SELECT company_id FROM profiles WHERE id = auth.uid())
);
CREATE POLICY "profiles_update_own" ON profiles FOR UPDATE USING (auth.uid() = id);
CREATE POLICY "profiles_admin_all" ON profiles FOR ALL USING (
  EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin' AND company_id = profiles.company_id)
);

-- Time records policies
CREATE POLICY "time_records_select_own" ON time_records FOR SELECT USING (user_id = auth.uid());
CREATE POLICY "time_records_insert_own" ON time_records FOR INSERT WITH CHECK (user_id = auth.uid());
CREATE POLICY "time_records_update_own" ON time_records FOR UPDATE USING (user_id = auth.uid());
CREATE POLICY "time_records_admin_all" ON time_records FOR ALL USING (
  EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin' AND company_id = time_records.company_id)
);

-- Work centers policies
CREATE POLICY "work_centers_select_company" ON work_centers FOR SELECT USING (
  company_id IN (SELECT company_id FROM profiles WHERE id = auth.uid())
);
CREATE POLICY "work_centers_admin_all" ON work_centers FOR ALL USING (
  EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin' AND company_id = work_centers.company_id)
);

-- Vacation requests policies
CREATE POLICY "vacation_requests_select_own" ON vacation_requests FOR SELECT USING (user_id = auth.uid());
CREATE POLICY "vacation_requests_insert_own" ON vacation_requests FOR INSERT WITH CHECK (user_id = auth.uid());
CREATE POLICY "vacation_requests_admin_all" ON vacation_requests FOR ALL USING (
  EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin' AND company_id = vacation_requests.company_id)
);

-- User sessions policies
CREATE POLICY "user_sessions_own" ON user_sessions FOR ALL USING (user_id = auth.uid());

-- Companies policies
CREATE POLICY "companies_select_own" ON companies FOR SELECT USING (
  id IN (SELECT company_id FROM profiles WHERE id = auth.uid())
);
CREATE POLICY "companies_admin_update" ON companies FOR UPDATE USING (
  EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin' AND company_id = companies.id)
);

-- Invitation codes policies
CREATE POLICY "invitation_codes_admin_all" ON invitation_codes FOR ALL USING (
  EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin' AND company_id = invitation_codes.company_id)
);
CREATE POLICY "invitation_codes_select_active" ON invitation_codes FOR SELECT USING (is_active = true);

-- Step 12: Re-enable RLS
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE time_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE work_centers ENABLE ROW LEVEL SECURITY;
ALTER TABLE vacation_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE invitation_codes ENABLE ROW LEVEL SECURITY;

-- Final verification
SELECT 
  'Profiles' as table_name,
  COUNT(*) as total_rows,
  COUNT(CASE WHEN company_id IS NULL THEN 1 END) as null_company_id,
  COUNT(CASE WHEN is_active = true THEN 1 END) as active_users
FROM profiles
UNION ALL
SELECT 
  'Companies' as table_name,
  COUNT(*) as total_rows,
  0 as null_company_id,
  COUNT(CASE WHEN is_active = true THEN 1 END) as active_companies
FROM companies;
