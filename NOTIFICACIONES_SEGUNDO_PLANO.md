# 📱 Notificaciones Push en Segundo Plano - Configuración Completa

## ✅ Cambios Realizados

### 1. Edge Function `send-fcm-notification` Actualizada

**Archivo**: `supabase/functions/send-fcm-notification/index.ts`

**Mejoras implementadas**:
- ✅ **Priority "high"** para Android - Permite notificaciones cuando la app está cerrada
- ✅ **Conversión automática de datos a strings** - FCM requiere todos los valores como strings
- ✅ **Configuración mejorada de Android**:
  - `channelId: "default"` - Canal de notificaciones
  - `sound: "default"` - Sonido de notificación
  - `clickAction` - Para abrir la app al hacer click
- ✅ **Logging mejorado** - Para diagnóstico de problemas
- ✅ **Configuración de iOS** - Headers de alta prioridad

### 2. Triggers de Base de Datos Mejorados

**Archivo**: `supabase/functions/database-triggers.sql`

**Mejoras implementadas**:
- ✅ **Manejo de errores** - Los triggers no fallan si hay error en la notificación
- ✅ **Conversión explícita de UUIDs a strings** - Usando `::TEXT`
- ✅ **Validación de administradores** - Solo envía si hay admins
- ✅ **Valores por defecto** - Usa `COALESCE` para evitar valores NULL

---

## 🚀 Pasos para Activar las Notificaciones en Segundo Plano

### Paso 1: Desplegar la Edge Function Actualizada

1. **Asegúrate de tener las variables de entorno configuradas en Supabase**:
   ```bash
   # En Supabase Dashboard → Settings → Edge Functions → Secrets
   FIREBASE_PROJECT_ID=tu-project-id
   FIREBASE_CLIENT_EMAIL=tu-service-account@tu-project.iam.gserviceaccount.com
   FIREBASE_PRIVATE_KEY=-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----
   ```

2. **Desplegar la Edge Function**:
   ```bash
   # Desde la raíz del proyecto
   supabase functions deploy send-fcm-notification
   ```

   O desde Supabase Dashboard:
   - Ve a **Edge Functions** → **send-fcm-notification**
   - Copia el contenido de `supabase/functions/send-fcm-notification/index.ts`
   - Pega y guarda

### Paso 2: Ejecutar los Triggers en Supabase

1. **Abre Supabase Dashboard** → **SQL Editor**

2. **Ejecuta el archivo de triggers**:
   - Copia el contenido de `supabase/functions/database-triggers.sql`
   - Pégalo en el SQL Editor
   - Ejecuta el script

3. **Verifica que los triggers están activos**:
   ```sql
   SELECT trigger_name, event_manipulation, event_object_table
   FROM information_schema.triggers
   WHERE event_object_table = 'time_records';
   ```
   
   Deberías ver:
   - `trigger_notify_clock_in` (AFTER INSERT)
   - `trigger_notify_clock_out` (AFTER UPDATE)

### Paso 3: Verificar la Extensión `net` en Supabase

Los triggers usan `net.http_post()` que requiere la extensión `net`:

1. **En Supabase Dashboard** → **Database** → **Extensions**
2. Busca **`pg_net`** o **`net`**
3. Si no está habilitada, actívala

O ejecuta en SQL Editor:
```sql
CREATE EXTENSION IF NOT EXISTS pg_net;
```

### Paso 4: Configurar Variables de Configuración en Supabase

Los triggers necesitan estas variables configuradas:

```sql
-- Configurar URL de Supabase (reemplaza con tu URL)
ALTER DATABASE postgres SET app.supabase_url = 'https://tu-proyecto.supabase.co';

-- Configurar Service Role Key (reemplaza con tu key)
ALTER DATABASE postgres SET app.supabase_service_role_key = 'tu-service-role-key';
```

**⚠️ IMPORTANTE**: Reemplaza los valores con los de tu proyecto.

---

## 📱 Configuración en Android

### Verificar que el APK tiene la configuración correcta

