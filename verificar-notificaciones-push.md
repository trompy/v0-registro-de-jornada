# Verificación de Notificaciones Push en la APK

## Resumen del Estado

### ✅ Implementación Completa
- **Código implementado**: ✅ Sí
- **Dependencias instaladas**: ✅ Sí
- **Componentes UI**: ✅ Sí
- **Servicios nativos**: ✅ Sí

### ⚠️ Configuración Pendiente
- **google-services.json**: ❌ FALTA (crítico para Android)
- **Variables de entorno Firebase**: ⚠️ Verificar

---

## 1. Verificación de Código

### ✅ Componentes Implementados

#### FCM Native (Android)
- **Archivo**: `lib/fcm-native.ts`
- **Estado**: ✅ Implementado
- **Funcionalidad**:
  - Inicialización de FCM nativo
  - Solicitud de permisos
  - Registro de tokens
  - Listeners de notificaciones
  - Guardado de tokens en base de datos

#### Componente UI
- **Archivo**: `components/fcm-native-initializer.tsx`
- **Estado**: ✅ Implementado
- **Ubicación en app**: Página de empleado → Tab "Ajustes"
- **Funcionalidad**: Botón para activar notificaciones push

#### Configuración Capacitor
- **Archivo**: `capacitor.config.ts`
- **Estado**: ✅ Configurado
- **Plugin PushNotifications**: ✅ Habilitado con opciones:
  - badge
  - sound
  - alert

### ✅ Dependencias Instaladas

```json
"@capacitor/push-notifications": "^6.0.4"
"firebase": "latest"
```

### ✅ Build Gradle

#### android/build.gradle
- **Plugin Google Services**: ✅ Configurado (línea 8)
```gradle
classpath 'com.google.gms:google-services:4.4.0'
```

#### android/app/build.gradle
- **Aplicación de plugin**: ✅ Configurado (líneas 47-54)
- **Verificación de google-services.json**: ✅ Implementada
- **Mensaje si falta**: "google-services.json not found, google-services plugin not applied. Push Notifications won't work"

---

## 2. Verificación de Configuración Android

### ❌ Archivo Crítico Faltante

**google-services.json**
- **Ubicación esperada**: `android/app/google-services.json`
- **Estado**: ❌ NO ENCONTRADO
- **Impacto**: ⚠️ **CRÍTICO** - Sin este archivo, las notificaciones push NO funcionarán en Android

### ✅ AndroidManifest.xml

**Permisos**:
- ✅ `INTERNET` - Configurado (línea 40)

**Nota**: Los servicios de Firebase se agregan automáticamente cuando existe `google-services.json`

### ✅ Capacitor Build

**Dependencias nativas**:
- ✅ `capacitor-push-notifications` - Incluido en `capacitor.build.gradle` (línea 16)

---

## 3. Verificación de Variables de Entorno

### Variables Requeridas para Firebase

Las siguientes variables deben estar configuradas (en Vercel o archivo .env.local):

```
NEXT_PUBLIC_FIREBASE_API_KEY
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN
NEXT_PUBLIC_FIREBASE_PROJECT_ID
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID
NEXT_PUBLIC_FIREBASE_APP_ID
NEXT_PUBLIC_FIREBASE_VAPID_KEY
```

**Estado**: ⚠️ Verificar manualmente (no se pueden leer desde el código)

---

## 4. Flujo de Activación

### En la App Android

1. Usuario abre la app
2. Va a la página de empleado
3. Selecciona tab "Ajustes"
4. Ve el componente `FCMNativeInitializer`
5. Click en "Activar Notificaciones Push"
6. El sistema:
   - Inicializa FCM nativo
   - Solicita permisos de notificaciones
   - Registra el token FCM
   - Guarda el token en la base de datos (tabla `fcm_tokens`)

### Flujo de Notificación

