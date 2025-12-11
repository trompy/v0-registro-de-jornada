-- Fix generate_invitation_code function to accept parameters and create the record
-- This version removes any reference to updated_at column which doesn't exist

-- Drop all versions of the function
DROP FUNCTION IF EXISTS generate_invitation_code();
DROP FUNCTION IF EXISTS generate_invitation_code(UUID, TEXT, INTEGER, INTEGER);

-- Create the corrected function
CREATE OR REPLACE FUNCTION generate_invitation_code(
  p_company_id UUID,
  p_role TEXT DEFAULT 'employee',
  p_max_uses INTEGER DEFAULT 1,
  p_expires_in_hours INTEGER DEFAULT 168
)
RETURNS TEXT AS $$
DECLARE
  v_code TEXT;
  v_exists BOOLEAN;
  v_user_id UUID;
BEGIN
  -- Get current user ID
  v_user_id := auth.uid();
  
  -- Verify user is admin of the company
  IF NOT EXISTS (
    SELECT 1 FROM profiles 
    WHERE id = v_user_id 
    AND company_id = p_company_id 
    AND role = 'admin'
  ) THEN
    RAISE EXCEPTION 'Usuario no autorizado para generar códigos';
  END IF;
  
  -- Generate unique code
  LOOP
    -- Generate 8-character alphanumeric code
    v_code := upper(substring(md5(random()::text) from 1 for 8));
    
    -- Check if code already exists
    SELECT EXISTS(
      SELECT 1 FROM invitation_codes WHERE code = v_code
    ) INTO v_exists;
    
    EXIT WHEN NOT v_exists;
  END LOOP;
  
  -- Insert only columns that exist in the table (no updated_at)
  INSERT INTO invitation_codes (
    company_id,
    code,
    created_by,
    role,
    max_uses,
    expires_at,
    is_active,
    uses_count
  ) VALUES (
    p_company_id,
    v_code,
    v_user_id,
    p_role,
    p_max_uses,
    NOW() + (p_expires_in_hours || ' hours')::INTERVAL,
    true,
    0
  );
  
  RETURN v_code;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION generate_invitation_code IS 'Generates a unique invitation code and creates the record in invitation_codes table';
