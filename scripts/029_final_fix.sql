-- SCRIPT DE REPARACIÓN FINAL - Restaura acceso a todas las cuentas
-- Ejecutar este script UNA SOLA VEZ en Supabase SQL Editor

-- ============================================
-- PASO 1: Eliminar TODAS las políticas RLS existentes
-- ============================================

DO $$ 
DECLARE
    r RECORD;
BEGIN
    FOR r IN (SELECT schemaname, tablename, policyname 
              FROM pg_policies 
              WHERE schemaname = 'public') 
    LOOP
        EXECUTE format('DROP POLICY IF EXISTS %I ON %I.%I', 
                      r.policyname, r.schemaname, r.tablename);
    END LOOP;
END $$;

-- ============================================
-- PASO 2: Verificar y crear tabla companies si no existe
-- ============================================

DO $$
BEGIN
    -- Si la tabla companies no existe, crearla
    IF NOT EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'companies') THEN
        CREATE TABLE companies (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            company_name TEXT NOT NULL,
            logo_url TEXT,
            created_at TIMESTAMPTZ DEFAULT now(),
            updated_at TIMESTAMPTZ DEFAULT now()
        );
    END IF;
    
    -- Si la columna company_name no existe pero name sí, renombrarla
    IF EXISTS (SELECT FROM information_schema.columns 
               WHERE table_schema = 'public' 
               AND table_name = 'companies' 
               AND column_name = 'name')
       AND NOT EXISTS (SELECT FROM information_schema.columns 
                      WHERE table_schema = 'public' 
                      AND table_name = 'companies' 
                      AND column_name = 'company_name') THEN
        ALTER TABLE companies RENAME COLUMN name TO company_name;
    END IF;
END $$;

-- ============================================
-- PASO 3: Crear empresa por defecto
-- ============================================

INSERT INTO companies (id, company_name)
VALUES ('00000000-0000-0000-0000-000000000001', 'Mi Empresa')
ON CONFLICT (id) DO NOTHING;

-- ============================================
-- PASO 4: Agregar company_id a profiles si no existe
-- ============================================

DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM information_schema.columns 
                   WHERE table_schema = 'public' 
                   AND table_name = 'profiles' 
                   AND column_name = 'company_id') THEN
        ALTER TABLE profiles ADD COLUMN company_id UUID REFERENCES companies(id);
    END IF;
END $$;

-- ============================================
-- PASO 5: Actualizar TODOS los profiles con company_id NULL
-- ============================================

UPDATE profiles 
SET company_id = '00000000-0000-0000-0000-000000000001'
WHERE company_id IS NULL;

-- ============================================
-- PASO 6: Actualizar otras tablas con company_id NULL
-- ============================================

-- Time records
DO $$
BEGIN
    IF EXISTS (SELECT FROM information_schema.columns 
               WHERE table_schema = 'public' 
               AND table_name = 'time_records' 
               AND column_name = 'company_id') THEN
        UPDATE time_records 
        SET company_id = '00000000-0000-0000-0000-000000000001'
        WHERE company_id IS NULL;
    END IF;
END $$;

-- Work centers
DO $$
BEGIN
    IF EXISTS (SELECT FROM information_schema.columns 
               WHERE table_schema = 'public' 
               AND table_name = 'work_centers' 
               AND column_name = 'company_id') THEN
        UPDATE work_centers 
        SET company_id = '00000000-0000-0000-0000-000000000001'
        WHERE company_id IS NULL;
    END IF;
END $$;

-- Vacation requests
DO $$
BEGIN
    IF EXISTS (SELECT FROM information_schema.columns 
               WHERE table_schema = 'public' 
               AND table_name = 'vacation_requests' 
               AND column_name = 'company_id') THEN
        UPDATE vacation_requests 
        SET company_id = '00000000-0000-0000-0000-000000000001'
        WHERE company_id IS NULL;
    END IF;
END $$;

-- User sessions
DO $$
BEGIN
    IF EXISTS (SELECT FROM information_schema.columns 
               WHERE table_schema = 'public' 
               AND table_name = 'user_sessions' 
               AND column_name = 'company_id') THEN
        UPDATE user_sessions 
        SET company_id = '00000000-0000-0000-0000-000000000001'
        WHERE company_id IS NULL;
    END IF;
END $$;

-- ============================================
-- PASO 7: Crear políticas RLS SIMPLES y FUNCIONALES
-- ============================================

-- PROFILES: Los usuarios pueden ver y editar su propio perfil
CREATE POLICY "profiles_select_own" ON profiles
    FOR SELECT USING (auth.uid() = id);

CREATE POLICY "profiles_update_own" ON profiles
    FOR UPDATE USING (auth.uid() = id);

-- PROFILES: Los admins pueden ver todos los perfiles de su empresa
CREATE POLICY "profiles_select_company_admin" ON profiles
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM profiles p
            WHERE p.id = auth.uid()
            AND p.role = 'admin'
            AND p.company_id = profiles.company_id
        )
    );

