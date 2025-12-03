-- SCRIPT FINAL: Restaurar funcionalidad completa
-- Este script deshabilita RLS en TODAS las tablas y arregla los datos

-- 1. Deshabilitar RLS en TODAS las tablas
ALTER TABLE profiles DISABLE ROW LEVEL SECURITY;
ALTER TABLE companies DISABLE ROW LEVEL SECURITY;
ALTER TABLE time_records DISABLE ROW LEVEL SECURITY;
ALTER TABLE work_centers DISABLE ROW LEVEL SECURITY;
ALTER TABLE vacation_requests DISABLE ROW LEVEL SECURITY;
ALTER TABLE user_sessions DISABLE ROW LEVEL SECURITY;
ALTER TABLE invitation_codes DISABLE ROW LEVEL SECURITY;

-- 2. Crear empresa por defecto si no existe
INSERT INTO companies (id, company_name, is_active, created_at)
VALUES ('00000000-0000-0000-0000-000000000001', 'Mi Empresa', true, NOW())
ON CONFLICT (id) DO NOTHING;

-- 3. Actualizar todos los registros con company_id NULL
UPDATE profiles SET company_id = '00000000-0000-0000-0000-000000000001' WHERE company_id IS NULL;
UPDATE profiles SET is_active = true WHERE is_active IS NULL;
UPDATE time_records SET company_id = '00000000-0000-0000-0000-000000000001' WHERE company_id IS NULL;
UPDATE work_centers SET company_id = '00000000-0000-0000-0000-000000000001' WHERE company_id IS NULL;
UPDATE vacation_requests SET company_id = '00000000-0000-0000-0000-000000000001' WHERE company_id IS NULL;
UPDATE user_sessions SET company_id = '00000000-0000-0000-0000-000000000001' WHERE company_id IS NULL;

-- 4. Hacer company_id nullable para evitar errores futuros
ALTER TABLE profiles ALTER COLUMN company_id DROP NOT NULL;
ALTER TABLE time_records ALTER COLUMN company_id DROP NOT NULL;
ALTER TABLE work_centers ALTER COLUMN company_id DROP NOT NULL;
ALTER TABLE vacation_requests ALTER COLUMN company_id DROP NOT NULL;
ALTER TABLE user_sessions ALTER COLUMN company_id DROP NOT NULL;
