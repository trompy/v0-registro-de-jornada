# 🔍 Guía de Diagnóstico Paso a Paso - Notificaciones Push

## ❌ Problema: No recibes notificaciones ni con la app abierta ni cerrada

---

## 📋 PASO 1: Verificar que el Token FCM se está guardando

### En Supabase SQL Editor, ejecuta:

```sql
-- Ver todos los tokens FCM
SELECT 
  ft.*,
  p.full_name,
  p.role,
  c.company_name
FROM fcm_tokens ft
LEFT JOIN profiles p ON p.id = ft.user_id
LEFT JOIN companies c ON c.id = ft.company_id
WHERE ft.is_active = true
ORDER BY ft.updated_at DESC;
```

**✅ Si hay tokens:**
- El token se está guardando correctamente
- Continúa al PASO 2

**❌ Si NO hay tokens:**
- El problema es que el token no se está guardando
- **Solución:**
  1. Abre la app (web o Android)
  2. Si eres admin: Abre el panel admin (el botón de campanita debería inicializar FCM)
  3. Si eres empleado: Ve a Ajustes → Activa "Notificaciones Push"
  4. Verifica en la consola del navegador/app que aparezca: `[v0] FCM Token registrado:`
  5. Vuelve a ejecutar la consulta SQL para verificar que el token se guardó

---

## 📋 PASO 2: Verificar que los Triggers están creados

### En Supabase SQL Editor, ejecuta:

```sql
-- Ver triggers
SELECT 
  trigger_name,
  event_manipulation,
  event_object_table
FROM information_schema.triggers
WHERE event_object_table = 'time_records';
```

**✅ Deberías ver:**
- `trigger_notify_clock_in` (AFTER INSERT)
- `trigger_notify_clock_out` (AFTER UPDATE)

**❌ Si NO ves los triggers:**
- **Solución:**
  1. Ve a Supabase SQL Editor
  2. Abre el archivo `supabase/functions/database-triggers.sql`
  3. Copia y pega TODO el contenido en SQL Editor
  4. Ejecuta el SQL
  5. Vuelve a ejecutar la consulta para verificar

---

## 📋 PASO 3: Verificar Extensión `net`

### En Supabase SQL Editor, ejecuta:

```sql
-- Verificar extensión net
SELECT * FROM pg_extension WHERE extname = 'net';
```

**❌ Si NO hay resultados:**
- **Solución:**
```sql
CREATE EXTENSION IF NOT EXISTS net;
```

---

## 📋 PASO 4: Verificar Variables de Configuración

### En Supabase SQL Editor, ejecuta:

```sql
-- Verificar URL de Supabase
SELECT current_setting('app.supabase_url', true);

-- Verificar Service Role Key
SELECT current_setting('app.supabase_service_role_key', true);
```

**❌ Si dan NULL:**
- **Solución:**
  1. Ve a Supabase Dashboard → Settings → API
  2. Copia "Project URL" (ejemplo: `https://xxxxx.supabase.co`)
  3. Copia "service_role" key (la que empieza con `eyJ...`)
  4. Ejecuta en SQL Editor (reemplaza con tus valores):
```sql
ALTER DATABASE postgres SET app.supabase_url = 'https://TU-PROYECTO.supabase.co';
ALTER DATABASE postgres SET app.supabase_service_role_key = 'tu-service-role-key-aqui';
```

---

## 📋 PASO 5: Verificar Edge Function

### En Supabase Dashboard:

1. Ve a **Edge Functions**
2. Verifica que `send-fcm-notification` esté en la lista
3. Si NO está:
   - Abre terminal en la carpeta del proyecto
   - Ejecuta: `supabase functions deploy send-fcm-notification`
   - O copia el contenido de `supabase/functions/send-fcm-notification/index.ts` y créalo manualmente

---

## 📋 PASO 6: Verificar FIREBASE_SERVER_KEY

### En Supabase Dashboard:

