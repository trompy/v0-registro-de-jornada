-- Create company_settings table
CREATE TABLE IF NOT EXISTS public.company_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_name TEXT NOT NULL DEFAULT 'Mi Empresa',
  logo_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Insert default company settings (only one row should exist)
INSERT INTO public.company_settings (company_name)
VALUES ('Mi Empresa')
ON CONFLICT DO NOTHING;

-- Enable RLS
ALTER TABLE public.company_settings ENABLE ROW LEVEL SECURITY;

-- Allow everyone to read company settings
CREATE POLICY "company_settings_select_all"
ON public.company_settings
FOR SELECT
TO authenticated
USING (true);

-- Only admins can update company settings
CREATE POLICY "company_settings_update_admin"
ON public.company_settings
FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.profiles
    WHERE profiles.id = auth.uid()
    AND profiles.role = 'admin'
  )
);

-- Create function to update timestamp
CREATE OR REPLACE FUNCTION update_company_settings_timestamp()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger for updated_at
CREATE TRIGGER update_company_settings_timestamp
BEFORE UPDATE ON public.company_settings
FOR EACH ROW
EXECUTE FUNCTION update_company_settings_timestamp();
