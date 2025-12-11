# 🔍 Diagnóstico de Notificaciones Push

## Problema: Admin no recibe notificaciones cuando empleado ficha

### Pasos de Diagnóstico

#### 1. Verificar Configuración en Supabase

Ejecuta el script `scripts/diagnostico-notificaciones.sql` en el SQL Editor de Supabase para verificar:
- ✅ Extensión `pg_net` habilitada
- ✅ Triggers creados y activos
- ✅ Funciones `notify_clock_in` y `notify_clock_out` existen
- ✅ Variables de configuración (`app.supabase_url`, `app.supabase_service_role_key`)
- ✅ Tokens FCM registrados y activos
- ✅ Admins tienen tokens activos

#### 2. Verificar Permisos en el Móvil del Admin

**En el móvil del admin:**
1. Abre la app
2. Ve a la pestaña **"Ajustes"**
3. Verifica que **"Notificaciones Push"** esté **ACTIVADO**
4. Si no está activado, pulsa **"Activar Notificaciones Ahora"**
5. Acepta los permisos cuando Android los solicite

#### 3. Verificar que el Admin tiene el Rol Correcto

Ejecuta en Supabase SQL Editor:
```sql
-- Verificar rol del admin
SELECT id, email, full_name, role, company_id, is_active
FROM profiles
WHERE email = 'email-del-admin@ejemplo.com';
```

Debe mostrar `role = 'admin'` y `is_active = true`.

#### 4. Verificar que Ambos Usuarios están en la Misma Empresa

```sql
-- Verificar empresa del empleado y admin
SELECT 
  p1.email as empleado_email,
  p1.company_id as empresa_empleado,
  p2.email as admin_email,
  p2.company_id as empresa_admin,
  CASE 
    WHEN p1.company_id = p2.company_id THEN '✅ Misma empresa'
    ELSE '❌ Diferentes empresas'
  END as status
FROM profiles p1
CROSS JOIN profiles p2
WHERE p1.email = 'email-empleado@ejemplo.com'
  AND p2.email = 'email-admin@ejemplo.com'
  AND p2.role = 'admin';
```

#### 5. Verificar Token FCM del Admin

```sql
-- Verificar token FCM del admin
SELECT 
  ft.id,
  ft.user_id,
  p.email,
  p.role,
  ft.token,
  ft.is_active,
  ft.created_at,
  ft.updated_at
FROM fcm_tokens ft
JOIN profiles p ON p.id = ft.user_id
WHERE p.email = 'email-admin@ejemplo.com'
  AND p.role = 'admin'
ORDER BY ft.created_at DESC;
```

Debe mostrar al menos un token con `is_active = true`.

#### 6. Verificar que los Triggers se Ejecutan

Después de que el empleado fiche, ejecuta:
```sql
-- Verificar logs de pg_net (últimas llamadas HTTP)
SELECT 
  id,
  url,
  method,
  status_code,
  created,
  error_msg
FROM net.http_request_queue
ORDER BY created DESC
LIMIT 10;
```

Si no hay registros, los triggers no se están ejecutando.

#### 7. Verificar Edge Function

1. Ve a **Supabase Dashboard → Edge Functions**
2. Verifica que `send-fcm-notification` está **desplegada**
3. Verifica que tiene los **secrets** configurados:
   - `FIREBASE_PROJECT_ID`
   - `FIREBASE_CLIENT_EMAIL`
   - `FIREBASE_PRIVATE_KEY`

#### 8. Probar Manualmente la Edge Function

Ejecuta en Supabase SQL Editor (reemplaza los valores):
```sql
-- Probar llamada manual a Edge Function
SELECT net.http_post(
  url := 'https://hvprrajzvzsgmrfitmbb.supabase.co/functions/v1/send-fcm-notification',
  headers := jsonb_build_object(
    'Content-Type', 'application/json',
    'Authorization', 'Bearer TU_SERVICE_ROLE_KEY_AQUI'
  ),
  body := jsonb_build_object(
    'userIds', ARRAY['UUID_DEL_ADMIN_AQUI']::uuid[],
    'title', 'Prueba de Notificación',
    'body', 'Si recibes esto, la Edge Function funciona correctamente',
    'data', jsonb_build_object('type', 'test')
  )
) as request_id;
```

#### 9. Verificar Logs de Edge Function

1. Ve a **Supabase Dashboard → Edge Functions → send-fcm-notification → Logs**
2. Busca errores después de que el empleado fiche
3. Verifica que hay llamadas a la función

#### 10. Verificar Firebase Console

1. Ve a **Firebase Console → Cloud Messaging**
2. Verifica que hay tokens registrados
3. Prueba enviar una notificación de prueba desde Firebase Console

## Soluciones Comunes

### Problema: Triggers no se ejecutan
**Solución:**
```sql
-- Re-ejecutar el script de triggers
-- Ejecuta: supabase/functions/database-triggers.sql
```

### Problema: Variables de configuración no están configuradas
**Solución:**
1. Ve a **Supabase Dashboard → Database → Settings**
2. Agrega en **Database Settings**:
   - `app.supabase_url` = `https://hvprrajzvzsgmrfitmbb.supabase.co`
   - `app.supabase_service_role_key` = `tu-service-role-key`

### Problema: Admin no tiene token FCM
**Solución:**
1. En el móvil del admin, abre la app
2. Ve a **Ajustes → Notificaciones Push**
3. Pulsa **"Activar Notificaciones Ahora"**
4. Acepta los permisos

### Problema: Edge Function no está desplegada
**Solución:**
```bash
supabase functions deploy send-fcm-notification
```

### Problema: Secrets de Firebase no están configurados
**Solución:**
1. Ve a **Supabase Dashboard → Edge Functions → Secrets**
2. Agrega:
   - `FIREBASE_PROJECT_ID`
   - `FIREBASE_CLIENT_EMAIL`
   - `FIREBASE_PRIVATE_KEY`

## Checklist Rápido

- [ ] Admin tiene permisos de notificaciones activados en el móvil
- [ ] Admin tiene rol 'admin' en la base de datos
- [ ] Admin y empleado están en la misma empresa
- [ ] Admin tiene token FCM activo en la base de datos
- [ ] Triggers están creados y activos
- [ ] Variables de configuración están configuradas
- [ ] Edge Function está desplegada
- [ ] Secrets de Firebase están configurados
- [ ] Extensión pg_net está habilitada
