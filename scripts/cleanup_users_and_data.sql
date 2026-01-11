-- ============================================
-- SCRIPT DE LIMPIEZA TOTAL DE USUARIOS Y DATOS
-- ⚠️ ADVERTENCIA: Este script eliminará TODOS los datos
-- ============================================

-- PASO 1: Eliminar todos los registros relacionados
-- (Se eliminarán automáticamente por CASCADE, pero los listamos para claridad)

-- Eliminar todos los registros de tiempo
DELETE FROM public.time_records;

-- Eliminar todas las solicitudes de corrección
DELETE FROM public.time_record_correction_requests;

-- Eliminar todos los registros de horas extras
DELETE FROM public.overtime_records;

-- Eliminar todas las solicitudes de vacaciones
DELETE FROM public.vacation_requests;

-- Eliminar todos los descansos
DELETE FROM public.breaks;

-- Eliminar todos los horarios personalizados de empleados
DELETE FROM public.employee_schedules;

-- Eliminar todos los tokens FCM
DELETE FROM public.fcm_tokens;

-- Eliminar auditorías de consentimiento de geolocalización
DELETE FROM public.geolocation_consent_audit;

-- Eliminar consentimientos de geolocalización
DELETE FROM public.geolocation_consents;

-- Eliminar sesiones de usuario
DELETE FROM public.user_sessions;

-- PASO 2: Eliminar todos los perfiles (excepto el owner/admin principal si quieres conservarlo)
-- Si quieres conservar tu usuario administrador, comenta la siguiente línea
DELETE FROM public.profiles;

-- PASO 3: Eliminar usuarios de auth.users
-- NOTA: Esto requiere permisos de service_role
-- Si no tienes permisos, tendrás que hacerlo desde el dashboard de Supabase
DELETE FROM auth.users;

-- PASO 4: Resetear configuraciones de empresa (opcional)
-- Si quieres mantener la empresa pero limpiar sus datos:
-- UPDATE public.companies SET max_employees = 10 WHERE id = 'TU_COMPANY_ID';

-- PASO 5: Eliminar políticas de horas extras
DELETE FROM public.overtime_policies;

-- PASO 6: Eliminar configuraciones de tolerancia de horarios
DELETE FROM public.schedule_tolerance_settings;

-- PASO 7: Eliminar festivos
DELETE FROM public.holidays;

-- ============================================
-- VERIFICACIÓN: Contar registros restantes
-- ============================================
SELECT 
  (SELECT COUNT(*) FROM public.profiles) as profiles_count,
  (SELECT COUNT(*) FROM public.time_records) as time_records_count,
  (SELECT COUNT(*) FROM public.vacation_requests) as vacation_requests_count,
  (SELECT COUNT(*) FROM public.time_record_correction_requests) as correction_requests_count,
  (SELECT COUNT(*) FROM auth.users) as auth_users_count;
</parameter>
