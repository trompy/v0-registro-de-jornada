-- SCRIPT DE REPARACIÓN DEFINITIVA
-- Este script usa los nombres de columnas EXACTOS del esquema actual
-- Ejecutar este script UNA SOLA VEZ

-- Paso 1: Eliminar TODAS las políticas RLS existentes para evitar conflictos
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

-- Paso 2: Deshabilitar RLS temporalmente
ALTER TABLE IF EXISTS profiles DISABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS time_records DISABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS work_centers DISABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS vacation_requests DISABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS user_sessions DISABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS companies DISABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS invitation_codes DISABLE ROW LEVEL SECURITY;

-- Paso 3: Crear empresa por defecto si no existe
INSERT INTO companies (id, company_name, is_active, created_at, updated_at)
VALUES (
    '00000000-0000-0000-0000-000000000001',
    'Mi Empresa',
    true,
    now(),
    now()
)
ON CONFLICT (id) DO NOTHING;

-- Paso 4: Actualizar TODOS los registros con company_id NULL
-- Usar los nombres de columnas EXACTOS del esquema

-- Actualizar profiles
UPDATE profiles 
SET company_id = '00000000-0000-0000-0000-000000000001'
WHERE company_id IS NULL;

-- Actualizar time_records (usa user_id, NO employee_id)
UPDATE time_records 
SET company_id = (
    SELECT company_id 
    FROM profiles 
    WHERE profiles.id = time_records.user_id
    LIMIT 1
)
WHERE company_id IS NULL 
AND user_id IS NOT NULL;

-- Actualizar vacation_requests (usa user_id, NO employee_id)
UPDATE vacation_requests 
SET company_id = (
    SELECT company_id 
    FROM profiles 
    WHERE profiles.id = vacation_requests.user_id
    LIMIT 1
)
WHERE company_id IS NULL 
AND user_id IS NOT NULL;

-- Actualizar user_sessions (usa user_id, NO employee_id)
UPDATE user_sessions 
SET company_id = (
    SELECT company_id 
    FROM profiles 
    WHERE profiles.id = user_sessions.user_id
    LIMIT 1
)
WHERE company_id IS NULL 
AND user_id IS NOT NULL;

-- Actualizar work_centers (NO tiene user_id, usar created_by)
UPDATE work_centers 
SET company_id = (
    SELECT company_id 
    FROM profiles 
    WHERE profiles.id = work_centers.created_by
    LIMIT 1
)
WHERE company_id IS NULL 
AND created_by IS NOT NULL;

-- Si aún hay work_centers sin company_id, asignar la empresa por defecto
UPDATE work_centers 
SET company_id = '00000000-0000-0000-0000-000000000001'
WHERE company_id IS NULL;

-- Paso 5: Activar todos los perfiles
UPDATE profiles SET is_active = true WHERE is_active IS NULL OR is_active = false;

-- Paso 6: Habilitar RLS
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE time_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE work_centers ENABLE ROW LEVEL SECURITY;
ALTER TABLE vacation_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE invitation_codes ENABLE ROW LEVEL SECURITY;

-- Paso 7: Crear políticas RLS SIMPLES y FUNCIONALES

-- PROFILES: Los usuarios ven su propio perfil, los admins ven todos de su empresa
CREATE POLICY "profiles_select_own" ON profiles
    FOR SELECT USING (
        auth.uid() = id 
        OR 
        (role = 'admin' AND company_id = (SELECT company_id FROM profiles WHERE id = auth.uid()))
    );

CREATE POLICY "profiles_update_own" ON profiles
    FOR UPDATE USING (auth.uid() = id);

CREATE POLICY "profiles_admin_all" ON profiles
    FOR ALL USING (
        EXISTS (
            SELECT 1 FROM profiles 
            WHERE id = auth.uid() 
            AND role = 'admin' 
            AND company_id = profiles.company_id
        )
    );

-- TIME_RECORDS: Los usuarios ven sus propios registros, los admins ven todos de su empresa
CREATE POLICY "time_records_select" ON time_records
    FOR SELECT USING (
        user_id = auth.uid()
        OR
        EXISTS (
            SELECT 1 FROM profiles 
            WHERE id = auth.uid() 
            AND role = 'admin'
            AND company_id = time_records.company_id
        )
    );

CREATE POLICY "time_records_insert" ON time_records
    FOR INSERT WITH CHECK (user_id = auth.uid());

CREATE POLICY "time_records_update" ON time_records
    FOR UPDATE USING (
        user_id = auth.uid()
        OR
        EXISTS (
            SELECT 1 FROM profiles 
            WHERE id = auth.uid() 
            AND role = 'admin'
            AND company_id = time_records.company_id
        )
    );

-- WORK_CENTERS: Solo admins pueden gestionar
CREATE POLICY "work_centers_select" ON work_centers
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM profiles 
            WHERE id = auth.uid() 
            AND company_id = work_centers.company_id
        )
    );

CREATE POLICY "work_centers_admin" ON work_centers
    FOR ALL USING (
        EXISTS (
            SELECT 1 FROM profiles 
            WHERE id = auth.uid() 
            AND role = 'admin'
            AND company_id = work_centers.company_id
        )
    );

-- VACATION_REQUESTS: Los usuarios ven sus propias solicitudes, los admins ven todas de su empresa
CREATE POLICY "vacation_requests_select" ON vacation_requests
    FOR SELECT USING (
        user_id = auth.uid()
        OR
        EXISTS (
            SELECT 1 FROM profiles 
            WHERE id = auth.uid() 
            AND role = 'admin'
            AND company_id = vacation_requests.company_id
        )
    );

CREATE POLICY "vacation_requests_insert" ON vacation_requests
    FOR INSERT WITH CHECK (user_id = auth.uid());

CREATE POLICY "vacation_requests_update" ON vacation_requests
    FOR UPDATE USING (
        user_id = auth.uid()
        OR
        EXISTS (
            SELECT 1 FROM profiles 
            WHERE id = auth.uid() 
            AND role = 'admin'
            AND company_id = vacation_requests.company_id
        )
    );

-- USER_SESSIONS: Los usuarios ven sus propias sesiones
CREATE POLICY "user_sessions_own" ON user_sessions
    FOR ALL USING (user_id = auth.uid());

-- COMPANIES: Los usuarios ven su propia empresa
CREATE POLICY "companies_select" ON companies
    FOR SELECT USING (
        id = (SELECT company_id FROM profiles WHERE id = auth.uid())
    );

CREATE POLICY "companies_admin_update" ON companies
    FOR UPDATE USING (
        EXISTS (
            SELECT 1 FROM profiles 
            WHERE id = auth.uid() 
            AND role = 'admin'
            AND company_id = companies.id
        )
    );

-- INVITATION_CODES: Solo admins pueden gestionar
CREATE POLICY "invitation_codes_admin" ON invitation_codes
    FOR ALL USING (
        EXISTS (
            SELECT 1 FROM profiles 
            WHERE id = auth.uid() 
            AND role = 'admin'
            AND company_id = invitation_codes.company_id
        )
    );

-- Verificación final
DO $$
DECLARE
    null_count integer;
BEGIN
    SELECT COUNT(*) INTO null_count FROM profiles WHERE company_id IS NULL;
    IF null_count > 0 THEN
        RAISE NOTICE 'ADVERTENCIA: Aún hay % perfiles sin company_id', null_count;
    ELSE
        RAISE NOTICE 'ÉXITO: Todos los perfiles tienen company_id asignado';
    END IF;
END $$;
