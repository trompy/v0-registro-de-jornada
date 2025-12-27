-- Agregar campos de vacaciones a la tabla profiles
ALTER TABLE profiles
ADD COLUMN IF NOT EXISTS vacation_days_per_year INTEGER DEFAULT 24,
ADD COLUMN IF NOT EXISTS vacation_days_used INTEGER DEFAULT 0;

-- Crear tabla de solicitudes de vacaciones
CREATE TABLE IF NOT EXISTS vacation_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  days_count INTEGER NOT NULL,
  reason TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  reviewed_at TIMESTAMP WITH TIME ZONE,
  reviewed_by UUID REFERENCES profiles(id),
  admin_notes TEXT
);

-- Índices para mejorar el rendimiento
CREATE INDEX IF NOT EXISTS idx_vacation_requests_user_id ON vacation_requests(user_id);
CREATE INDEX IF NOT EXISTS idx_vacation_requests_status ON vacation_requests(status);
CREATE INDEX IF NOT EXISTS idx_vacation_requests_dates ON vacation_requests(start_date, end_date);

-- RLS Policies
ALTER TABLE vacation_requests ENABLE ROW LEVEL SECURITY;

-- Los empleados pueden ver sus propias solicitudes
CREATE POLICY "Users can view own vacation requests"
  ON vacation_requests FOR SELECT
  USING (auth.uid() = user_id);

-- Los empleados pueden crear sus propias solicitudes
CREATE POLICY "Users can create own vacation requests"
  ON vacation_requests FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- Los administradores pueden ver todas las solicitudes
CREATE POLICY "Admins can view all vacation requests"
  ON vacation_requests FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.role = 'admin'
    )
  );

-- Los administradores pueden actualizar solicitudes
CREATE POLICY "Admins can update vacation requests"
  ON vacation_requests FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.role = 'admin'
    )
  );

-- Renombrado current_date a check_date para evitar conflicto con palabra reservada
-- Función para calcular días laborables entre dos fechas (excluyendo fines de semana)
CREATE OR REPLACE FUNCTION calculate_working_days(start_date DATE, end_date DATE)
RETURNS INTEGER AS $$
DECLARE
  days INTEGER := 0;
  check_date DATE := start_date;
BEGIN
  WHILE check_date <= end_date LOOP
    -- Contar solo días de lunes a viernes (1-5)
    IF EXTRACT(DOW FROM check_date) BETWEEN 1 AND 5 THEN
      days := days + 1;
    END IF;
    check_date := check_date + 1;
  END LOOP;
  RETURN days;
END;
$$ LANGUAGE plpgsql;
