# 🚨 No Recibo Notificaciones - Solución Completa

Aunque Firebase esté configurado correctamente, hay varios puntos que pueden impedir que recibas notificaciones.

## ✅ Checklist Completo

### 1. **Verificar Tokens FCM en la Base de Datos**

Ejecuta en Supabase SQL Editor:
```sql
-- Ver tokens FCM del admin
SELECT 
  ft.*,
  p.email,
  p.role,
  p.company_id
FROM fcm_tokens ft
JOIN profiles p ON p.id = ft.user_id
WHERE p.role = 'admin' AND ft.is_active = true;
```

**❌ Si NO hay tokens:**
- El admin no ha activado las notificaciones
- **Solución:** En el móvil del admin, abre la app → Ajustes → Activa "Notificaciones Push"
- O en web, activa las notificaciones desde la pestaña "Empresa"

---

### 2. **Verificar que los Triggers Están Creados**

Ejecuta:
```sql
SELECT trigger_name, event_manipulation
FROM information_schema.triggers
WHERE trigger_name IN ('trigger_notify_clock_in', 'trigger_notify_clock_out');
```

**❌ Si NO hay triggers:**
- Los triggers no están configurados
- **Solución:** Ejecuta `supabase/functions/database-triggers.sql` en SQL Editor

---

### 3. **Verificar Variables de Configuración en Supabase**

Ejecuta:
```sql
SELECT name, setting
FROM pg_settings
WHERE name IN ('app.supabase_url', 'app.supabase_service_role_key');
```

**❌ Si NO están configuradas:**
- Las variables no están configuradas
- **Solución:**
  1. Ve a **Supabase Dashboard → Database → Settings**
  2. Busca **"Database Settings"** o **"Connection Pooling"**
  3. Agrega:
     ```
     app.supabase_url = https://hvprrajzvzsgmrfitmbb.supabase.co
     app.supabase_service_role_key = tu-service-role-key
     ```
  4. Para obtener el service_role_key:
     - Ve a **Supabase Dashboard → Settings → API**
     - Copia el **"service_role" key** (NO el anon key)

---

### 4. **Verificar Edge Function Desplegada**

1. Ve a **Supabase Dashboard → Edge Functions**
2. Verifica que `send-fcm-notification` está **desplegada**
3. Si no está, despliégala:
   ```bash
   supabase functions deploy send-fcm-notification
   ```

---

### 5. **Verificar Secrets de Firebase en Edge Function**

1. Ve a **Supabase Dashboard → Edge Functions → Secrets**
2. Verifica que están configurados:
   - `FIREBASE_PROJECT_ID`
   - `FIREBASE_CLIENT_EMAIL`
   - `FIREBASE_PRIVATE_KEY`

**❌ Si NO están configurados:**
- La Edge Function no puede enviar notificaciones
- **Solución:** Agrega los secrets desde Firebase Console

---

### 6. **Verificar que Admin y Empleado Están en la Misma Empresa**

Ejecuta:
```sql
SELECT 
  p1.email as empleado,
  p1.company_id as empresa_empleado,
  p2.email as admin,
  p2.company_id as empresa_admin
FROM profiles p1
CROSS JOIN profiles p2
WHERE p1.role = 'employee' AND p2.role = 'admin';
```

**❌ Si están en diferentes empresas:**
- El admin no recibirá notificaciones del empleado
- **Solución:** Asigna ambos a la misma empresa

---

### 7. **Verificar Logs de Edge Function**

1. Ve a **Supabase Dashboard → Edge Functions → send-fcm-notification → Logs**
2. Busca errores después de que un empleado fiche
3. Si hay errores, corrígelos según el mensaje

---

### 8. **Probar Manualmente la Edge Function**

Ejecuta (reemplaza los valores):
```sql
-- Obtener ID del admin
SELECT id FROM profiles WHERE role = 'admin' LIMIT 1;

-- Probar llamada manual
SELECT net.http_post(
  url := 'https://hvprrajzvzsgmrfitmbb.supabase.co/functions/v1/send-fcm-notification',
  headers := jsonb_build_object(
    'Content-Type', 'application/json',
    'Authorization', 'Bearer TU_SERVICE_ROLE_KEY'
  ),
  body := jsonb_build_object(
    'userIds', ARRAY['UUID_DEL_ADMIN']::uuid[],
    'title', 'Prueba de Notificación',
    'body', 'Si recibes esto, la Edge Function funciona',
    'data', jsonb_build_object('type', 'test')
  )
) as request_id;
```

**✅ Si recibes la notificación:**
- La Edge Function funciona
- El problema está en los triggers

**❌ Si NO recibes la notificación:**
- El problema está en la Edge Function o Firebase
- Verifica los secrets de Firebase

---

## 🔍 Diagnóstico Rápido

Ejecuta el script completo:
```sql
-- Ejecuta: scripts/verificar-flujo-notificaciones.sql
```

Este script verifica TODO de una vez y te muestra qué está fallando.

---

## 📋 Orden de Verificación Recomendado

1. ✅ **Tokens FCM** - ¿El admin tiene token activo?
2. ✅ **Triggers** - ¿Están creados?
3. ✅ **Variables de configuración** - ¿Están configuradas?
4. ✅ **Edge Function** - ¿Está desplegada?
5. ✅ **Secrets de Firebase** - ¿Están configurados?
6. ✅ **Misma empresa** - ¿Admin y empleado en la misma empresa?
7. ✅ **Logs** - ¿Hay errores en los logs?

---

## 💡 Problemas Comunes

### Problema: "No hay tokens FCM"
**Causa:** El admin no ha activado las notificaciones
**Solución:** Activa notificaciones en el móvil/web

### Problema: "Triggers no existen"
**Causa:** No se ejecutó el script de triggers
**Solución:** Ejecuta `supabase/functions/database-triggers.sql`

### Problema: "Variables no configuradas"
**Causa:** No se configuraron en Database Settings
**Solución:** Configura `app.supabase_url` y `app.supabase_service_role_key`

### Problema: "Edge Function no desplegada"
**Causa:** No se desplegó la función
**Solución:** `supabase functions deploy send-fcm-notification`

### Problema: "Secrets de Firebase no configurados"
**Causa:** No se agregaron los secrets
**Solución:** Agrega los secrets desde Firebase Console

---

## 🧪 Prueba Final

1. **Como empleado:** Ficha entrada
2. **Como admin:** Deberías recibir notificación inmediatamente
3. **Si no recibes:** Ejecuta el script de verificación y revisa qué está fallando





















