# Guía para Compilar la APK de Android

## Problema Resuelto

El error **"ClassNotFoundException: MainActivity"** ha sido corregido creando la estructura completa de archivos necesarios para Android.

## Archivos Creados

1. **MainActivity.java** - Actividad principal con package correcto: `com.baadudox.registrojornada`
2. **LocationService.java** - Servicio de ubicación en segundo plano
3. **build.gradle** (app y root) - Configuración de compilación con FCM
4. **strings.xml, styles.xml, colors.xml** - Recursos de Android
5. **variables.gradle** - Versiones de SDK y librerías

## Pasos para Compilar la APK

### 1. Sincronizar Capacitor
\`\`\`bash
npx cap sync android
\`\`\`

### 2. Abrir en Android Studio
\`\`\`bash
npx cap open android
\`\`\`

### 3. En Android Studio:
- Click en **Build** → **Clean Project**
- Click en **Build** → **Rebuild Project**
- Click en **Build** → **Build Bundle(s) / APK(s)** → **Build APK(s)**

### 4. La APK estará en:
\`\`\`
android/app/build/outputs/apk/debug/app-debug.apk
\`\`\`

## Verificaciones Antes de Compilar

- Package name correcto: `com.baadudox.registrojornada`
- Archivo `google-services.json` presente en `android/app/`
- SDK mínimo: Android 5.1 (API 22)
- SDK target: Android 14 (API 34)

## Troubleshooting

Si sigue habiendo errores:

1. **Limpiar caché de Gradle:**
\`\`\`bash
cd android
./gradlew clean
./gradlew build
\`\`\`

2. **Invalidar caché de Android Studio:**
   - File → Invalidate Caches → Invalidate and Restart

3. **Verificar permisos en AndroidManifest.xml** - Ya están configurados correctamente

## Resultado

La app ahora debería abrir correctamente sin el error de ClassNotFoundException.
