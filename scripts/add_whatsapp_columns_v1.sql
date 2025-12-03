-- Add WhatsApp reminder columns to profiles table
ALTER TABLE profiles
ADD COLUMN IF NOT EXISTS phone_number TEXT,
ADD COLUMN IF NOT EXISTS whatsapp_reminders_enabled BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS reminder_time_minutes INTEGER DEFAULT 15;

-- Add comment to document the columns
COMMENT ON COLUMN profiles.phone_number IS 'Phone number in international format for WhatsApp reminders (e.g., +34612345678)';
COMMENT ON COLUMN profiles.whatsapp_reminders_enabled IS 'Whether WhatsApp reminders are enabled for this user';
COMMENT ON COLUMN profiles.reminder_time_minutes IS 'Minutes to wait after shift start before sending reminder';
