-- Create a function that can be called to create a profile
-- This function will handle the profile creation with proper error handling

CREATE OR REPLACE FUNCTION public.create_employee_profile(
  user_id UUID,
  user_email TEXT,
  user_full_name TEXT,
  user_role TEXT,
  user_company_id UUID
)
RETURNS JSON AS $$
DECLARE
  result JSON;
BEGIN
  -- Check if profile already exists
  IF EXISTS (SELECT 1 FROM public.profiles WHERE id = user_id) THEN
    -- Update existing profile
    UPDATE public.profiles
    SET 
      email = user_email,
      full_name = user_full_name,
      role = user_role,
      company_id = user_company_id,
      is_active = true,
      updated_at = NOW()
    WHERE id = user_id;
    
    result := json_build_object('success', true, 'message', 'Profile updated');
  ELSE
    -- Insert new profile
    INSERT INTO public.profiles (id, email, full_name, role, company_id, is_active, created_at)
    VALUES (user_id, user_email, user_full_name, user_role, user_company_id, true, NOW());
    
    result := json_build_object('success', true, 'message', 'Profile created');
  END IF;
  
  RETURN result;
EXCEPTION
  WHEN foreign_key_violation THEN
    RETURN json_build_object('success', false, 'error', 'User does not exist in auth.users');
  WHEN OTHERS THEN
    RETURN json_build_object('success', false, 'error', SQLERRM);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Grant execute permission
GRANT EXECUTE ON FUNCTION public.create_employee_profile TO authenticated, service_role;
