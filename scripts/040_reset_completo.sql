-- RESET COMPLETO - Restaura la funcionalidad básica de la aplicación
-- Ejecuta este script en Supabase SQL Editor

-- 1. Deshabilitar RLS en todas las tablas
ALTER TABLE profiles DISABLE ROW LEVEL SECURITY;
ALTER TABLE companies DISABLE ROW LEVEL SECURITY;
ALTER TABLE time_records DISABLE ROW LEVEL SECURITY;
ALTER TABLE vacation_requests DISABLE ROW LEVEL SECURITY;
ALTER TABLE work_centers DISABLE ROW LEVEL SECURITY;
ALTER TABLE user_sessions DISABLE ROW LEVEL SECURITY;

-- 2. Eliminar TODAS las políticas RLS
DO $$ 
DECLARE 
    r RECORD;
BEGIN
    FOR r IN (SELECT schemaname, tablename, policyname 
              FROM pg_policies 
              WHERE schemaname = 'public') 
    LOOP
        EXECUTE 'DROP POLICY IF EXISTS ' || quote_ident(r.policyname) || 
                ' ON ' || quote_ident(r.schemaname) || '.' || quote_ident(r.tablename);
    END LOOP;
END $$;

-- 3. Hacer company_id opcional (no obligatorio)
ALTER TABLE profiles ALTER COLUMN company_id DROP NOT NULL;
ALTER TABLE time_records ALTER COLUMN company_id DROP NOT NULL;
ALTER TABLE vacation_requests ALTER COLUMN company_id DROP NOT NULL;
ALTER TABLE work_centers ALTER COLUMN company_id DROP NOT NULL;
ALTER TABLE user_sessions ALTER COLUMN company_id DROP NOT NULL;

-- 4. Crear empresa por defecto
INSERT INTO companies (id, company_name) 
VALUES ('00000000-0000-0000-0000-000000000001', 'Mi Empresa')
ON CONFLICT (id) DO NOTHING;

-- 5. Asignar empresa por defecto a todos los usuarios existentes
UPDATE profiles SET company_id = '00000000-0000-0000-0000-000000000001' WHERE company_id IS NULL;
UPDATE time_records SET company_id = '00000000-0000-0000-0000-000000000001' WHERE company_id IS NULL;
UPDATE vacation_requests SET company_id = '00000000-0000-0000-0000-000000000001' WHERE company_id IS NULL;
UPDATE work_centers SET company_id = '00000000-0000-0000-0000-000000000001' WHERE company_id IS NULL;
UPDATE user_sessions SET company_id = '00000000-0000-0000-0000-000000000001' WHERE company_id IS NULL;

-- 6. Activar todos los usuarios
UPDATE profiles SET is_active = true WHERE is_active IS NULL OR is_active = false;

-- Listo! Tu aplicación debería funcionar ahora
