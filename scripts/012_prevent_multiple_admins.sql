-- Prevent multiple administrators at database level
-- This ensures only one admin can exist, even if client-side validation is bypassed

-- Update the handle_new_user trigger to prevent multiple admins
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
DECLARE
  user_role TEXT;
  admin_count INTEGER;
BEGIN
  -- Get the role from metadata, default to 'employee'
  user_role := COALESCE(NEW.raw_user_meta_data->>'role', 'employee');
  
  -- If trying to create an admin, check if one already exists
  IF user_role = 'admin' THEN
    SELECT COUNT(*) INTO admin_count
    FROM public.profiles
    WHERE role = 'admin';
    
    -- If an admin already exists, raise an exception
    IF admin_count > 0 THEN
      RAISE EXCEPTION 'Ya existe un administrador registrado. Solo se permite un administrador en el sistema.';
    END IF;
  END IF;
  
  -- Create the profile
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

-- The trigger already exists, no need to recreate it
-- It will automatically use the updated function
