-- Agregar columna is_active a work_centers
-- Permite activar/desactivar centros de trabajo sin eliminarlos

ALTER TABLE public.work_centers 
ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;

-- Comentario para documentación
COMMENT ON COLUMN public.work_centers.is_active IS 'Indica si el centro de trabajo está activo y disponible para fichaje';
