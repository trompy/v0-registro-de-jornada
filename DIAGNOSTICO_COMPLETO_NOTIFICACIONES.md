# 🔍 Diagnóstico Completo de Notificaciones Push

## ❓ ¿Qué específicamente no funciona?

Por favor, indica:
1. ¿No recibes notificaciones cuando la app está cerrada?
2. ¿No recibes notificaciones cuando la app está abierta?
3. ¿El token FCM se está guardando en la base de datos?
4. ¿Los triggers de Supabase están funcionando?
5. ¿La Edge Function está desplegada?

---

## 🔧 Verificaciones Paso a Paso

### 1. Verificar que el Token FCM se está guardando

**Ejecuta en Supabase SQL Editor:**

```sql
-- Ver todos los tokens FCM activos
SELECT 
  ft.*,
  p.full_name,
  p.role,
  c.company_name
FROM fcm_tokens ft
JOIN profiles p ON p.id = ft.user_id
JOIN companies c ON c.id = ft.company_id
WHERE ft.is_active = true
ORDER BY ft.updated_at DESC;
```

**¿Qué deberías ver?**
- Al menos un token para tu usuario admin
- `is_active = true`
- `company_id` correcto
- `platform = 'android'` o `'web'`

**Si no hay tokens:**
- El token no se está guardando
- Verifica la consola del navegador/app para errores
- Verifica que los permisos estén concedidos

---

### 2. Verificar que los Triggers están creados

**Ejecuta en Supabase SQL Editor:**

```sql
-- Ver triggers en time_records
SELECT 
  trigger_name,
  event_manipulation,
  event_object_table,
  action_statement
FROM information_schema.triggers
WHERE event_object_table = 'time_records';
```

**¿Qué deberías ver?**
- `trigger_notify_clock_in` (AFTER INSERT)
- `trigger_notify_clock_out` (AFTER UPDATE)

**Si no hay triggers:**
- Ejecuta `supabase/functions/database-triggers.sql` en SQL Editor

---

### 3. Verificar que la Extensión `net` está habilitada

**Ejecuta en Supabase SQL Editor:**

```sql
-- Verificar extensión net
SELECT * FROM pg_extension WHERE extname = 'net';
```

**Si no hay resultados:**
```sql
CREATE EXTENSION IF NOT EXISTS net;
```

---

### 4. Verificar Variables de Configuración

**Ejecuta en Supabase SQL Editor:**

```sql
-- Verificar URL de Supabase
SELECT current_setting('app.supabase_url', true);

-- Verificar Service Role Key
SELECT current_setting('app.supabase_service_role_key', true);
```

**Si dan NULL:**
```sql
-- Reemplaza con tus valores reales
ALTER DATABASE postgres SET app.supabase_url = 'https://TU-PROYECTO.supabase.co';
ALTER DATABASE postgres SET app.supabase_service_role_key = 'tu-service-role-key';
```

---

### 5. Verificar que la Edge Function está desplegada

**En Supabase Dashboard:**
1. Ve a **Edge Functions**
2. Verifica que `send-fcm-notification` esté en la lista
3. Si no está, despliégalo:
   ```bash
   supabase functions deploy send-fcm-notification
   ```

---

### 6. Verificar Variable de Entorno FIREBASE_SERVER_KEY

**En Supabase Dashboard:**
1. Ve a **Edge Functions** → **send-fcm-notification**
2. Click en **Settings** o **Secrets**
3. Verifica que `FIREBASE_SERVER_KEY` esté configurada
4. Si no está, agrégalo:
   - Ve a Firebase Console → Project Settings → Cloud Messaging
   - Copia el **Server Key** (legacy)
   - Agrégalo como secreto en Supabase

---

### 7. Probar el Trigger Manualmente

**Ejecuta en Supabase SQL Editor:**

```sql
-- Obtener un admin_id de prueba
SELECT id, full_name, role, company_id
FROM profiles
WHERE role = 'admin'
LIMIT 1;
```

**Luego, ejecuta (reemplaza con el admin_id real):**

```sql
-- Simular un fichaje de entrada
INSERT INTO time_records (
  user_id,
  company_id,
  work_center_id,
  clock_in_time,
  clock_in_latitude,
  clock_in_longitude
)
SELECT 
  (SELECT id FROM profiles WHERE role = 'employee' LIMIT 1),
  (SELECT company_id FROM profiles WHERE role = 'admin' LIMIT 1),
  (SELECT id FROM work_centers LIMIT 1),
  NOW(),
  0.0,
  0.0;
```

