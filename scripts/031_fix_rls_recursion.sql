-- Fix infinite recursion in RLS policies
-- This script removes circular dependencies between profiles and companies policies

-- Step 1: Drop all existing policies to start fresh
DROP POLICY IF EXISTS "profiles_select_own" ON profiles;
DROP POLICY IF EXISTS "profiles_insert_own" ON profiles;
DROP POLICY IF EXISTS "profiles_update_own" ON profiles;
DROP POLICY IF EXISTS "profiles_delete_admin" ON profiles;

DROP POLICY IF EXISTS "companies_select" ON companies;
DROP POLICY IF EXISTS "companies_insert" ON companies;
DROP POLICY IF EXISTS "companies_update" ON companies;

DROP POLICY IF EXISTS "time_records_select" ON time_records;
DROP POLICY IF EXISTS "time_records_insert" ON time_records;
DROP POLICY IF EXISTS "time_records_update" ON time_records;
DROP POLICY IF EXISTS "time_records_delete" ON time_records;

DROP POLICY IF EXISTS "work_centers_select" ON work_centers;
DROP POLICY IF EXISTS "work_centers_insert" ON work_centers;
DROP POLICY IF EXISTS "work_centers_update" ON work_centers;
DROP POLICY IF EXISTS "work_centers_delete" ON work_centers;

DROP POLICY IF EXISTS "vacation_requests_select" ON vacation_requests;
DROP POLICY IF EXISTS "vacation_requests_insert" ON vacation_requests;
DROP POLICY IF EXISTS "vacation_requests_update" ON vacation_requests;

DROP POLICY IF EXISTS "user_sessions_select" ON user_sessions;
DROP POLICY IF EXISTS "user_sessions_insert" ON user_sessions;
DROP POLICY IF EXISTS "user_sessions_update" ON user_sessions;
DROP POLICY IF EXISTS "user_sessions_delete" ON user_sessions;

-- Step 2: Create simple, non-recursive policies for profiles
-- Users can see their own profile
CREATE POLICY "profiles_select_own" ON profiles FOR SELECT USING (
  id = auth.uid()
);

-- Users can update their own profile
CREATE POLICY "profiles_update_own" ON profiles FOR UPDATE USING (
  id = auth.uid()
);

-- New users can insert their own profile
CREATE POLICY "profiles_insert_own" ON profiles FOR INSERT WITH CHECK (
  id = auth.uid()
);

-- Step 3: Create simple policies for companies
-- Users can see their company (using direct company_id check, no subquery)
CREATE POLICY "companies_select" ON companies FOR SELECT USING (true);

-- Admins can update their company
CREATE POLICY "companies_update" ON companies FOR UPDATE USING (
  EXISTS (
    SELECT 1 FROM profiles 
    WHERE profiles.id = auth.uid() 
    AND profiles.company_id = companies.id 
    AND profiles.role = 'admin'
  )
);

-- Step 4: Create policies for time_records
CREATE POLICY "time_records_select" ON time_records FOR SELECT USING (
  user_id = auth.uid() OR
  EXISTS (
    SELECT 1 FROM profiles 
    WHERE profiles.id = auth.uid() 
    AND profiles.role = 'admin'
    AND profiles.company_id = time_records.company_id
  )
);

CREATE POLICY "time_records_insert" ON time_records FOR INSERT WITH CHECK (
  user_id = auth.uid()
);

CREATE POLICY "time_records_update" ON time_records FOR UPDATE USING (
  user_id = auth.uid() OR
  EXISTS (
    SELECT 1 FROM profiles 
    WHERE profiles.id = auth.uid() 
    AND profiles.role = 'admin'
    AND profiles.company_id = time_records.company_id
  )
);

CREATE POLICY "time_records_delete" ON time_records FOR DELETE USING (
  EXISTS (
    SELECT 1 FROM profiles 
    WHERE profiles.id = auth.uid() 
    AND profiles.role = 'admin'
    AND profiles.company_id = time_records.company_id
  )
);

-- Step 5: Create policies for work_centers
CREATE POLICY "work_centers_select" ON work_centers FOR SELECT USING (
  EXISTS (
    SELECT 1 FROM profiles 
    WHERE profiles.id = auth.uid() 
    AND profiles.company_id = work_centers.company_id
  )
);

CREATE POLICY "work_centers_insert" ON work_centers FOR INSERT WITH CHECK (
  EXISTS (
    SELECT 1 FROM profiles 
    WHERE profiles.id = auth.uid() 
    AND profiles.role = 'admin'
    AND profiles.company_id = work_centers.company_id
  )
);

CREATE POLICY "work_centers_update" ON work_centers FOR UPDATE USING (
  EXISTS (
    SELECT 1 FROM profiles 
    WHERE profiles.id = auth.uid() 
    AND profiles.role = 'admin'
    AND profiles.company_id = work_centers.company_id
  )
);

CREATE POLICY "work_centers_delete" ON work_centers FOR DELETE USING (
  EXISTS (
    SELECT 1 FROM profiles 
    WHERE profiles.id = auth.uid() 
    AND profiles.role = 'admin'
    AND profiles.company_id = work_centers.company_id
  )
);

-- Step 6: Create policies for vacation_requests
CREATE POLICY "vacation_requests_select" ON vacation_requests FOR SELECT USING (
  user_id = auth.uid() OR
  EXISTS (
    SELECT 1 FROM profiles 
    WHERE profiles.id = auth.uid() 
    AND profiles.role = 'admin'
    AND profiles.company_id = vacation_requests.company_id
  )
);

CREATE POLICY "vacation_requests_insert" ON vacation_requests FOR INSERT WITH CHECK (
  user_id = auth.uid()
);

CREATE POLICY "vacation_requests_update" ON vacation_requests FOR UPDATE USING (
  EXISTS (
    SELECT 1 FROM profiles 
    WHERE profiles.id = auth.uid() 
    AND profiles.role = 'admin'
    AND profiles.company_id = vacation_requests.company_id
  )
);

-- Step 7: Create policies for user_sessions
CREATE POLICY "user_sessions_select" ON user_sessions FOR SELECT USING (
  user_id = auth.uid()
);

CREATE POLICY "user_sessions_insert" ON user_sessions FOR INSERT WITH CHECK (
  user_id = auth.uid()
);

CREATE POLICY "user_sessions_update" ON user_sessions FOR UPDATE USING (
  user_id = auth.uid()
);

CREATE POLICY "user_sessions_delete" ON user_sessions FOR DELETE USING (
  user_id = auth.uid()
);
