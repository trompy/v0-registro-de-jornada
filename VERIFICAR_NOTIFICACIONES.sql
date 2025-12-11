-- ============================================
-- SCRIPT DE VERIFICACIÓN DE NOTIFICACIONES PUSH
-- ============================================

-- 1. Verificar si hay tokens FCM guardados
SELECT 
  '=== TOKENS FCM ===' as seccion;
  
SELECT 
  ft.id,
  ft.user_id,
  ft.company_id,
  ft.token,
  ft.device_type,
  ft.is_active,
  ft.created_at,
  ft.updated_at,
  p.full_name,
  p.role,
  c.company_name
FROM fcm_tokens ft
LEFT JOIN profiles p ON p.id = ft.user_id
LEFT JOIN companies c ON c.id = ft.company_id
ORDER BY ft.updated_at DESC;

-- 2. Verificar triggers
SELECT 
  '=== TRIGGERS ===' as seccion;
  
SELECT 
  trigger_name,
  event_manipulation,
  event_object_table,
  action_timing
FROM information_schema.triggers
WHERE event_object_table = 'time_records';

-- 3. Verificar extensión net
SELECT 
  '=== EXTENSIÓN NET ===' as seccion;
  
SELECT * FROM pg_extension WHERE extname = 'net';

-- 4. Verificar variables de configuración
SELECT 
  '=== VARIABLES DE CONFIGURACIÓN ===' as seccion;
  
SELECT 
  name,
  setting,
  source
FROM pg_settings
WHERE name LIKE 'app.%';

-- 5. Verificar admins y sus tokens
SELECT 
  '=== ADMINS Y SUS TOKENS ===' as seccion;
  
SELECT 
  p.id,
  p.full_name,
  p.role,
  p.company_id,
  COUNT(ft.id) as token_count,
  STRING_AGG(ft.device_type, ', ') as devices
FROM profiles p
LEFT JOIN fcm_tokens ft ON ft.user_id = p.id AND ft.is_active = true
WHERE p.role = 'admin'
GROUP BY p.id, p.full_name, p.role, p.company_id;

-- 6. Verificar últimos fichajes
SELECT 
  '=== ÚLTIMOS FICHAJES ===' as seccion;
  
SELECT 
  tr.id,
  tr.user_id,
  tr.clock_in_time,
  tr.clock_out_time,
  p.full_name as empleado,
  wc.name as centro_trabajo
FROM time_records tr
JOIN profiles p ON p.id = tr.user_id
LEFT JOIN work_centers wc ON wc.id = tr.work_center_id
ORDER BY tr.clock_in_time DESC
LIMIT 10;

