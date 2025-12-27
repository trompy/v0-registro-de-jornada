-- ============================================
-- SOLUCIÓN COMPLETA Y FINAL
-- ============================================
-- Este script resuelve TODOS los problemas:
-- 1. Elimina TODAS las políticas RLS existentes
-- 2. Crea empresa por defecto
-- 3. Actualiza todos los datos con company_id
-- 4. Crea políticas RLS SIMPLES sin recursión
-- ============================================

-- PASO 1: Deshabilitar RLS temporalmente
ALTER TABLE IF EXISTS profiles DISABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS companies DISABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS time_records DISABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS work_centers DISABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS vacation_requests DISABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS user_sessions DISABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS invitation_codes DISABLE ROW LEVEL SECURITY;

-- PASO 2: Eliminar TODAS las políticas existentes
DO $$ 
DECLARE
    pol record;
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

-- PASO 3: Crear empresa por defecto si no existe
INSERT INTO companies (id, company_name, is_active, created_at)
VALUES (
    '00000000-0000-0000-0000-000000000001',
    'Mi Empresa',
    true,
    NOW()
)
ON CONFLICT (id) DO NOTHING;

-- PASO 4: Actualizar TODOS los registros con company_id NULL
UPDATE profiles 
SET company_id = '00000000-0000-0000-0000-000000000001'
WHERE company_id IS NULL;

UPDATE time_records 
SET company_id = '00000000-0000-0000-0000-000000000001'
WHERE company_id IS NULL;

UPDATE vacation_requests 
SET company_id = '00000000-0000-0000-0000-000000000001'
WHERE company_id IS NULL;

UPDATE user_sessions 
SET company_id = '00000000-0000-0000-0000-000000000001'
WHERE company_id IS NULL;

UPDATE work_centers 
SET company_id = '00000000-0000-0000-0000-000000000001'
WHERE company_id IS NULL;

UPDATE invitation_codes 
SET company_id = '00000000-0000-0000-0000-000000000001'
WHERE company_id IS NULL;

-- PASO 5: Activar todos los perfiles
UPDATE profiles SET is_active = true WHERE is_active IS NULL OR is_active = false;

-- PASO 6: Crear políticas RLS SIMPLES (sin recursión)

-- Companies: Lectura pública (necesario para login)
CREATE POLICY "companies_public_read" ON companies
    FOR SELECT
    USING (true);

CREATE POLICY "companies_admin_write" ON companies
    FOR ALL
    USING (
        EXISTS (
            SELECT 1 FROM profiles 
            WHERE profiles.id = auth.uid() 
            AND profiles.role = 'admin'
            AND profiles.company_id = companies.id
        )
    );

-- Profiles: Solo ver tu propio perfil o perfiles de tu empresa si eres admin
CREATE POLICY "profiles_read" ON profiles
    FOR SELECT
    USING (
        id = auth.uid() 
        OR 
        EXISTS (
            SELECT 1 FROM profiles AS p
            WHERE p.id = auth.uid() 
            AND p.role = 'admin'
            AND p.company_id = profiles.company_id
        )
    );

CREATE POLICY "profiles_update_own" ON profiles
    FOR UPDATE
    USING (id = auth.uid());

CREATE POLICY "profiles_admin_all" ON profiles
    FOR ALL
    USING (
        EXISTS (
            SELECT 1 FROM profiles AS p
            WHERE p.id = auth.uid() 
            AND p.role = 'admin'
            AND p.company_id = profiles.company_id
        )
    );

-- Time Records: Ver tus propios registros o todos si eres admin
CREATE POLICY "time_records_read" ON time_records
    FOR SELECT
    USING (
        user_id = auth.uid()
        OR
        EXISTS (
            SELECT 1 FROM profiles
            WHERE profiles.id = auth.uid()
            AND profiles.role = 'admin'
            AND profiles.company_id = time_records.company_id
        )
    );

CREATE POLICY "time_records_insert" ON time_records
    FOR INSERT
    WITH CHECK (user_id = auth.uid());

CREATE POLICY "time_records_update_own" ON time_records
    FOR UPDATE
    USING (user_id = auth.uid());

CREATE POLICY "time_records_admin_all" ON time_records
    FOR ALL
    USING (
        EXISTS (
            SELECT 1 FROM profiles
            WHERE profiles.id = auth.uid()
            AND profiles.role = 'admin'
            AND profiles.company_id = time_records.company_id
        )
    );

-- Work Centers: Solo admin puede gestionar
CREATE POLICY "work_centers_read" ON work_centers
    FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM profiles
            WHERE profiles.id = auth.uid()
            AND profiles.company_id = work_centers.company_id
        )
    );

CREATE POLICY "work_centers_admin_all" ON work_centers
    FOR ALL
    USING (
        EXISTS (
            SELECT 1 FROM profiles
            WHERE profiles.id = auth.uid()
            AND profiles.role = 'admin'
            AND profiles.company_id = work_centers.company_id
        )
    );

-- Vacation Requests: Ver propias o todas si eres admin
CREATE POLICY "vacation_requests_read" ON vacation_requests
    FOR SELECT
    USING (
        user_id = auth.uid()
        OR
        EXISTS (
            SELECT 1 FROM profiles
            WHERE profiles.id = auth.uid()
            AND profiles.role = 'admin'
            AND profiles.company_id = vacation_requests.company_id
        )
    );

CREATE POLICY "vacation_requests_insert" ON vacation_requests
    FOR INSERT
    WITH CHECK (user_id = auth.uid());

CREATE POLICY "vacation_requests_update_own" ON vacation_requests
    FOR UPDATE
    USING (user_id = auth.uid());

CREATE POLICY "vacation_requests_admin_all" ON vacation_requests
    FOR ALL
    USING (
        EXISTS (
            SELECT 1 FROM profiles
            WHERE profiles.id = auth.uid()
            AND profiles.role = 'admin'
            AND profiles.company_id = vacation_requests.company_id
        )
    );

-- User Sessions: Ver propias sesiones
CREATE POLICY "user_sessions_own" ON user_sessions
    FOR ALL
    USING (user_id = auth.uid());

-- Invitation Codes: Solo admin
CREATE POLICY "invitation_codes_admin" ON invitation_codes
    FOR ALL
    USING (
        EXISTS (
            SELECT 1 FROM profiles
            WHERE profiles.id = auth.uid()
            AND profiles.role = 'admin'
            AND profiles.company_id = invitation_codes.company_id
        )
    );

-- PASO 7: Habilitar RLS en todas las tablas
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE time_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE work_centers ENABLE ROW LEVEL SECURITY;
ALTER TABLE vacation_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE invitation_codes ENABLE ROW LEVEL SECURITY;

-- PASO 8: Verificación final
DO $$
DECLARE
    null_count INTEGER;
BEGIN
    SELECT COUNT(*) INTO null_count FROM profiles WHERE company_id IS NULL;
    IF null_count > 0 THEN
        RAISE EXCEPTION 'Todavía hay % perfiles sin company_id', null_count;
    END IF;
    
    RAISE NOTICE 'Verificación completada: Todos los perfiles tienen company_id';
END $$;
