-- Create holidays table
CREATE TABLE IF NOT EXISTS public.holidays (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  name TEXT NOT NULL,
  location TEXT,
  is_national BOOLEAN DEFAULT false,
  created_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(company_id, date)
);

-- Add index for faster queries
CREATE INDEX IF NOT EXISTS idx_holidays_company_date ON public.holidays(company_id, date);
CREATE INDEX IF NOT EXISTS idx_holidays_date ON public.holidays(date);

-- Enable RLS
ALTER TABLE public.holidays ENABLE ROW LEVEL SECURITY;

-- Policy: Users can view holidays from their company
CREATE POLICY "Users can view company holidays"
  ON public.holidays
  FOR SELECT
  USING (
    company_id IN (
      SELECT company_id FROM public.profiles WHERE id = auth.uid()
    )
  );

-- Policy: Admins can manage holidays
CREATE POLICY "Admins can manage company holidays"
  ON public.holidays
  FOR ALL
  USING (
    company_id IN (
      SELECT company_id FROM public.profiles 
      WHERE id = auth.uid() AND role = 'admin'
    )
  );

COMMENT ON TABLE public.holidays IS 'Company holidays where employees should not receive clock-in reminders';
