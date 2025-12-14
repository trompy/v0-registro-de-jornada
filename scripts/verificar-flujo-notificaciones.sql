-- Script completo para verificar TODO el flujo de notificaciones
-- Ejecuta este script en Supabase SQL Editor

-- ============================================
-- 1. VERIFICAR TOKENS FCM REGISTRADOS
-- ============================================
SELECT 
  '=== TOKENS FCM REGISTRADOS ===' as seccion,
  ft.id,
  ft.user_id,
  p.email,
  p.full_name,
  p.role,
  p.company_id,
  ft.is_active,
  ft.created_at,
  ft.updated_at
FROM fcm_tokens ft
JOIN profiles p ON p.id = ft.user_id
WHERE ft.is_active = true
ORDER BY ft.updated_at DESC;

-- ============================================
-- 2. VERIFICAR TRIGGERS
-- ============================================
SELECT 
  '=== TRIGGERS CONFIGURADOS ===' as seccion,
  trigger_name,
  event_manipulation,
  event_object_table,
  action_timing
FROM information_schema.triggers
WHERE trigger_name IN ('trigger_notify_clock_in', 'trigger_notify_clock_out')
ORDER BY trigger_name;

-- ============================================
-- 3. VERIFICAR FUNCIONES
-- ============================================
SELECT 
  '=== FUNCIONES DE NOTIFICACIÓN ===' as seccion,
  routine_name,
  routine_type
FROM information_schema.routines
WHERE routine_name IN ('notify_clock_in', 'notify_clock_out')
ORDER BY routine_name;

-- ============================================
-- 4. VERIFICAR EXTENSIÓN PG_NET
-- ============================================
SELECT 
  '=== EXTENSIÓN PG_NET ===' as seccion,
  CASE 
    WHEN EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_net') 
    THEN '✅ pg_net está habilitada'
    ELSE '❌ pg_net NO está habilitada - Ejecuta: CREATE EXTENSION IF NOT EXISTS pg_net;'
  END as status;

-- ============================================
-- 5. VERIFICAR VARIABLES DE CONFIGURACIÓN
-- ============================================
SELECT 
  '=== VARIABLES DE CONFIGURACIÓN ===' as seccion,
  name,
  CASE 
    WHEN setting IS NOT NULL AND setting != '' THEN '✅ Configurada: ' || LEFT(setting, 50)
    ELSE '❌ NO configurada'
  END as status
FROM pg_settings
WHERE name IN ('app.supabase_url', 'app.supabase_service_role_key')
ORDER BY name;

-- ============================================
-- 6. VERIFICAR ÚLTIMOS FICHAJES
-- ============================================
SELECT 
  '=== ÚLTIMOS FICHAJES (últimas 24h) ===' as seccion,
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

-- ============================================
-- 7. VERIFICAR ADMINS Y SUS TOKENS
-- ============================================
SELECT 
  '=== ADMINS Y SUS TOKENS ===' as seccion,
  p.id,
  p.email,
  p.full_name,
  p.role,
  p.company_id,
  COUNT(ft.id) FILTER (WHERE ft.is_active = true) as tokens_activos,
  STRING_AGG(ft.id::text, ', ') FILTER (WHERE ft.is_active = true) as token_ids
FROM profiles p
LEFT JOIN fcm_tokens ft ON ft.user_id = p.id AND ft.is_active = true
WHERE p.role = 'admin'
GROUP BY p.id, p.email, p.full_name, p.role, p.company_id
ORDER BY p.email;

-- ============================================
-- 8. VERIFICAR LOGS DE PG_NET (últimas llamadas HTTP)
-- ============================================
SELECT 
  '=== LOGS DE LLAMADAS HTTP (últimas 10) ===' as seccion,
  id,
  url,
  method,
  status_code,
  created,
  error_msg
FROM net.http_request_queue
ORDER BY created DESC
LIMIT 10;

-- ============================================
-- 9. VERIFICAR QUE EMPLEADO Y ADMIN ESTÁN EN LA MISMA EMPRESA
-- ============================================
SELECT 
  '=== VERIFICAR EMPRESAS ===' as seccion,
  p1.email as empleado_email,
  p1.company_id as empresa_empleado,
  p2.email as admin_email,
  p2.company_id as empresa_admin,
  CASE 
    WHEN p1.company_id = p2.company_id THEN '✅ Misma empresa'
    ELSE '❌ DIFERENTES EMPRESAS'
  END as status
FROM profiles p1
CROSS JOIN profiles p2
WHERE p1.role = 'employee'
  AND p2.role = 'admin'
ORDER BY p1.company_id, p2.company_id;





















