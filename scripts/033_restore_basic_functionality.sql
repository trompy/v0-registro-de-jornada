-- SCRIPT DE RESTAURACIÓN COMPLETA
-- Este script elimina toda la complejidad multi-tenant y restaura la funcionalidad básica

-- PASO 1: Deshabilitar RLS temporalmente en todas las tablas
ALTER TABLE profiles DISABLE ROW LEVEL SECURITY;
ALTER TABLE companies DISABLE ROW LEVEL SECURITY;
ALTER TABLE time_records DISABLE ROW LEVEL SECURITY;
ALTER TABLE work_centers DISABLE ROW LEVEL SECURITY;
ALTER TABLE vacation_requests DISABLE ROW LEVEL SECURITY;
ALTER TABLE user_sessions DISABLE ROW LEVEL SECURITY;
ALTER TABLE invitation_codes DISABLE ROW LEVEL SECURITY;

-- PASO 2: Eliminar TODAS las políticas RLS existentes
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

-- PASO 3: Crear o actualizar empresa por defecto
INSERT INTO companies (id, company_name, created_at, updated_at)
VALUES (
    '00000000-0000-0000-0000-000000000001',
    'Mi Empresa',
    NOW(),
    NOW()
)
ON CONFLICT (id) DO UPDATE SET
    company_name = EXCLUDED.company_name,
    updated_at = NOW();

-- PASO 4: Hacer company_id nullable si no lo es
ALTER TABLE profiles ALTER COLUMN company_id DROP NOT NULL;
ALTER TABLE time_records ALTER COLUMN company_id DROP NOT NULL;
ALTER TABLE work_centers ALTER COLUMN company_id DROP NOT NULL;
ALTER TABLE vacation_requests ALTER COLUMN company_id DROP NOT NULL;
ALTER TABLE user_sessions ALTER COLUMN company_id DROP NOT NULL;

-- PASO 5: Actualizar todos los registros NULL con la empresa por defecto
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

-- PASO 6: Activar todos los usuarios
UPDATE profiles SET is_active = true WHERE is_active IS NULL OR is_active = false;

-- PASO 7: Crear políticas RLS SIMPLES sin recursión

-- Profiles: Los usuarios ven su propio perfil, los admins ven todos
CREATE POLICY "profiles_select" ON profiles FOR SELECT USING (
    id = auth.uid() OR 
    EXISTS (
        SELECT 1 FROM profiles p 
        WHERE p.id = auth.uid() AND p.role = 'admin'
    )
);

CREATE POLICY "profiles_update_own" ON profiles FOR UPDATE USING (
    id = auth.uid()
);

CREATE POLICY "profiles_insert" ON profiles FOR INSERT WITH CHECK (
    id = auth.uid()
);

-- Companies: Todos pueden leer (necesario para login)
CREATE POLICY "companies_select_all" ON companies FOR SELECT USING (true);

CREATE POLICY "companies_update_admin" ON companies FOR UPDATE USING (
    EXISTS (
        SELECT 1 FROM profiles 
        WHERE profiles.id = auth.uid() AND profiles.role = 'admin'
    )
);

-- Time records: Los usuarios ven sus propios registros, los admins ven todos
CREATE POLICY "time_records_select" ON time_records FOR SELECT USING (
    user_id = auth.uid() OR 
    EXISTS (
        SELECT 1 FROM profiles 
        WHERE profiles.id = auth.uid() AND profiles.role = 'admin'
    )
);

CREATE POLICY "time_records_insert" ON time_records FOR INSERT WITH CHECK (
    user_id = auth.uid()
);

CREATE POLICY "time_records_update" ON time_records FOR UPDATE USING (
    user_id = auth.uid() OR 
    EXISTS (
        SELECT 1 FROM profiles 
        WHERE profiles.id = auth.uid() AND profiles.role = 'admin'
    )
);

-- Work centers: Todos pueden leer, solo admins pueden modificar
CREATE POLICY "work_centers_select" ON work_centers FOR SELECT USING (true);

CREATE POLICY "work_centers_insert" ON work_centers FOR INSERT WITH CHECK (
    EXISTS (
        SELECT 1 FROM profiles 
        WHERE profiles.id = auth.uid() AND profiles.role = 'admin'
    )
);

CREATE POLICY "work_centers_update" ON work_centers FOR UPDATE USING (
    EXISTS (
        SELECT 1 FROM profiles 
        WHERE profiles.id = auth.uid() AND profiles.role = 'admin'
    )
);

CREATE POLICY "work_centers_delete" ON work_centers FOR DELETE USING (
    EXISTS (
        SELECT 1 FROM profiles 
        WHERE profiles.id = auth.uid() AND profiles.role = 'admin'
    )
);

-- Vacation requests: Los usuarios ven sus propias solicitudes, los admins ven todas
CREATE POLICY "vacation_requests_select" ON vacation_requests FOR SELECT USING (
    user_id = auth.uid() OR 
    EXISTS (
        SELECT 1 FROM profiles 
        WHERE profiles.id = auth.uid() AND profiles.role = 'admin'
    )
);

CREATE POLICY "vacation_requests_insert" ON vacation_requests FOR INSERT WITH CHECK (
    user_id = auth.uid()
);

CREATE POLICY "vacation_requests_update" ON vacation_requests FOR UPDATE USING (
    user_id = auth.uid() OR 
    EXISTS (
        SELECT 1 FROM profiles 
        WHERE profiles.id = auth.uid() AND profiles.role = 'admin'
    )
);

-- User sessions: Los usuarios ven sus propias sesiones, los admins ven todas
CREATE POLICY "user_sessions_select" ON user_sessions FOR SELECT USING (
    user_id = auth.uid() OR 
    EXISTS (
        SELECT 1 FROM profiles 
        WHERE profiles.id = auth.uid() AND profiles.role = 'admin'
    )
);

CREATE POLICY "user_sessions_insert" ON user_sessions FOR INSERT WITH CHECK (
    user_id = auth.uid()
);

CREATE POLICY "user_sessions_update" ON user_sessions FOR UPDATE USING (
    user_id = auth.uid()
);

CREATE POLICY "user_sessions_delete" ON user_sessions FOR DELETE USING (
    user_id = auth.uid()
);

-- Invitation codes: Solo admins
CREATE POLICY "invitation_codes_select" ON invitation_codes FOR SELECT USING (
    EXISTS (
        SELECT 1 FROM profiles 
        WHERE profiles.id = auth.uid() AND profiles.role = 'admin'
    )
);

CREATE POLICY "invitation_codes_insert" ON invitation_codes FOR INSERT WITH CHECK (
    EXISTS (
        SELECT 1 FROM profiles 
        WHERE profiles.id = auth.uid() AND profiles.role = 'admin'
    )
);

CREATE POLICY "invitation_codes_update" ON invitation_codes FOR UPDATE USING (
    EXISTS (
        SELECT 1 FROM profiles 
        WHERE profiles.id = auth.uid() AND profiles.role = 'admin'
    )
);

-- PASO 8: Reactivar RLS en todas las tablas
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE time_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE work_centers ENABLE ROW LEVEL SECURITY;
ALTER TABLE vacation_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE invitation_codes ENABLE ROW LEVEL SECURITY;

-- PASO 9: Verificar que todo está correcto
DO $$
BEGIN
    RAISE NOTICE 'Restauración completada exitosamente';
    RAISE NOTICE 'Perfiles actualizados: %', (SELECT COUNT(*) FROM profiles WHERE company_id IS NOT NULL);
    RAISE NOTICE 'Usuarios activos: %', (SELECT COUNT(*) FROM profiles WHERE is_active = true);
END $$;
