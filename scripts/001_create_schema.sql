-- Create profiles table with role (admin or employee)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin', 'employee')),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enable RLS on profiles
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- Create helper function to check if user is admin (prevents recursion)
CREATE OR REPLACE FUNCTION public.is_admin(user_id UUID)
RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = user_id AND role = 'admin'
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Simplified profiles policies using the helper function
CREATE POLICY "profiles_select_own"
  ON public.profiles FOR SELECT
  USING (auth.uid() = id);

CREATE POLICY "profiles_select_all_for_admin"
  ON public.profiles FOR SELECT
  USING (public.is_admin(auth.uid()));

CREATE POLICY "profiles_insert_own"
  ON public.profiles FOR INSERT
  WITH CHECK (true);

CREATE POLICY "profiles_update_own"
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id);

CREATE POLICY "profiles_update_all_for_admin"
  ON public.profiles FOR UPDATE
  USING (public.is_admin(auth.uid()));

CREATE POLICY "profiles_delete_for_admin"
  ON public.profiles FOR DELETE
  USING (public.is_admin(auth.uid()));

-- Add trigger to auto-create profile when user signs up
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, role)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', 'Usuario'),
    COALESCE(NEW.raw_user_meta_data->>'role', 'employee')
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- Create time_records table
CREATE TABLE IF NOT EXISTS public.time_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  clock_in_time TIMESTAMPTZ NOT NULL,
  clock_in_latitude DOUBLE PRECISION NOT NULL,
  clock_in_longitude DOUBLE PRECISION NOT NULL,
  clock_in_address TEXT,
  clock_out_time TIMESTAMPTZ,
  clock_out_latitude DOUBLE PRECISION,
  clock_out_longitude DOUBLE PRECISION,
  clock_out_address TEXT,
  total_hours DOUBLE PRECISION,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enable RLS on time_records
ALTER TABLE public.time_records ENABLE ROW LEVEL SECURITY;

-- Time records policies using the helper function
CREATE POLICY "time_records_select_own"
  ON public.time_records FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "time_records_select_all_for_admin"
  ON public.time_records FOR SELECT
  USING (public.is_admin(auth.uid()));

CREATE POLICY "time_records_insert_own"
  ON public.time_records FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "time_records_update_own"
  ON public.time_records FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "time_records_update_all_for_admin"
  ON public.time_records FOR UPDATE
  USING (public.is_admin(auth.uid()));

CREATE POLICY "time_records_delete_for_admin"
  ON public.time_records FOR DELETE
  USING (public.is_admin(auth.uid()));

-- Create function to calculate total hours
CREATE OR REPLACE FUNCTION calculate_total_hours()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.clock_out_time IS NOT NULL THEN
    NEW.total_hours := EXTRACT(EPOCH FROM (NEW.clock_out_time - NEW.clock_in_time)) / 3600;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger to auto-calculate total hours
DROP TRIGGER IF EXISTS calculate_hours_trigger ON public.time_records;
CREATE TRIGGER calculate_hours_trigger
  BEFORE INSERT OR UPDATE ON public.time_records
  FOR EACH ROW
  EXECUTE FUNCTION calculate_total_hours();
