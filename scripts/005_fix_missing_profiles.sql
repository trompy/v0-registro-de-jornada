-- Script para crear perfiles faltantes y verificar el trigger
-- Este script crea perfiles para usuarios que no tienen uno

-- Primero, verificar si el trigger existe
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
DROP FUNCTION IF EXISTS public.handle_new_user();

-- Crear la función del trigger correctamente
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
SECURITY DEFINER
SET search_path = public
LANGUAGE plpgsql
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, email, role)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', 'Usuario'),
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'role', 'employee')
  );
  RETURN NEW;
END;
$$;

-- Crear el trigger
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- Crear perfiles para usuarios existentes que no tienen perfil
INSERT INTO public.profiles (id, full_name, email, role)
SELECT 
  au.id,
  COALESCE(au.raw_user_meta_data->>'full_name', 'Usuario'),
  au.email,
  COALESCE(au.raw_user_meta_data->>'role', 'employee')
FROM auth.users au
LEFT JOIN public.profiles p ON au.id = p.id
WHERE p.id IS NULL;
