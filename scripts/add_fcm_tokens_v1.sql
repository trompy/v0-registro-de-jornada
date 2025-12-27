-- Agregar columna para almacenar tokens FCM en la tabla profiles
ALTER TABLE profiles
ADD COLUMN IF NOT EXISTS fcm_token TEXT;

-- Crear índice para búsquedas rápidas por token
CREATE INDEX IF NOT EXISTS idx_profiles_fcm_token ON profiles(fcm_token);

-- Crear tabla para gestionar múltiples tokens por usuario (si tienen varios dispositivos)
CREATE TABLE IF NOT EXISTS fcm_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  token TEXT NOT NULL,
  device_type TEXT, -- 'web', 'ios', 'android'
  device_info TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  last_used_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  is_active BOOLEAN DEFAULT true,
  UNIQUE(user_id, token)
);

-- Índices para consultas eficientes
CREATE INDEX IF NOT EXISTS idx_fcm_tokens_user_id ON fcm_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_fcm_tokens_company_id ON fcm_tokens(company_id);
CREATE INDEX IF NOT EXISTS idx_fcm_tokens_active ON fcm_tokens(is_active) WHERE is_active = true;

-- Habilitar RLS
ALTER TABLE fcm_tokens ENABLE ROW LEVEL SECURITY;

-- Política: Los usuarios pueden gestionar sus propios tokens
CREATE POLICY "Users can manage own tokens" ON fcm_tokens
  FOR ALL
  USING (auth.uid() = user_id);

-- Política: Los admins pueden ver tokens de su empresa
CREATE POLICY "Admins can view company tokens" ON fcm_tokens
  FOR SELECT
  USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid() AND role = 'admin'
    )
  );

COMMENT ON TABLE fcm_tokens IS 'Almacena tokens FCM para notificaciones push en múltiples dispositivos';
