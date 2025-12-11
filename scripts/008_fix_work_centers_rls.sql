-- Eliminar políticas antiguas que usan is_admin()
DROP POLICY IF EXISTS "work_centers_insert_admin" ON public.work_centers;
DROP POLICY IF EXISTS "work_centers_update_admin" ON public.work_centers;
DROP POLICY IF EXISTS "work_centers_delete_admin" ON public.work_centers;

-- Crear políticas simples sin is_admin()
-- Cualquier usuario autenticado puede insertar work centers
-- (La app controlará quién puede hacerlo según el rol)
CREATE POLICY "work_centers_insert_authenticated"
  ON public.work_centers FOR INSERT
  TO authenticated
  WITH CHECK (true);

-- Cualquier usuario autenticado puede actualizar work centers
CREATE POLICY "work_centers_update_authenticated"
  ON public.work_centers FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (true);

-- Cualquier usuario autenticado puede eliminar work centers
CREATE POLICY "work_centers_delete_authenticated"
  ON public.work_centers FOR DELETE
  TO authenticated
  USING (true);
