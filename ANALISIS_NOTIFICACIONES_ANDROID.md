# 🔍 Análisis: Notificaciones Android vs Web

## ✅ Estado Actual
- **Web**: Funciona perfectamente ✅
- **Android**: No funciona ❌

---

## 🐛 Problemas Encontrados y Corregidos

### 1. ❌ **PROBLEMA CRÍTICO: Return sin valor**
**Ubicación**: `lib/fcm-native.ts` línea 147

**Problema**: Cuando el usuario no tiene `company_id`, la función retornaba `undefined` en lugar de `false`, causando problemas en el flujo.

**Corrección**:
```typescript
// ANTES
if (!profile?.company_id) {
  console.warn("[v0] Usuario sin company_id, no se puede guardar token FCM")
  return  // ❌ Retorna undefined
}

// DESPUÉS
if (!profile?.company_id) {
  console.warn("[v0] Usuario sin company_id, no se puede guardar token FCM")
  pendingToken = token // Guardar para intentar más tarde
  return false  // ✅ Retorna false explícitamente
}
```

---

### 2. ❌ **PROBLEMA: Formato inconsistente de device_info**
**Ubicación**: `lib/fcm-native.ts` línea 156-160

**Problema**: En Android se guardaba `device_info` como objeto JSON, mientras que en web se guarda como string. Esto puede causar problemas en la base de datos.

**Corrección**:
```typescript
// ANTES
device_info: {
  platform: platform,
  userAgent: navigator.userAgent,
  updatedAt: new Date().toISOString()
}

// DESPUÉS
device_info: JSON.stringify({
  platform: platform,
  userAgent: navigator.userAgent || "unknown",
  updatedAt: new Date().toISOString()
})
```

---

### 3. ❌ **PROBLEMA: Falta verificación del token guardado**
**Ubicación**: `components/fcm-native-initializer.tsx`

**Problema**: El componente no verificaba si el token se guardó correctamente en la BD después de registrarlo, por lo que el estado `isEnabled` no se actualizaba correctamente.

**Corrección**:
- Agregada verificación del token en la BD después de registrarlo
- Agregado listener para evento `fcm-token-saved` que se dispara cuando el token se guarda exitosamente
- El estado `isEnabled` ahora se actualiza correctamente cuando el token se guarda

---

### 4. ❌ **PROBLEMA: Payload de Android incompleto**
**Ubicación**: `supabase/functions/send-fcm-notification/index.ts` línea 136-140

**Problema**: El payload de Android no tenía `priority: "high"` ni `channelId`, lo cual es crítico para que las notificaciones funcionen cuando la app está cerrada.

**Corrección**:
```typescript
// ANTES
android: {
  notification: {
    icon: "ic_notification",
    color: "#4F46E5",
  },
}

// DESPUÉS
android: {
  priority: "high",  // ✅ Crítico para notificaciones cuando la app está cerrada
  notification: {
    icon: "ic_notification",
    color: "#4F46E5",
    channelId: "default",  // ✅ Canal de notificaciones
    sound: "default",  // ✅ Sonido de notificación
  },
}
```

---

## 🔄 Flujo Corregido

### Flujo Web (Funciona ✅)
1. Usuario hace clic en "Activar"
2. Se solicita permiso de notificaciones
3. Se obtiene token FCM de Firebase
4. Se guarda token en BD con `saveFCMToken(userId, companyId, token)`
5. Se configura listener para mensajes en primer plano
6. Estado `isEnabled` se actualiza a `true`

### Flujo Android (Corregido ✅)
1. Usuario hace clic en "Activar Notificaciones Ahora"
2. Se solicita permiso de notificaciones (Android 13+)
3. Se registra con `PushNotifications.register()`
4. El listener `registration` recibe el token
5. Se guarda token en BD con `saveFCMToken(token)`
6. Si se guarda exitosamente, se dispara evento `fcm-token-saved`
7. El componente escucha el evento y actualiza `isEnabled` a `true`
8. Si el usuario no está logueado, el token se guarda como `pendingToken`
9. Cuando el usuario se loguea, se intenta guardar el token pendiente

---

## 📋 Checklist de Verificación

