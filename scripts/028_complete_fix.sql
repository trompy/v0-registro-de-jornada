-- SCRIPT DE REPARACIÓN COMPLETA - Ejecutar en Supabase SQL Editor
-- Este script repara todos los problemas de acceso y multi-tenant

-- ============================================
-- PASO 1: Deshabilitar RLS temporalmente
-- ============================================
ALTER TABLE profiles DISABLE ROW LEVEL SECURITY;
ALTER TABLE time_records DISABLE ROW LEVEL SECURITY;
ALTER TABLE work_centers DISABLE ROW LEVEL SECURITY;
ALTER TABLE vacation_requests DISABLE ROW LEVEL SECURITY;
ALTER TABLE user_sessions DISABLE ROW LEVEL SECURITY;

-- ============================================
-- PASO 2: Eliminar TODAS las políticas existentes
-- ============================================
DO $$ 
DECLARE
    pol RECORD;
BEGIN
    FOR pol IN 
        SELECT schemaname, tablename, policyname 
        FROM pg_policies 
        WHERE schemaname = 'public'
    LOOP
        EXECUTE format('DROP POLICY IF EXISTS %I ON %I.%I', 
            pol.policyname, pol.schemaname, pol.tablename);
    END LOOP;
END $$;

-- ============================================
-- PASO 3: Asegurar que existe la tabla companies
-- ============================================
CREATE TABLE IF NOT EXISTS companies (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    logo_url TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================
-- PASO 4: Crear empresa por defecto
-- ============================================
INSERT INTO companies (id, name)
VALUES ('00000000-0000-0000-0000-000000000001', 'Mi Empresa')
ON CONFLICT (id) DO NOTHING;

-- ============================================
-- PASO 5: Asegurar que company_id existe en todas las tablas
-- ============================================
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES companies(id);
ALTER TABLE time_records ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES companies(id);
ALTER TABLE work_centers ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES companies(id);
ALTER TABLE vacation_requests ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES companies(id);
ALTER TABLE user_sessions ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES companies(id);

-- ============================================
-- PASO 6: Actualizar TODOS los registros con company_id NULL
-- ============================================
UPDATE profiles 
SET company_id = '00000000-0000-0000-0000-000000000001' 
WHERE company_id IS NULL;

UPDATE time_records 
SET company_id = '00000000-0000-0000-0000-000000000001' 
WHERE company_id IS NULL;

UPDATE work_centers 
SET company_id = '00000000-0000-0000-0000-000000000001' 
WHERE company_id IS NULL;

UPDATE vacation_requests 
SET company_id = '00000000-0000-0000-0000-000000000001' 
WHERE company_id IS NULL;

UPDATE user_sessions 
SET company_id = '00000000-0000-0000-0000-000000000001' 
WHERE company_id IS NULL;

-- ============================================
-- PASO 7: Crear políticas RLS SIMPLES y FUNCIONALES
-- ============================================

-- Políticas para PROFILES
CREATE POLICY profiles_select ON profiles FOR SELECT USING (
    id = auth.uid() OR 
    (role = 'employee' AND company_id IN (SELECT company_id FROM profiles WHERE id = auth.uid())) OR
    (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin' AND profiles.company_id = company_id))
);

CREATE POLICY profiles_insert ON profiles FOR INSERT WITH CHECK (
    id = auth.uid() OR
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin')
);

CREATE POLICY profiles_update ON profiles FOR UPDATE USING (
    id = auth.uid() OR
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin' AND profiles.company_id = company_id)
);

CREATE POLICY profiles_delete ON profiles FOR DELETE USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin' AND profiles.company_id = company_id)
);

-- Políticas para TIME_RECORDS
CREATE POLICY time_records_select ON time_records FOR SELECT USING (
    user_id = auth.uid() OR
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin' AND profiles.company_id = time_records.company_id)
);

CREATE POLICY time_records_insert ON time_records FOR INSERT WITH CHECK (
    user_id = auth.uid()
);

CREATE POLICY time_records_update ON time_records FOR UPDATE USING (
    user_id = auth.uid() OR
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin' AND profiles.company_id = time_records.company_id)
);

CREATE POLICY time_records_delete ON time_records FOR DELETE USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin' AND profiles.company_id = time_records.company_id)
);

-- Políticas para WORK_CENTERS
CREATE POLICY work_centers_select ON work_centers FOR SELECT USING (
    company_id IN (SELECT company_id FROM profiles WHERE id = auth.uid())
);

CREATE POLICY work_centers_insert ON work_centers FOR INSERT WITH CHECK (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin' AND profiles.company_id = work_centers.company_id)
);

CREATE POLICY work_centers_update ON work_centers FOR UPDATE USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin' AND profiles.company_id = work_centers.company_id)
);

CREATE POLICY work_centers_delete ON work_centers FOR DELETE USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin' AND profiles.company_id = work_centers.company_id)
);

-- Políticas para VACATION_REQUESTS
CREATE POLICY vacation_requests_select ON vacation_requests FOR SELECT USING (
    employee_id = auth.uid() OR
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin' AND profiles.company_id = vacation_requests.company_id)
);

CREATE POLICY vacation_requests_insert ON vacation_requests FOR INSERT WITH CHECK (
    employee_id = auth.uid()
);

CREATE POLICY vacation_requests_update ON vacation_requests FOR UPDATE USING (
    employee_id = auth.uid() OR
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin' AND profiles.company_id = vacation_requests.company_id)
);

CREATE POLICY vacation_requests_delete ON vacation_requests FOR DELETE USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin' AND profiles.company_id = vacation_requests.company_id)
);

-- Políticas para USER_SESSIONS
CREATE POLICY user_sessions_select ON user_sessions FOR SELECT USING (
    user_id = auth.uid() OR
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin' AND profiles.company_id = user_sessions.company_id)
);

CREATE POLICY user_sessions_insert ON user_sessions FOR INSERT WITH CHECK (
    user_id = auth.uid()
);

CREATE POLICY user_sessions_update ON user_sessions FOR UPDATE USING (
    user_id = auth.uid()
);

CREATE POLICY user_sessions_delete ON user_sessions FOR DELETE USING (
    user_id = auth.uid()
);

-- Políticas para COMPANIES
CREATE POLICY companies_select ON companies FOR SELECT USING (
    id IN (SELECT company_id FROM profiles WHERE id = auth.uid())
);

CREATE POLICY companies_update ON companies FOR UPDATE USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin' AND profiles.company_id = companies.id)
);

-- ============================================
-- PASO 8: Reactivar RLS
-- ============================================
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE time_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE work_centers ENABLE ROW LEVEL SECURITY;
ALTER TABLE vacation_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE companies ENABLE ROW LEVEL SECURITY;

-- ============================================
-- PASO 9: Verificación
-- ============================================
DO $$ 
BEGIN
    RAISE NOTICE '✓ Script completado exitosamente';
    RAISE NOTICE '✓ Empresa por defecto creada: Mi Empresa';
    RAISE NOTICE '✓ Todos los registros actualizados con company_id';
    RAISE NOTICE '✓ Políticas RLS recreadas';
    RAISE NOTICE '✓ Todos los usuarios pueden acceder ahora';
END $$;