1. Evento (ej: empleado ficha entrada)
2. Trigger de Supabase detecta el cambio
3. Edge Function obtiene tokens FCM de administradores
4. Edge Function envía notificación vía FCM
5. FCM entrega notificación al dispositivo Android
6. Usuario recibe notificación (incluso con app cerrada)

---

## 5. Checklist de Verificación

### Para que las notificaciones funcionen:

- [ ] **google-services.json** descargado desde Firebase Console
- [ ] **google-services.json** copiado a `android/app/google-services.json`
- [ ] Variables de entorno Firebase configuradas
- [ ] App compilada con `npm run build && npm run cap:sync`
- [ ] APK generada e instalada en dispositivo
- [ ] Permisos de notificaciones concedidos en Android
- [ ] Google Play Services actualizado en el dispositivo
- [ ] Usuario ha activado notificaciones desde la app (Tab Ajustes)

---

## 6. Cómo Verificar si Funciona

### Método 1: Desde la App
1. Abre la app en Android
2. Ve a Ajustes → Activa notificaciones push
3. Verifica que aparezca "Notificaciones push activadas"
4. Revisa los logs: `adb logcat | grep FCM`

### Método 2: Desde Firebase Console
1. Ve a Firebase Console → Cloud Messaging
2. Crea una notificación de prueba
3. Selecciona tu app Android
4. Envía la notificación
5. Deberías recibirla en el dispositivo

### Método 3: Desde Base de Datos
1. Conecta a Supabase
2. Revisa la tabla `fcm_tokens`
3. Verifica que existan tokens activos (`is_active = true`)
4. Verifica que el `platform` sea `android`

---

## 7. Problemas Comunes y Soluciones

### ❌ "google-services.json not found"
**Solución**: 
1. Ve a Firebase Console
2. Selecciona tu proyecto
3. Agrega app Android (package: `com.baadudox.registrojornada`)
4. Descarga `google-services.json`
5. Copia a `android/app/google-services.json`
6. Ejecuta `npm run cap:sync`

### ❌ "Firebase not initialized"
**Solución**:
1. Verifica variables de entorno
2. Reconstruye: `npm run build && npm run cap:sync`
3. Recompila la app en Android Studio

### ❌ "No recibo notificaciones"
**Solución**:
1. Verifica permisos de notificaciones en Android Settings
2. Verifica que Google Play Services esté actualizado
3. Revisa logs: `adb logcat | grep -i "fcm\|push\|notification"`
4. Verifica que el token esté guardado en `fcm_tokens`
5. Verifica que el token esté activo (`is_active = true`)

### ❌ "Token no se guarda"
**Solución**:
1. Verifica conexión a Internet
2. Verifica que el usuario esté autenticado
3. Revisa logs de Supabase para errores RLS
4. Verifica que la tabla `fcm_tokens` exista

---

## 8. Conclusión

### Estado Actual

✅ **Código**: Completamente implementado y funcional
✅ **Dependencias**: Instaladas correctamente
✅ **Configuración Gradle**: Correcta
✅ **Componentes UI**: Integrados en la app
❌ **google-services.json**: **FALTA** (bloquea funcionalidad)
⚠️ **Variables de entorno**: Verificar manualmente

### Acción Requerida

**PASO CRÍTICO**: Descargar y agregar `google-services.json` desde Firebase Console para que las notificaciones push funcionen en Android.

### Pasos Siguientes

1. Ir a Firebase Console
2. Agregar app Android con package: `com.baadudox.registrojornada`
3. Descargar `google-services.json`
4. Copiar a `android/app/google-services.json`
5. Ejecutar `npm run cap:sync`
6. Recompilar APK
7. Probar notificaciones

---

## 9. Archivos de Referencia

- **Guía completa Android**: `docs/FCM_ANDROID_SETUP.md`
- **Resumen FCM**: `RESUMEN_FCM_COMPLETO.md`
- **Deploy FCM**: `DEPLOY_FCM.md`
- **Estado Android**: `ESTADO_FCM_ANDROID.md`