1. **`google-services.json`** debe estar en `android/app/google-services.json`
2. **Permisos en AndroidManifest.xml**:
   ```xml
   <uses-permission android:name="android.permission.INTERNET"/>
   <uses-permission android:name="android.permission.POST_NOTIFICATIONS"/>
   ```

3. **Canal de notificaciones** (ya configurado en la Edge Function como "default")

### Recompilar el APK

```bash
# 1. Compilar Next.js
npm run build

# 2. Sincronizar con Capacitor
npm run cap:sync

# 3. Compilar APK
cd android
.\gradlew.bat assembleDebug
cd ..

# El APK estará en: android\app\build\outputs\apk\debug\app-debug.apk
```

---

## 🧪 Probar las Notificaciones

### 1. Verificar que el Admin tiene Token FCM Registrado

```sql
-- En Supabase SQL Editor
SELECT 
  u.email,
  u.full_name,
  f.token,
  f.is_active,
  f.device_type,
  f.created_at
FROM profiles u
LEFT JOIN fcm_tokens f ON f.user_id = u.id
WHERE u.role = 'admin'
ORDER BY f.created_at DESC;
```

### 2. Probar Fichaje de Empleado

1. **Como empleado**: Ficha entrada o salida
2. **Como admin**: Deberías recibir la notificación push **incluso con la app cerrada**

### 3. Verificar Logs de la Edge Function

En Supabase Dashboard → **Edge Functions** → **send-fcm-notification** → **Logs**

Deberías ver:
```
[FCM] Sending notification to token: ...
[FCM] Payload: {...}
Sent X notifications, Y failures
```

---

## 🔍 Solución de Problemas

### Problema: No recibo notificaciones

**Verificaciones**:

1. ✅ **Token FCM registrado**:
   ```sql
   SELECT * FROM fcm_tokens WHERE user_id = 'tu-admin-id' AND is_active = true;
   ```

2. ✅ **Triggers activos**:
   ```sql
   SELECT * FROM information_schema.triggers WHERE event_object_table = 'time_records';
   ```

3. ✅ **Extensión `net` habilitada**:
   ```sql
   SELECT * FROM pg_extension WHERE extname = 'pg_net';
   ```

4. ✅ **Variables de configuración**:
   ```sql
   SHOW app.supabase_url;
   SHOW app.supabase_service_role_key;
   ```

5. ✅ **Logs de Edge Function** - Revisa errores en Supabase Dashboard

### Problema: Notificaciones solo funcionan con app abierta

**Causa**: Falta `priority: "high"` en el payload de Android

**Solución**: Ya está implementado en la Edge Function actualizada. Asegúrate de desplegar la versión actualizada.

### Problema: Error "net.http_post does not exist"

**Causa**: Extensión `pg_net` no habilitada

**Solución**:
```sql
CREATE EXTENSION IF NOT EXISTS pg_net;
```

---

## 📋 Checklist Final

Antes de probar, verifica:

- [ ] Edge Function `send-fcm-notification` desplegada con los cambios
- [ ] Variables de entorno de Firebase configuradas en Supabase
- [ ] Triggers ejecutados en Supabase (`database-triggers.sql`)
- [ ] Extensión `pg_net` habilitada
- [ ] Variables `app.supabase_url` y `app.supabase_service_role_key` configuradas
- [ ] Admin tiene token FCM registrado y activo
- [ ] APK recompilado con la última versión
- [ ] Permisos de notificaciones concedidos en el dispositivo Android

---

## ✅ Resultado Esperado

Cuando un empleado ficha entrada o salida:

1. ✅ Se inserta/actualiza el registro en `time_records`
2. ✅ El trigger se ejecuta automáticamente
3. ✅ El trigger llama a la Edge Function `send-fcm-notification`
4. ✅ La Edge Function obtiene los tokens FCM de los administradores
5. ✅ Se envía la notificación push con `priority: "high"`
6. ✅ **El administrador recibe la notificación incluso con la app cerrada** 🎉

---

**¡Listo!** Con estos cambios, las notificaciones push funcionarán en segundo plano en Android. 🚀

