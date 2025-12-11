-- Script simplificado para prevenir múltiples administradores
-- Solo actualiza la función del trigger, sin tocar políticas RLS

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
DECLARE
  user_role TEXT;
  admin_count INTEGER;
BEGIN
  -- Obtener el rol del usuario (por defecto 'employee')
  user_role := COALESCE(NEW.raw_user_meta_data->>'role', 'employee');
  
  -- Si intenta registrarse como admin, verificar que no exista otro
  IF user_role = 'admin' THEN
    SELECT COUNT(*) INTO admin_count
    FROM public.profiles
    WHERE role = 'admin';
    
    -- Si ya existe un admin, lanzar error
    IF admin_count > 0 THEN
      RAISE EXCEPTION 'Ya existe un administrador registrado. Solo se permite un administrador en el sistema.';
    END IF;
  END IF;
  
  -- Crear el perfil del usuario
  INSERT INTO public.profiles (id, email, full_name, role)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', 'Usuario'),
    user_role
  );
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
