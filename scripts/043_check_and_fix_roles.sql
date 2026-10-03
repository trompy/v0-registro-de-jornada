-- Script para verificar y corregir roles de usuarios

-- 1. Ver todos los usuarios y sus roles actuales
SELECT 
  id,
  email,
  full_name,
  role,
  company_id
FROM profiles
ORDER BY role, email;

-- 2. Si necesitas cambiar el rol de un usuario específico, usa:
-- UPDATE profiles SET role = 'employee' WHERE email = 'correo@ejemplo.com';

-- 3. Para cambiar todos los usuarios que no sean el admin principal a 'employee':
-- UPDATE profiles 
-- SET role = 'employee' 
-- WHERE role != 'admin' 
-- OR email != 'admin@example.com';  -- Reemplaza con el email del admin real

-- 4. Verificar que los cambios se aplicaron
SELECT 
  role,
  COUNT(*) as cantidad
FROM profiles
GROUP BY role;
