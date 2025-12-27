-- Tabla para almacenar días festivos
CREATE TABLE IF NOT EXISTS public.holidays (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  name TEXT NOT NULL,
  is_national BOOLEAN DEFAULT true,
  location TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  created_by UUID REFERENCES profiles(id),
  UNIQUE(company_id, date)
);

-- Añadir columnas a profiles para WhatsApp
ALTER TABLE public.profiles 
ADD COLUMN IF NOT EXISTS phone_number TEXT,
ADD COLUMN IF NOT EXISTS whatsapp_reminders_enabled BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS reminder_time_minutes INTEGER DEFAULT 15;

-- Crear índices para mejorar el rendimiento
CREATE INDEX IF NOT EXISTS idx_holidays_company_date ON public.holidays(company_id, date);
CREATE INDEX IF NOT EXISTS idx_profiles_phone ON public.profiles(phone_number) WHERE phone_number IS NOT NULL;

COMMENT ON TABLE public.holidays IS 'Almacena días festivos por empresa y ubicación';
COMMENT ON COLUMN public.profiles.phone_number IS 'Número de teléfono con WhatsApp del empleado (formato internacional)';
COMMENT ON COLUMN public.profiles.whatsapp_reminders_enabled IS 'Si el empleado quiere recibir recordatorios por WhatsApp';
COMMENT ON COLUMN public.profiles.reminder_time_minutes IS 'Minutos después del inicio del turno para enviar recordatorio si no ha fichado';
