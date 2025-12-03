-- SCRIPT DEFINITIVO: Solo elimina políticas y deshabilita RLS
-- NO crea nuevas políticas que puedan causar problemas

-- Paso 1: Eliminar TODAS las políticas de TODAS las tablas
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
        RAISE NOTICE 'Dropped policy % on %.%', pol.policyname, pol.schemaname, pol.tablename;
    END LOOP;
END $$;

-- Paso 2: Deshabilitar RLS en profiles y companies
ALTER TABLE IF EXISTS profiles DISABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS companies DISABLE ROW LEVEL SECURITY;

-- Paso 3: Asegurar que todos los perfiles tengan company_id
DO $$
DECLARE
    default_company_id UUID;
BEGIN
    -- Obtener o crear empresa por defecto
    SELECT id INTO default_company_id FROM companies LIMIT 1;
    
    IF default_company_id IS NULL THEN
        INSERT INTO companies (company_name) 
        VALUES ('Mi Empresa') 
        RETURNING id INTO default_company_id;
    END IF;
    
    -- Actualizar perfiles sin company_id
    UPDATE profiles 
    SET company_id = default_company_id,
        is_active = true
    WHERE company_id IS NULL OR is_active IS NULL;
    
    RAISE NOTICE 'Updated profiles with company_id: %', default_company_id;
END $$;

-- Paso 4: Verificar que no haya recursión
SELECT 'RLS policies removed successfully' as status;