### En Android Studio:
- [ ] `google-services.json` existe en `app/`
- [ ] Plugin `com.google.gms.google-services` aplicado en `app/build.gradle`
- [ ] Dependencias de Firebase configuradas
- [ ] Permisos en `AndroidManifest.xml`:
  - [ ] `POST_NOTIFICATIONS`
  - [ ] `WAKE_LOCK`

### En el Código:
- [ ] `lib/fcm-native.ts` corregido (return false, device_info como string)
- [ ] `components/fcm-native-initializer.tsx` con verificación de token
- [ ] Edge function con `priority: "high"` y `channelId` para Android

### En la Base de Datos:
- [ ] Tabla `fcm_tokens` existe
- [ ] Constraint `UNIQUE(user_id, token)` configurado
- [ ] RLS habilitado y políticas configuradas

---

## 🧪 Cómo Probar

1. **Compilar y instalar APK**:
   ```bash
   npm run build
   npm run cap:sync
   cd android
   .\gradlew.bat clean assembleDebug
   ```

2. **Abrir la app en Android**:
   - Iniciar sesión
   - Ir a "Ajustes"
   - Hacer clic en "Activar Notificaciones Ahora"
   - Conceder permisos

3. **Verificar en la consola** (usando `adb logcat`):
   ```
   adb logcat | grep "v0"
   ```
   Deberías ver:
   - `[v0] FCM Token registrado: ...`
   - `[v0] Token FCM guardado correctamente en la base de datos`

4. **Verificar en Supabase**:
   - Ir a la tabla `fcm_tokens`
   - Verificar que existe un registro con:
     - `device_type: "android"`
     - `is_active: true`
     - `token` con el token FCM

5. **Enviar notificación de prueba**:
   - Desde Firebase Console o desde la edge function
   - Verificar que llega la notificación en el dispositivo

---

## 🔧 Comandos Útiles para Debugging

### Ver logs de Android:
```bash
adb logcat | grep -E "v0|FCM|PushNotification"
```

### Verificar tokens en BD:
```sql
SELECT user_id, device_type, is_active, created_at 
FROM fcm_tokens 
WHERE device_type = 'android' 
ORDER BY created_at DESC;
```

### Enviar notificación de prueba desde Supabase:
```sql
SELECT supabase.functions.invoke('send-fcm-notification', {
  body: json_build_object(
    'userIds', ARRAY['tu-user-id'],
    'title', 'Prueba',
    'body', 'Notificación de prueba desde Android'
  )
});
```

---

## ⚠️ Problemas Comunes

### 1. Token no se guarda
**Síntomas**: El botón muestra "Activo" pero no hay token en la BD

**Causas posibles**:
- Usuario no tiene `company_id`
- Error de RLS en Supabase
- Usuario no está logueado cuando se registra el token

**Solución**: Verificar logs y que el usuario tenga `company_id` asignado

### 2. Notificaciones no llegan
**Síntomas**: Token guardado pero no llegan notificaciones

**Causas posibles**:
- `google-services.json` incorrecto o de otro proyecto
- Payload de Android sin `priority: "high"`
- App cerrada y sin configuración de background

**Solución**: Verificar `google-services.json` y payload de la edge function

### 3. Permisos denegados
**Síntomas**: No se puede activar notificaciones

**Causas posibles**:
- Usuario denegó permisos previamente
- Android 13+ requiere permisos explícitos

**Solución**: Ir a Configuración del dispositivo → Apps → Tu App → Notificaciones → Permitir

---

## ✅ Cambios Realizados

1. ✅ Corregido `return` sin valor en `saveFCMToken`
2. ✅ Corregido formato de `device_info` (ahora es string JSON)
3. ✅ Agregada verificación del token guardado en BD
4. ✅ Agregado evento `fcm-token-saved` para actualizar estado
5. ✅ Mejorado payload de Android con `priority: "high"` y `channelId`

---

## 📝 Próximos Pasos

1. **Compilar la APK** con los cambios
2. **Probar en dispositivo Android**
3. **Verificar logs** para confirmar que el token se guarda
4. **Enviar notificación de prueba**
5. **Verificar que llega** incluso con la app cerrada

---

**Fecha de análisis**: $(date)
**Estado**: ✅ Correcciones aplicadas, listo para probar

