-- PROFILES: Los admins pueden actualizar perfiles de su empresa
CREATE POLICY "profiles_update_company_admin" ON profiles
    FOR UPDATE USING (
        EXISTS (
            SELECT 1 FROM profiles p
            WHERE p.id = auth.uid()
            AND p.role = 'admin'
            AND p.company_id = profiles.company_id
        )
    );

-- PROFILES: Los admins pueden insertar nuevos perfiles en su empresa
CREATE POLICY "profiles_insert_company_admin" ON profiles
    FOR INSERT WITH CHECK (
        EXISTS (
            SELECT 1 FROM profiles p
            WHERE p.id = auth.uid()
            AND p.role = 'admin'
            AND p.company_id = profiles.company_id
        )
    );

-- PROFILES: Permitir inserción durante signup
CREATE POLICY "profiles_insert_signup" ON profiles
    FOR INSERT WITH CHECK (auth.uid() = id);

-- TIME_RECORDS: Los usuarios pueden ver sus propios registros
CREATE POLICY "time_records_select_own" ON time_records
    FOR SELECT USING (auth.uid() = user_id);

-- TIME_RECORDS: Los admins pueden ver todos los registros de su empresa
CREATE POLICY "time_records_select_company_admin" ON time_records
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM profiles p
            WHERE p.id = auth.uid()
            AND p.role = 'admin'
            AND p.company_id = time_records.company_id
        )
    );

-- TIME_RECORDS: Los usuarios pueden insertar sus propios registros
CREATE POLICY "time_records_insert_own" ON time_records
    FOR INSERT WITH CHECK (auth.uid() = user_id);

-- TIME_RECORDS: Los usuarios pueden actualizar sus propios registros
CREATE POLICY "time_records_update_own" ON time_records
    FOR UPDATE USING (auth.uid() = user_id);

-- WORK_CENTERS: Todos pueden ver los centros de trabajo de su empresa
CREATE POLICY "work_centers_select_company" ON work_centers
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM profiles p
            WHERE p.id = auth.uid()
            AND p.company_id = work_centers.company_id
        )
    );

-- WORK_CENTERS: Los admins pueden gestionar centros de trabajo
CREATE POLICY "work_centers_all_company_admin" ON work_centers
    FOR ALL USING (
        EXISTS (
            SELECT 1 FROM profiles p
            WHERE p.id = auth.uid()
            AND p.role = 'admin'
            AND p.company_id = work_centers.company_id
        )
    );

-- VACATION_REQUESTS: Los usuarios pueden ver sus propias solicitudes
CREATE POLICY "vacation_requests_select_own" ON vacation_requests
    FOR SELECT USING (auth.uid() = employee_id);

-- VACATION_REQUESTS: Los admins pueden ver todas las solicitudes de su empresa
CREATE POLICY "vacation_requests_select_company_admin" ON vacation_requests
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM profiles p
            WHERE p.id = auth.uid()
            AND p.role = 'admin'
            AND p.company_id = vacation_requests.company_id
        )
    );

-- VACATION_REQUESTS: Los usuarios pueden crear sus propias solicitudes
CREATE POLICY "vacation_requests_insert_own" ON vacation_requests
    FOR INSERT WITH CHECK (auth.uid() = employee_id);

-- VACATION_REQUESTS: Los admins pueden actualizar solicitudes de su empresa
CREATE POLICY "vacation_requests_update_company_admin" ON vacation_requests
    FOR UPDATE USING (
        EXISTS (
            SELECT 1 FROM profiles p
            WHERE p.id = auth.uid()
            AND p.role = 'admin'
            AND p.company_id = vacation_requests.company_id
        )
    );

-- USER_SESSIONS: Los usuarios pueden gestionar sus propias sesiones
CREATE POLICY "user_sessions_all_own" ON user_sessions
    FOR ALL USING (auth.uid() = user_id);

-- COMPANIES: Todos pueden ver su propia empresa
CREATE POLICY "companies_select_own" ON companies
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM profiles p
            WHERE p.id = auth.uid()
            AND p.company_id = companies.id
        )
    );

-- COMPANIES: Los admins pueden actualizar su empresa
CREATE POLICY "companies_update_admin" ON companies
    FOR UPDATE USING (
        EXISTS (
            SELECT 1 FROM profiles p
            WHERE p.id = auth.uid()
            AND p.role = 'admin'
            AND p.company_id = companies.id
        )
    );

-- ============================================
-- PASO 8: Asegurar que RLS está habilitado
-- ============================================

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE time_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE work_centers ENABLE ROW LEVEL SECURITY;
ALTER TABLE vacation_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE companies ENABLE ROW LEVEL SECURITY;

-- ============================================
-- VERIFICACIÓN FINAL
-- ============================================

SELECT 'Script ejecutado exitosamente' as status;
SELECT COUNT(*) as profiles_sin_company FROM profiles WHERE company_id IS NULL;
SELECT COUNT(*) as total_profiles FROM profiles;
SELECT COUNT(*) as total_companies FROM companies;
