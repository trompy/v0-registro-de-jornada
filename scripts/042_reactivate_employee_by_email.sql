-- Function to reactivate or create employee profile by email
-- This handles the case where a user exists in auth.users but profile was deleted

CREATE OR REPLACE FUNCTION public.reactivate_employee_by_email(
  user_email TEXT,
  user_full_name TEXT,
  user_role TEXT,
  user_company_id UUID
)
RETURNS JSON AS $$
DECLARE
  auth_user_id UUID;
  result JSON;
BEGIN
  -- Find the user ID from auth.users by email
  SELECT id INTO auth_user_id
  FROM auth.users
  WHERE email = user_email
  LIMIT 1;
  
  -- If user doesn't exist in auth, return error
  IF auth_user_id IS NULL THEN
    RETURN json_build_object(
      'success', false, 
      'error', 'Usuario no encontrado en auth.users. Debe ser creado primero.'
    );
  END IF;
  
  -- Check if profile already exists
  IF EXISTS (SELECT 1 FROM public.profiles WHERE id = auth_user_id) THEN
    -- Update existing profile (reactivate)
    UPDATE public.profiles
    SET 
      email = user_email,
      full_name = user_full_name,
      role = user_role,
      company_id = user_company_id,
      is_active = true,
      updated_at = NOW()
    WHERE id = auth_user_id;
    
    result := json_build_object(
      'success', true, 
      'message', 'Empleado reactivado correctamente',
      'user_id', auth_user_id
    );
  ELSE
    -- Create new profile for existing auth user
    INSERT INTO public.profiles (id, email, full_name, role, company_id, is_active, created_at)
    VALUES (auth_user_id, user_email, user_full_name, user_role, user_company_id, true, NOW());
    
    result := json_build_object(
      'success', true, 
      'message', 'Perfil creado para usuario existente',
      'user_id', auth_user_id
    );
  END IF;
  
  RETURN result;
EXCEPTION
  WHEN OTHERS THEN
    RETURN json_build_object('success', false, 'error', SQLERRM);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Grant execute permission
GRANT EXECUTE ON FUNCTION public.reactivate_employee_by_email TO authenticated, service_role;
