-- Script para implementar eliminación suave de empleados
-- Esto permite desactivar empleados en lugar de eliminarlos permanentemente

-- Agregar campo is_active a profiles
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT true;

-- Crear índice para búsquedas eficientes
CREATE INDEX IF NOT EXISTS idx_profiles_is_active ON profiles(is_active);

-- Actualizar RLS policies para filtrar por is_active
DROP POLICY IF EXISTS "Users can view profiles in their company" ON profiles;
CREATE POLICY "Users can view profiles in their company"
  ON profiles FOR SELECT
  USING (
    company_id = (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
    AND is_active = true
  );

-- Permitir a admins ver empleados inactivos
CREATE POLICY "Admins can view all profiles in their company including inactive"
  ON profiles FOR SELECT
  USING (
    company_id = (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
    AND (
      SELECT role FROM profiles WHERE id = auth.uid()
    ) = 'admin'
  );

-- Función para desactivar empleado en lugar de eliminarlo
CREATE OR REPLACE FUNCTION soft_delete_employee(employee_id UUID)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  -- Verificar que el usuario actual es admin
  IF (SELECT role FROM profiles WHERE id = auth.uid()) != 'admin' THEN
    RAISE EXCEPTION 'Solo los administradores pueden desactivar empleados';
  END IF;

  -- Verificar que el empleado pertenece a la misma empresa
  IF (SELECT company_id FROM profiles WHERE id = employee_id) != 
     (SELECT company_id FROM profiles WHERE id = auth.uid()) THEN
    RAISE EXCEPTION 'No puedes desactivar empleados de otra empresa';
  END IF;

  -- Desactivar el empleado
  UPDATE profiles
  SET is_active = false
  WHERE id = employee_id;
END;
$$;

-- Función para reactivar empleado
CREATE OR REPLACE FUNCTION reactivate_employee(employee_id UUID)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  -- Verificar que el usuario actual es admin
  IF (SELECT role FROM profiles WHERE id = auth.uid()) != 'admin' THEN
    RAISE EXCEPTION 'Solo los administradores pueden reactivar empleados';
  END IF;

  -- Verificar que el empleado pertenece a la misma empresa
  IF (SELECT company_id FROM profiles WHERE id = employee_id) != 
     (SELECT company_id FROM profiles WHERE id = auth.uid()) THEN
    RAISE EXCEPTION 'No puedes reactivar empleados de otra empresa';
  END IF;

  -- Reactivar el empleado
  UPDATE profiles
  SET is_active = true
  WHERE id = employee_id;
END;
$$;

-- Marcar todos los empleados existentes como activos
UPDATE profiles SET is_active = true WHERE is_active IS NULL;

COMMENT ON COLUMN profiles.is_active IS 'Indica si el empleado está activo. Los empleados inactivos no pueden iniciar sesión pero sus datos se conservan.';
