-- Fix work_centers table: add missing columns and fix RLS policies

-- Step 1: Add company_id column if not exists
ALTER TABLE public.work_centers
ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE;

-- Step 2: Add missing columns
ALTER TABLE public.work_centers
ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT true,
ADD COLUMN IF NOT EXISTS max_daily_hours NUMERIC(4,2) DEFAULT 8.00;

-- Step 3: Create index for company_id
CREATE INDEX IF NOT EXISTS idx_work_centers_company_id ON public.work_centers(company_id);

-- Step 4: Drop all existing policies
DROP POLICY IF EXISTS "work_centers_select_all" ON public.work_centers;
DROP POLICY IF EXISTS "work_centers_insert_all" ON public.work_centers;
DROP POLICY IF EXISTS "work_centers_update_all" ON public.work_centers;
DROP POLICY IF EXISTS "work_centers_delete_all" ON public.work_centers;
DROP POLICY IF EXISTS "work_centers_insert_admin" ON public.work_centers;
DROP POLICY IF EXISTS "work_centers_update_admin" ON public.work_centers;
DROP POLICY IF EXISTS "work_centers_delete_admin" ON public.work_centers;
DROP POLICY IF EXISTS "Users can view work centers in their company" ON public.work_centers;
DROP POLICY IF EXISTS "Admins can manage work centers" ON public.work_centers;

-- Step 5: Create new simple policies that work
CREATE POLICY "Users can view work centers in their company"
  ON public.work_centers
  FOR SELECT
  TO authenticated
  USING (
    company_id IN (
      SELECT company_id FROM public.profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY "Admins can insert work centers"
  ON public.work_centers
  FOR INSERT
  TO authenticated
  WITH CHECK (
    company_id IN (
      SELECT company_id FROM public.profiles WHERE id = auth.uid() AND role = 'admin'
    )
  );

CREATE POLICY "Admins can update work centers"
  ON public.work_centers
  FOR UPDATE
  TO authenticated
  USING (
    company_id IN (
      SELECT company_id FROM public.profiles WHERE id = auth.uid() AND role = 'admin'
    )
  )
  WITH CHECK (
    company_id IN (
      SELECT company_id FROM public.profiles WHERE id = auth.uid() AND role = 'admin'
    )
  );

CREATE POLICY "Admins can delete work centers"
  ON public.work_centers
  FOR DELETE
  TO authenticated
  USING (
    company_id IN (
      SELECT company_id FROM public.profiles WHERE id = auth.uid() AND role = 'admin'
    )
  );

-- Step 6: Update existing work_centers without company_id
UPDATE public.work_centers
SET company_id = (
  SELECT company_id FROM public.profiles WHERE id = work_centers.created_by LIMIT 1
)
WHERE company_id IS NULL AND created_by IS NOT NULL;

-- Step 7: For work_centers still without company_id, assign to first company
UPDATE public.work_centers
SET company_id = (SELECT id FROM public.companies LIMIT 1)
WHERE company_id IS NULL;

-- Step 8: Make company_id NOT NULL
ALTER TABLE public.work_centers
ALTER COLUMN company_id SET NOT NULL;

-- Step 9: Ensure RLS is enabled
ALTER TABLE public.work_centers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.work_centers FORCE ROW LEVEL SECURITY;
