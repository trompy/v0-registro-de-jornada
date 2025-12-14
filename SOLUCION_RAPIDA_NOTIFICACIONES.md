# 🚨 Solución Rápida: Admin no recibe notificaciones

## ✅ Checklist Rápido (5 minutos)

### 1. En el móvil del ADMIN:
- [ ] Abre la app
- [ ] Ve a la pestaña **"Ajustes"** (última pestaña)
- [ ] Verifica que **"Notificaciones Push"** muestre **"Activo"** (fondo verde)
- [ ] Si muestra **"Inactivo"**, pulsa **"Activar Notificaciones Ahora"**
- [ ] Acepta los permisos cuando Android los solicite

### 2. En Supabase SQL Editor:

Ejecuta este script para verificar TODO:

```sql
-- ============================================
-- DIAGNÓSTICO COMPLETO DE NOTIFICACIONES
-- ============================================

-- 1. Verificar tokens FCM del admin
SELECT 
  '=== TOKENS FCM DEL ADMIN ===' as seccion,
  ft.id,
  ft.user_id,
  p.email,
  p.full_name,
  p.role,
  p.company_id,
  ft.is_active,
  ft.created_at
FROM fcm_tokens ft
JOIN profiles p ON p.id = ft.user_id
WHERE p.role = 'admin'
ORDER BY ft.created_at DESC;

-- 2. Verificar que admin y empleado están en la misma empresa
SELECT 
  '=== VERIFICAR EMPRESA ===' as seccion,
  p1.email as empleado_email,
  p1.company_id as empresa_empleado,
  p2.email as admin_email,
  p2.company_id as empresa_admin,
  CASE 
    WHEN p1.company_id = p2.company_id THEN '✅ Misma empresa'
    ELSE '❌ DIFERENTES EMPRESAS - ESTE ES EL PROBLEMA'
  END as status
FROM profiles p1
CROSS JOIN profiles p2
WHERE p1.role = 'employee'
  AND p2.role = 'admin'
ORDER BY p1.company_id, p2.company_id;

-- 3. Verificar triggers
SELECT 
  '=== TRIGGERS ===' as seccion,
  trigger_name,
  event_manipulation,
  event_object_table
FROM information_schema.triggers
WHERE trigger_name IN ('trigger_notify_clock_in', 'trigger_notify_clock_out');

-- 4. Verificar extensión pg_net
SELECT 
  '=== EXTENSIÓN PG_NET ===' as seccion,
  CASE 
    WHEN EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_net') 
    THEN '✅ pg_net está habilitada'
    ELSE '❌ pg_net NO está habilitada'
  END as status;

-- 5. Verificar variables de configuración
SELECT 
  '=== VARIABLES DE CONFIGURACIÓN ===' as seccion,
  name,
  CASE 
    WHEN setting IS NOT NULL AND setting != '' THEN '✅ Configurada'
    ELSE '❌ NO configurada - ESTE ES EL PROBLEMA'
  END as status
FROM pg_settings
WHERE name IN ('app.supabase_url', 'app.supabase_service_role_key');
```

## 🔧 Soluciones por Problema

### ❌ Problema 1: Admin no tiene token FCM

**Síntoma:** La consulta #1 no muestra tokens o `is_active = false`

**Solución:**
1. En el móvil del admin, abre la app
2. Ve a **Ajustes → Notificaciones Push**
3. Pulsa **"Activar Notificaciones Ahora"**
4. Acepta los permisos
5. Espera 10 segundos
6. Vuelve a ejecutar la consulta #1 para verificar

---

### ❌ Problema 2: Admin y empleado están en diferentes empresas

**Síntoma:** La consulta #2 muestra "❌ DIFERENTES EMPRESAS"

**Solución:**
```sql
-- Ver empresas actuales
SELECT id, name FROM companies;

-- Asignar admin a la misma empresa que el empleado
UPDATE profiles 
SET company_id = (SELECT company_id FROM profiles WHERE role = 'employee' LIMIT 1)
WHERE role = 'admin' AND email = 'email-del-admin@ejemplo.com';
```

---

### ❌ Problema 3: Triggers no existen

**Síntoma:** La consulta #3 no muestra triggers

**Solución:**
1. Ve a Supabase SQL Editor
2. Abre el archivo `supabase/functions/database-triggers.sql`
3. Copia TODO el contenido
4. Pégalo en SQL Editor
5. Ejecuta (Run)
6. Vuelve a ejecutar la consulta #3 para verificar

---

### ❌ Problema 4: Extensión pg_net no está habilitada

**Síntoma:** La consulta #4 muestra "❌ pg_net NO está habilitada"

**Solución:**
```sql
CREATE EXTENSION IF NOT EXISTS pg_net;
```

---

### ❌ Problema 5: Variables de configuración no están configuradas

**Síntoma:** La consulta #5 muestra "❌ NO configurada"

**Solución:**
1. Ve a **Supabase Dashboard → Database → Settings**
2. Busca **"Database Settings"** o **"Connection Pooling"**
3. Agrega estas variables:
   ```
   app.supabase_url = https://hvprrajzvzsgmrfitmbb.supabase.co
   app.supabase_service_role_key = tu-service-role-key-aqui
   ```
4. Para obtener el service_role_key:
   - Ve a **Supabase Dashboard → Settings → API**
   - Copia el **"service_role" key** (NO el anon key)

---

### ❌ Problema 6: Edge Function no está desplegada

**Solución:**
```bash
# Desde tu terminal
supabase functions deploy send-fcm-notification
```

O desde Supabase Dashboard:
1. Ve a **Edge Functions**
2. Verifica que `send-fcm-notification` está desplegada
3. Si no está, despliégala desde el código fuente

---

### ❌ Problema 7: Secrets de Firebase no están configurados

**Solución:**
1. Ve a **Supabase Dashboard → Edge Functions → Secrets**
2. Agrega:
   - `FIREBASE_PROJECT_ID` = Tu Project ID de Firebase
   - `FIREBASE_CLIENT_EMAIL` = Service account email
   - `FIREBASE_PRIVATE_KEY` = Private key (con \n preservados)

---

## 🧪 Prueba Manual

Después de verificar todo, prueba manualmente:

```sql
-- Reemplaza UUID_DEL_ADMIN con el ID real del admin
SELECT net.http_post(
  url := 'https://hvprrajzvzsgmrfitmbb.supabase.co/functions/v1/send-fcm-notification',
  headers := jsonb_build_object(
    'Content-Type', 'application/json',
    'Authorization', 'Bearer TU_SERVICE_ROLE_KEY'
  ),
  body := jsonb_build_object(
    'userIds', ARRAY['UUID_DEL_ADMIN']::uuid[],
    'title', 'Prueba de Notificación',
    'body', 'Si recibes esto, todo funciona correctamente',
    'data', jsonb_build_object('type', 'test')
  )
) as request_id;
```

Si recibes la notificación, el problema está en los triggers. Si no, el problema está en la Edge Function o Firebase.

---

## 📞 Si nada funciona

1. Verifica los logs de Edge Function en Supabase Dashboard
2. Verifica los logs de Firebase Console
3. Verifica que el móvil del admin tiene conexión a internet
4. Verifica que las notificaciones del sistema Android están habilitadas para la app





















