-- Drop old problematic policies
DROP POLICY IF EXISTS "profiles_select_own" ON public.profiles;
DROP POLICY IF EXISTS "profiles_select_all_for_admin" ON public.profiles;
DROP POLICY IF EXISTS "profiles_insert_own" ON public.profiles;
DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
DROP POLICY IF EXISTS "profiles_update_all_for_admin" ON public.profiles;
DROP POLICY IF EXISTS "profiles_delete_for_admin" ON public.profiles;

DROP POLICY IF EXISTS "time_records_select_own" ON public.time_records;
DROP POLICY IF EXISTS "time_records_select_all_for_admin" ON public.time_records;
DROP POLICY IF EXISTS "time_records_insert_own" ON public.time_records;
DROP POLICY IF EXISTS "time_records_update_own" ON public.time_records;
DROP POLICY IF EXISTS "time_records_update_all_for_admin" ON public.time_records;
DROP POLICY IF EXISTS "time_records_delete_for_admin" ON public.time_records;

-- Create helper function to check if user is admin (prevents recursion)
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  );
END;
$$;

-- Profiles policies (fixed - no recursion)
CREATE POLICY "profiles_select_own"
  ON public.profiles FOR SELECT
  USING (auth.uid() = id);

CREATE POLICY "profiles_select_all_for_admin"
  ON public.profiles FOR SELECT
  USING (is_admin());

CREATE POLICY "profiles_insert_for_trigger"
  ON public.profiles FOR INSERT
  WITH CHECK (true);

CREATE POLICY "profiles_update_own"
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

CREATE POLICY "profiles_update_all_for_admin"
  ON public.profiles FOR UPDATE
  USING (is_admin())
  WITH CHECK (is_admin());

CREATE POLICY "profiles_delete_for_admin"
  ON public.profiles FOR DELETE
  USING (is_admin());

-- Time records policies (fixed - no recursion)
CREATE POLICY "time_records_select_own"
  ON public.time_records FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "time_records_select_all_for_admin"
  ON public.time_records FOR SELECT
  USING (is_admin());

CREATE POLICY "time_records_insert_own"
  ON public.time_records FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "time_records_insert_for_admin"
  ON public.time_records FOR INSERT
  WITH CHECK (is_admin());

CREATE POLICY "time_records_update_own"
  ON public.time_records FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "time_records_update_all_for_admin"
  ON public.time_records FOR UPDATE
  USING (is_admin())
  WITH CHECK (is_admin());

CREATE POLICY "time_records_delete_for_admin"
  ON public.time_records FOR DELETE
  USING (is_admin());