1. Ve a **Edge Functions** → **send-fcm-notification**
2. Click en **Settings** o **Secrets**
3. Verifica que `FIREBASE_SERVER_KEY` esté configurada
4. Si NO está:
   - Ve a [Firebase Console](https://console.firebase.google.com)
   - Selecciona tu proyecto
   - Ve a **Project Settings** → **Cloud Messaging**
   - Copia el **Server Key** (legacy) - la que empieza con `AAAA...`
   - Vuelve a Supabase → Edge Functions → send-fcm-notification → Settings
   - Agrega `FIREBASE_SERVER_KEY` como secreto con el valor copiado

---

## 📋 PASO 7: Probar el Flujo Completo

### 7.1. Verificar que tienes un token FCM guardado

```sql
SELECT token, user_id, device_type 
FROM fcm_tokens 
WHERE is_active = true 
LIMIT 1;
```

### 7.2. Hacer un fichaje de prueba

1. Abre la app como **empleado**
2. Ficha entrada
3. Verifica que se cree un registro en `time_records`

### 7.3. Verificar logs de la Edge Function

1. Ve a Supabase Dashboard → **Edge Functions** → **send-fcm-notification** → **Logs**
2. Deberías ver:
   - `[FCM] Buscando tokens para userIds: ...`
   - `[FCM] Encontrados X tokens para enviar notificaciones`
   - `[FCM] Enviando X notificaciones a FCM...`
   - `[FCM] Notificación enviada exitosamente...`

**❌ Si ves errores:**
- `FIREBASE_SERVER_KEY not configured` → Ve al PASO 6
- `No tokens found` → Ve al PASO 1
- `Error fetching tokens` → Verifica RLS (PASO 8)

---

## 📋 PASO 8: Verificar Políticas RLS

### En Supabase SQL Editor, ejecuta:

```sql
-- Ver políticas RLS
SELECT 
  policyname,
  cmd,
  qual
FROM pg_policies
WHERE tablename = 'fcm_tokens';
```

**✅ Deberías ver al menos:**
- `Users can manage own tokens`
- `Admins can view company tokens`

**❌ Si NO hay políticas:**
- **Solución:**
  1. Ve a Supabase SQL Editor
  2. Abre el archivo `scripts/add_fcm_tokens_v1.sql`
  3. Copia y pega TODO el contenido
  4. Ejecuta el SQL

---

## 📋 PASO 9: Verificar en la App

### Para Android:

1. Abre la app Android
2. Abre la consola de desarrollo (Android Studio → Logcat)
3. Busca mensajes que contengan `[v0]` o `FCM`
4. Deberías ver:
   - `[v0] Admin: Inicializando FCM nativo`
   - `[v0] FCM Token registrado: ...`
   - `[v0] Token FCM guardado correctamente en la base de datos`

### Para Web:

1. Abre la app en el navegador
2. Abre DevTools (F12)
3. Ve a la pestaña **Console**
4. Busca mensajes que contengan `[v0]` o `FCM`
5. Deberías ver:
   - `[v0] Admin: Inicializando FCM web`
   - `[v0] FCM: Token obtenido: ...`
   - `[v0] FCM: Token guardado en base de datos`

---

## 🐛 Problemas Comunes

### Problema 1: "No tokens found" en los logs
**Causa**: El token FCM no se está guardando

**Solución**:
1. Verifica que los permisos estén concedidos
2. Verifica la consola para errores
3. Intenta activar las notificaciones manualmente desde Ajustes

### Problema 2: "FIREBASE_SERVER_KEY not configured"
**Causa**: La variable de entorno no está configurada

**Solución**: Ve al PASO 6

### Problema 3: "Error fetching tokens"
**Causa**: Problema con RLS o permisos

**Solución**: Ve al PASO 8

### Problema 4: Triggers no se ejecutan
**Causa**: Los triggers no están creados o la extensión `net` no está habilitada

**Solución**: Ve a PASO 2 y PASO 3

### Problema 5: Notificaciones no llegan aunque todo esté configurado
**Causa**: `google-services.json` faltante (solo Android)

**Solución**:
1. Verifica que `android/app/google-services.json` exista
2. Si no existe, descárgalo de Firebase Console
3. Recompila la APK

---

## ✅ Checklist Final

Antes de reportar el problema, verifica:

- [ ] Token FCM guardado en base de datos (PASO 1)
- [ ] Triggers creados (PASO 2)
- [ ] Extensión `net` habilitada (PASO 3)
- [ ] Variables de configuración configuradas (PASO 4)
- [ ] Edge Function desplegada (PASO 5)
- [ ] `FIREBASE_SERVER_KEY` configurado (PASO 6)
- [ ] Políticas RLS creadas (PASO 8)
- [ ] Logs de la Edge Function muestran intentos de envío (PASO 7)
- [ ] Consola de la app muestra inicialización de FCM (PASO 9)

---

**Ejecuta estos pasos en orden y comparte los resultados para identificar el problema específico.**