**Verifica los logs:**
1. Ve a **Edge Functions** → **send-fcm-notification** → **Logs**
2. Deberías ver intentos de envío de notificaciones

---

### 8. Verificar Logs de la Edge Function

**En Supabase Dashboard:**
1. Ve a **Edge Functions** → **send-fcm-notification** → **Logs**
2. Busca errores recientes
3. Verifica que se estén recibiendo requests

**Errores comunes:**
- `FIREBASE_SERVER_KEY` no configurado
- `No tokens found` → No hay tokens FCM guardados
- `Error fetching tokens` → Problema con RLS o permisos

---

### 9. Verificar Permisos RLS en fcm_tokens

**Ejecuta en Supabase SQL Editor:**

```sql
-- Ver políticas RLS
SELECT 
  schemaname,
  tablename,
  policyname,
  permissive,
  roles,
  cmd,
  qual
FROM pg_policies
WHERE tablename = 'fcm_tokens';
```

**Si no hay políticas:**
- Ejecuta `scripts/add_fcm_tokens_v1.sql` en SQL Editor

---

### 10. Probar Envío Manual de Notificación

**Ejecuta en Supabase SQL Editor (reemplaza con tu admin_id):**

```sql
-- Obtener token FCM del admin
SELECT token, user_id, company_id
FROM fcm_tokens
WHERE user_id = 'TU-ADMIN-ID-AQUI'
  AND is_active = true
LIMIT 1;
```

**Luego, prueba la Edge Function manualmente:**

```sql
-- Llamar a la Edge Function manualmente
SELECT net.http_post(
  url := current_setting('app.supabase_url') || '/functions/v1/send-fcm-notification',
  headers := jsonb_build_object(
    'Content-Type', 'application/json',
    'Authorization', 'Bearer ' || current_setting('app.supabase_service_role_key')
  ),
  body := jsonb_build_object(
    'userIds', ARRAY['TU-ADMIN-ID-AQUI']::uuid[],
    'title', 'Prueba de Notificación',
    'body', 'Esta es una notificación de prueba'
  )
);
```

---

## 🐛 Problemas Comunes y Soluciones

### Problema 1: "No tokens found"
**Causa**: No hay tokens FCM guardados en la base de datos

**Solución**:
1. Abre la app (web o Android)
2. Ve a la pestaña de ajustes
3. Activa las notificaciones push
4. Verifica que el token se guarde (consulta SQL anterior)

### Problema 2: "FIREBASE_SERVER_KEY not configured"
**Causa**: La variable de entorno no está configurada

**Solución**:
1. Ve a Firebase Console → Project Settings → Cloud Messaging
2. Copia el **Server Key** (legacy)
3. Ve a Supabase → Edge Functions → send-fcm-notification → Settings
4. Agrega `FIREBASE_SERVER_KEY` como secreto

### Problema 3: "Error fetching tokens"
**Causa**: Problema con RLS o permisos

**Solución**:
1. Verifica que las políticas RLS estén creadas
2. Verifica que el Service Role Key tenga permisos
3. Ejecuta `scripts/add_fcm_tokens_v1.sql` de nuevo

### Problema 4: Triggers no se ejecutan
**Causa**: Los triggers no están creados o la extensión `net` no está habilitada

**Solución**:
1. Ejecuta `CREATE EXTENSION IF NOT EXISTS net;`
2. Ejecuta `supabase/functions/database-triggers.sql`
3. Verifica que los triggers existan (consulta SQL anterior)

### Problema 5: Notificaciones no llegan en Android
**Causa**: `google-services.json` faltante o token no registrado

**Solución**:
1. Verifica que `android/app/google-services.json` exista
2. Abre la app Android
3. Ve a ajustes → Activa notificaciones push
4. Verifica que el token se registre en la consola

---

## 📋 Checklist de Verificación

- [ ] Token FCM guardado en base de datos
- [ ] Triggers creados en `time_records`
- [ ] Extensión `net` habilitada
- [ ] Variables de configuración configuradas
- [ ] Edge Function desplegada
- [ ] `FIREBASE_SERVER_KEY` configurado
- [ ] Políticas RLS creadas
- [ ] `google-services.json` presente (Android)
- [ ] Permisos de notificaciones concedidos
- [ ] App inicializa FCM automáticamente

---

**Ejecuta estas verificaciones y comparte los resultados para identificar el problema específico.**

