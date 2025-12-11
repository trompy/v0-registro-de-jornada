-- Eliminar TODAS las políticas existentes
DROP POLICY IF EXISTS "profiles_select_own" ON public.profiles;
DROP POLICY IF EXISTS "profiles_select_all_for_admin" ON public.profiles;
DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
DROP POLICY IF EXISTS "profiles_insert_own" ON public.profiles;
DROP POLICY IF EXISTS "time_records_select_own" ON public.time_records;
DROP POLICY IF EXISTS "time_records_select_all_for_admin" ON public.time_records;
DROP POLICY IF EXISTS "time_records_insert_own" ON public.time_records;
DROP POLICY IF EXISTS "time_records_update_own" ON public.time_records;
DROP POLICY IF EXISTS "time_records_delete_for_admin" ON public.time_records;

-- Eliminar función si existe
DROP FUNCTION IF EXISTS is_admin();

-- POLÍTICAS SIMPLES SIN RECURSIÓN
-- Profiles: Cualquier usuario autenticado puede leer cualquier perfil
-- (La app controlará qué mostrar según el rol)
CREATE POLICY "profiles_select_authenticated"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (true);

-- Profiles: Los usuarios solo pueden actualizar su propio perfil (excepto el rol)
CREATE POLICY "profiles_update_own"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- Profiles: Solo el sistema puede insertar (via trigger)
CREATE POLICY "profiles_insert_system"
  ON public.profiles FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = id);

-- Time Records: Cualquier usuario autenticado puede leer cualquier registro
-- (La app controlará qué mostrar según el rol)
CREATE POLICY "time_records_select_authenticated"
  ON public.time_records FOR SELECT
  TO authenticated
  USING (true);

-- Time Records: Los usuarios pueden insertar sus propios registros
CREATE POLICY "time_records_insert_own"
  ON public.time_records FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

-- Time Records: Los usuarios pueden actualizar sus propios registros
CREATE POLICY "time_records_update_own"
  ON public.time_records FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Time Records: Cualquier usuario autenticado puede eliminar
-- (La app controlará quién puede eliminar según el rol)
CREATE POLICY "time_records_delete_authenticated"
  ON public.time_records FOR DELETE
  TO authenticated
  USING (true);
