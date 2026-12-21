-- 2026-12-21 · Festivos de convenio + permiso de escritura para el admin de la empresa
--
-- 1) Nueva columna companies.convenio (etiqueta del convenio colectivo aplicable).
--    holidays.type es TEXT sin CHECK, así que el tipo 'convenio' no necesita tocar esa tabla.
--
-- 2) BUG real que arrastrábamos: la única política de UPDATE de companies exigía
--    owner_id = auth.uid(). En esta empresa owner_id es NULL, así que el UPDATE no
--    fallaba con error: PostgREST devolvía 0 filas y el cliente lo interpretaba como
--    "guardado". Por eso "Sincronizar" no retenía la comunidad autónoma (holidays_region
--    sigue en NULL) y "Configuración de empresa" no guardaba nada.

-- ---------------------------------------------------------------------------
-- 1) Convenio colectivo de la empresa
-- ---------------------------------------------------------------------------
ALTER TABLE public.companies ADD COLUMN IF NOT EXISTS convenio text;

COMMENT ON COLUMN public.companies.convenio IS
  'Convenio colectivo aplicable a la empresa (ej. Metal, Construcción). Etiqueta informativa del panel de festivos.';

-- ---------------------------------------------------------------------------
-- 2) El admin de la empresa puede actualizar SU empresa
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "companies_update_company_admin" ON public.companies;

CREATE POLICY "companies_update_company_admin"
  ON public.companies
  FOR UPDATE
  USING (
    id IN (
      SELECT company_id FROM public.profiles
      WHERE id = auth.uid() AND role = 'admin'
    )
  )
  WITH CHECK (
    id IN (
      SELECT company_id FROM public.profiles
      WHERE id = auth.uid() AND role = 'admin'
    )
  );

COMMENT ON POLICY "companies_update_company_admin" ON public.companies IS
  'Permite al administrador de la empresa editar su propia empresa (antes solo el owner, y owner_id es NULL en varias empresas).';

-- ---------------------------------------------------------------------------
-- 3) Restringir qué columnas puede tocar el cliente
--    Sin esto, abrir el UPDATE a los admins dejaría subscription_plan / max_employees /
--    is_active / owner_id editables desde la app. service_role (Supabase) no se ve
--    afectado: mantiene sus propios privilegios de tabla.
-- ---------------------------------------------------------------------------
REVOKE UPDATE ON public.companies FROM authenticated;
REVOKE UPDATE ON public.companies FROM anon;

GRANT UPDATE (company_name, logo_url, cif, holidays_region, convenio)
  ON public.companies TO authenticated;

-- ---------------------------------------------------------------------------
-- Resumen de tipos de festivo soportados por la app:
--   'national'  → BOE / date.nager.at (se regenera al sincronizar)
--   'regional'  → BOE / date.nager.at por comunidad (se regenera al sincronizar)
--   'local'     → manual, tope de 2 por año (se conserva al sincronizar)
--   'convenio'  → manual, SIN tope (se conserva al sincronizar)
-- ---------------------------------------------------------------------------
