-- Script de diagnóstico para notificaciones push
-- Ejecuta este script en Supabase SQL Editor para verificar la configuración

-- 1. Verificar que la extensión pg_net está habilitada
SELECT 
  CASE 
    WHEN EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_net') 
    THEN '✅ pg_net está habilitada'
    ELSE '❌ pg_net NO está habilitada - Ejecuta: CREATE EXTENSION IF NOT EXISTS pg_net;'
  END AS extension_status;

-- 2. Verificar que los triggers existen
SELECT 
  trigger_name,
  event_manipulation,
  event_object_table,
  action_statement
FROM information_schema.triggers
WHERE trigger_name IN ('trigger_notify_clock_in', 'trigger_notify_clock_out')
ORDER BY trigger_name;

-- 3. Verificar que las funciones existen
SELECT 
  routine_name,
  routine_type
FROM information_schema.routines
WHERE routine_name IN ('notify_clock_in', 'notify_clock_out')
ORDER BY routine_name;

-- 4. Verificar variables de configuración
SELECT 
  name,
  CASE 
    WHEN setting IS NOT NULL AND setting != '' THEN '✅ Configurada: ' || LEFT(setting, 50)
    ELSE '❌ NO configurada'
  END AS status
FROM pg_settings
WHERE name IN ('app.supabase_url', 'app.supabase_service_role_key')
ORDER BY name;

-- 5. Verificar tokens FCM registrados
SELECT 
  COUNT(*) as total_tokens,
  COUNT(*) FILTER (WHERE is_active = true) as tokens_activos,
  COUNT(*) FILTER (WHERE is_active = false) as tokens_inactivos,
  COUNT(DISTINCT user_id) as usuarios_con_tokens
FROM fcm_tokens;

-- 6. Verificar tokens FCM por rol
SELECT 
  p.role,
  COUNT(ft.id) as tokens_registrados,
  COUNT(ft.id) FILTER (WHERE ft.is_active = true) as tokens_activos
FROM profiles p
LEFT JOIN fcm_tokens ft ON ft.user_id = p.id
GROUP BY p.role
ORDER BY p.role;

-- 7. Verificar últimos fichajes (últimas 24 horas)
SELECT 
  tr.id,
  tr.user_id,
  p.full_name as empleado,
  p.role,
  tr.clock_in_time,
  tr.clock_out_time,
  tr.company_id,
  c.name as empresa
FROM time_records tr
JOIN profiles p ON p.id = tr.user_id
LEFT JOIN companies c ON c.id = tr.company_id
WHERE tr.clock_in_time > NOW() - INTERVAL '24 hours'
ORDER BY tr.clock_in_time DESC
LIMIT 10;

-- 8. Verificar admins por empresa
SELECT 
  c.id as company_id,
  c.name as empresa,
  COUNT(p.id) as total_admins,
  COUNT(ft.id) FILTER (WHERE ft.is_active = true) as admins_con_tokens_activos
FROM companies c
LEFT JOIN profiles p ON p.company_id = c.id AND p.role = 'admin'
LEFT JOIN fcm_tokens ft ON ft.user_id = p.id AND ft.is_active = true
GROUP BY c.id, c.name
ORDER BY c.name;

-- 9. Verificar estructura de la tabla fcm_tokens
SELECT 
  column_name,
  data_type,
  is_nullable
FROM information_schema.columns
WHERE table_name = 'fcm_tokens'
ORDER BY ordinal_position;

-- 10. Verificar que la tabla time_records tiene los campos necesarios
SELECT 
  column_name,
  data_type
FROM information_schema.columns
WHERE table_name = 'time_records'
  AND column_name IN ('id', 'user_id', 'company_id', 'clock_in_time', 'clock_out_time', 'work_center_id')
ORDER BY column_name;





















