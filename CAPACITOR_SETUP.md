# Guía de Configuración de Capacitor para Android (App Híbrida)

## Enfoque: App Híbrida con URL de Vercel

Esta configuración crea una app nativa que carga tu aplicación web desde Vercel. Esto permite:
- Mantener todas las funcionalidades (Server Actions, autenticación, etc.)
- Actualizaciones automáticas sin redistribuir el APK
- Acceso a funcionalidades nativas (GPS, notificaciones, etc.)

## Requisitos Previos

1. **Node.js** instalado (v18 o superior)
2. **Android Studio** instalado
3. **Java JDK** (v17 recomendado)
4. **Android SDK** configurado
5. **Tu app desplegada en Vercel** con una URL pública

## Pasos para Generar el APK

### 1. Configurar la URL de tu App

Edita `capacitor.config.ts` y reemplaza `https://tu-app.vercel.app` con la URL real de tu aplicación en Vercel.

\`\`\`typescript
server: {
  url: "https://tu-app-real.vercel.app", // Tu URL de Vercel
  cleartext: true,
  androidScheme: "https",
}
\`\`\`

### 2. Instalar Dependencias de Capacitor

\`\`\`bash
npm install @capacitor/core @capacitor/cli
npm install @capacitor/android
npm install @capacitor/geolocation @capacitor/push-notifications @capacitor/splash-screen
\`\`\`

### 3. Inicializar Capacitor (si no está inicializado)

\`\`\`bash
npx cap init
\`\`\`

Cuando te pregunte:
- **App name**: Registro de Jornada
- **App ID**: com.miempresa.fichaje

### 4. Agregar Plataforma Android

\`\`\`bash
npx cap add android
\`\`\`

### 5. Configurar Permisos en Android

Abre `android/app/src/main/AndroidManifest.xml` y agrega estos permisos dentro de `<manifest>`:

\`\`\`xml
<!-- Permisos de ubicación -->
<uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />
<uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />
<uses-permission android:name="android.permission.ACCESS_BACKGROUND_LOCATION" />

<!-- Permisos de internet -->
<uses-permission android:name="android.permission.INTERNET" />
<uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />

<!-- Permisos de notificaciones -->
<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
<uses-permission android:name="android.permission.VIBRATE" />
\`\`\`

### 6. Personalizar Icono y Splash Screen

**Opción A: Usar herramienta online**
1. Ve a https://icon.kitchen/
2. Sube el logo de tu empresa
3. Descarga el paquete de iconos
4. Reemplaza los archivos en `android/app/src/main/res/`

**Opción B: Manual**
Coloca tu logo en diferentes tamaños:
- `android/app/src/main/res/mipmap-mdpi/ic_launcher.png` (48x48)
- `android/app/src/main/res/mipmap-hdpi/ic_launcher.png` (72x72)
- `android/app/src/main/res/mipmap-xhdpi/ic_launcher.png` (96x96)
- `android/app/src/main/res/mipmap-xxhdpi/ic_launcher.png` (144x144)
- `android/app/src/main/res/mipmap-xxxhdpi/ic_launcher.png` (192x192)

### 7. Sincronizar Proyecto

\`\`\`bash
npx cap sync android
\`\`\`

### 8. Abrir en Android Studio

\`\`\`bash
npx cap open android
\`\`\`

### 9. Generar APK de Prueba

En Android Studio:
1. **Build** → **Build Bundle(s) / APK(s)** → **Build APK(s)**
2. Espera a que compile (puede tardar varios minutos la primera vez)
3. El APK estará en: `android/app/build/outputs/apk/debug/app-debug.apk`

### 10. Instalar en Dispositivo

**Opción A: Desde Android Studio**
1. Conecta tu dispositivo Android por USB
2. Habilita "Depuración USB" en opciones de desarrollador
3. En Android Studio: **Run** → **Run 'app'**

**Opción B: Instalar APK manualmente**
1. Copia el archivo `app-debug.apk` a tu dispositivo
2. Abre el archivo en tu dispositivo
3. Permite instalación de fuentes desconocidas si es necesario
4. Instala la app

### 11. Para APK de Producción (Firmado para Google Play)

1. En Android Studio: **Build** → **Generate Signed Bundle / APK**
2. Selecciona **APK**
3. Crea un nuevo keystore:
   - Key store path: Elige ubicación y nombre
   - Password: Crea una contraseña segura
   - Alias: nombre-de-tu-app
   - Validity: 25 años (mínimo para Google Play)
   - Completa los datos de la organización
4. **IMPORTANTE**: Guarda el keystore y las contraseñas en un lugar seguro
5. Selecciona **release** como build variant
6. El APK firmado estará en: `android/app/build/outputs/apk/release/app-release.apk`

## Ventajas de este Enfoque

✅ **Actualizaciones automáticas**: Cambios en Vercel se reflejan inmediatamente
✅ **Sin recompilación**: No necesitas generar nuevo APK para cambios de código
✅ **Funcionalidades completas**: Server Actions, autenticación, todo funciona
✅ **Funciones nativas**: GPS, notificaciones, etc. disponibles
✅ **Menor tamaño**: APK más pequeño (solo el contenedor nativo)

## Actualizar la App

**Para cambios en el código web:**
- Solo despliega en Vercel, la app se actualiza automáticamente

**Para cambios en configuración nativa (permisos, iconos, etc.):**
\`\`\`bash
npx cap sync android
\`\`\`
Luego regenera el APK en Android Studio

## Probar en Modo Desarrollo

\`\`\`bash
npx cap run android
\`\`\`

Esto compila, instala y ejecuta la app en tu dispositivo conectado.

## Solución de Problemas

### La app muestra pantalla en blanco
- Verifica que la URL en `capacitor.config.ts` es correcta
- Verifica que tu app en Vercel está funcionando
- Revisa la consola de Android Studio para errores

### Error: "SDK location not found"
- Abre Android Studio
- File → Project Structure → SDK Location
- Configura la ruta del Android SDK

### Error de compilación de Gradle
- Verifica que tienes Java JDK 17
- Limpia el proyecto: Build → Clean Project
- Invalida caché: File → Invalidate Caches / Restart

### Permisos de ubicación no funcionan
- Verifica que agregaste todos los permisos en AndroidManifest.xml
- En Android 10+, necesitas `ACCESS_BACKGROUND_LOCATION`
- Solicita permisos en tiempo de ejecución desde la app

### La app no se conecta a Supabase
- Verifica que las variables de entorno están configuradas en Vercel
- Verifica que la URL de Supabase permite conexiones desde la app

## Publicar en Google Play Store

1. Genera APK firmado (paso 11)
2. Crea cuenta de desarrollador en Google Play Console ($25 único pago)
3. Crea nueva aplicación
4. Completa la información de la tienda:
   - Descripción
   - Capturas de pantalla
   - Icono
   - Categoría
5. Sube el APK firmado
6. Completa el cuestionario de contenido
7. Envía para revisión

## Funcionalidades Nativas Disponibles

- ✅ Geolocalización en segundo plano
- ✅ Notificaciones push
- ✅ Splash screen personalizado
- ✅ Icono de la app
- ✅ Acceso a cámara (si lo necesitas)
- ✅ Almacenamiento local
- ✅ Compartir contenido
- ✅ **Fichaje automático con geofencing** - La app detecta cuando llegas al centro de trabajo y ficha automáticamente

## Fichaje Automático (Geofencing)

La app incluye una funcionalidad de fichaje automático que detecta cuando el empleado llega al centro de trabajo y ficha automáticamente.

### Cómo funciona:
1. El empleado activa el "Fichaje Automático" desde la app
2. La app monitorea la ubicación en segundo plano cada 5 minutos
3. Cuando detecta que está dentro del radio del centro de trabajo:
   - Verifica que sea día laborable
   - Verifica que esté dentro del horario permitido
   - Ficha automáticamente
   - Envía una notificación al empleado

### Requisitos:
- Permiso de ubicación "Permitir siempre"
- Permiso de notificaciones
- La app debe estar excluida de optimización de batería

### Configuración:
Los empleados pueden activar/desactivar esta función desde la tarjeta "Fichaje Automático" en su panel.

## Próximos Pasos Opcionales

- Configurar notificaciones push con Firebase
- Agregar funcionalidad offline con Service Workers
- Implementar actualizaciones en vivo con Capacitor Live Updates
- **Fichaje automático ya implementado** - Los empleados pueden activarlo desde su panel
