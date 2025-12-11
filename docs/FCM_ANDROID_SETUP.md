# Configuración de FCM para Android Nativa

Esta guía te ayudará a configurar Firebase Cloud Messaging para la aplicación Android.

## Requisitos Previos

- Proyecto de Firebase creado
- Android Studio instalado
- Capacitor configurado (`npm run cap:init`)

## Paso 1: Configurar Firebase Console

### 1.1 Agregar App Android al Proyecto Firebase

1. Ve a [Firebase Console](https://console.firebase.google.com)
2. Selecciona tu proyecto: **registro-jornada-f61b4**
3. Click en "Agregar app" → Selecciona Android
4. Nombre del paquete: `com.miempresa.fichaje`
5. Nombre de la app: "Registro de Jornada"
6. Click en "Registrar app"

### 1.2 Descargar google-services.json

1. Descarga el archivo `google-services.json`
2. Guarda el archivo en: `android/app/google-services.json`
3. **IMPORTANTE**: NO subas este archivo a Git (ya está en .gitignore)

## Paso 2: Configurar Gradle

### 2.1 Archivo android/build.gradle (raíz)

Agrega el plugin de Google Services:

\`\`\`gradle
buildscript {
    dependencies {
        classpath 'com.google.gms:google-services:4.4.0'
    }
}
\`\`\`

### 2.2 Archivo android/app/build.gradle

Agrega al final del archivo:

\`\`\`gradle
apply plugin: 'com.google.gms.google-services'

dependencies {
    implementation platform('com.google.firebase:firebase-bom:32.7.0')
    implementation 'com.google.firebase:firebase-messaging'
    implementation 'com.google.firebase:firebase-analytics'
}
\`\`\`

## Paso 3: Construir la App Android

\`\`\`bash
# 1. Sincronizar código con Android
npm run cap:sync

# 2. Abrir Android Studio
npm run cap:open:android

# 3. En Android Studio:
# - Build → Make Project
# - Run → Run 'app'
\`\`\`

## Paso 4: Probar Notificaciones

### 4.1 Desde la App

1. Abre la app en el dispositivo Android
2. Ve a "Ajustes"
3. Click en "Activar Notificaciones Push"
4. Concede los permisos cuando se soliciten

### 4.2 Enviar Notificación de Prueba

Desde Firebase Console:
1. Cloud Messaging → Nueva campaña → Notificaciones
2. Título: "Prueba"
3. Texto: "Notificación de prueba"
4. Siguiente → Selecciona tu app Android
5. Publicar

## Paso 5: Edge Functions (Opcional)

Para enviar notificaciones automáticas cuando los empleados fichan:

\`\`\`bash
# Desplegar Edge Function
cd supabase/functions
supabase functions deploy send-clock-notification --project-ref TU_PROJECT_REF
\`\`\`

## Solución de Problemas

### Error: "google-services.json not found"
- Verifica que el archivo esté en `android/app/google-services.json`
- Ejecuta `npm run cap:sync` nuevamente

### Error: "Firebase not initialized"
- Verifica que las variables de entorno estén en Vercel
- Reconstruye la app: `npm run build && cap sync`

### No recibo notificaciones
- Verifica permisos de notificaciones en Android
- Verifica que Google Play Services esté actualizado
- Revisa los logs: `adb logcat | grep FCM`

## Arquitectura

\`\`\`
Usuario Ficha → Supabase Trigger → Edge Function → FCM → Dispositivo Android
\`\`\`

### Flujo Completo

1. Empleado ficha entrada/salida
2. Trigger de Supabase detecta el cambio
3. Edge Function obtiene tokens FCM de admins
4. Edge Function envía notificación vía FCM
5. FCM entrega notificación al dispositivo Android
6. Usuario recibe notificación (app abierta o cerrada)

## Verificación Final

- [ ] google-services.json descargado y copiado
- [ ] build.gradle configurados con plugins de Google Services
- [ ] Variables de entorno configuradas en Vercel
- [ ] App compilada y ejecutada en Android Studio
- [ ] Permisos de notificaciones concedidos
- [ ] Notificación de prueba recibida exitosamente

## Recursos

- [Documentación Firebase Android](https://firebase.google.com/docs/android/setup)
- [Capacitor Push Notifications](https://capacitorjs.com/docs/apis/push-notifications)
- [Firebase Console](https://console.firebase.google.com)
