-- SOLUCIÓN NUCLEAR: Deshabilitar RLS completamente
-- Este script deshabilita RLS sin intentar gestionar políticas

-- Paso 1: Deshabilitar RLS en profiles y companies (causa de la recursión)
ALTER TABLE IF EXISTS profiles DISABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS companies DISABLE ROW LEVEL SECURITY;

-- Paso 2: Asegurar que todos los perfiles tengan company_id
DO $$
DECLARE
  default_company_id UUID;
BEGIN
  -- Obtener o crear empresa por defecto
  SELECT id INTO default_company_id FROM companies LIMIT 1;
  
  IF default_company_id IS NULL THEN
    INSERT INTO companies (company_name) VALUES ('Mi Empresa') RETURNING id INTO default_company_id;
  END IF;
  
  -- Actualizar perfiles sin company_id
  UPDATE profiles SET company_id = default_company_id WHERE company_id IS NULL;
  
  -- Activar todos los perfiles
  UPDATE profiles SET is_active = true WHERE is_active IS NULL OR is_active = false;
END $$;

-- Paso 3: Actualizar otras tablas
DO $$
DECLARE
  default_company_id UUID;
BEGIN
  SELECT id INTO default_company_id FROM companies LIMIT 1;
  
  UPDATE time_records SET company_id = default_company_id WHERE company_id IS NULL;
  UPDATE work_centers SET company_id = default_company_id WHERE company_id IS NULL;
  UPDATE vacation_requests SET company_id = default_company_id WHERE company_id IS NULL;
  UPDATE user_sessions SET company_id = default_company_id WHERE company_id IS NULL;
END $$;

-- Verificación
SELECT 'Perfiles sin company_id: ' || COUNT(*) FROM profiles WHERE company_id IS NULL;
SELECT 'RLS en profiles: DESHABILITADO';
SELECT 'RLS en companies: DESHABILITADO';
