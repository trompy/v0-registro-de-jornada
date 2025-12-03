# Solución al Error de Compilación en Android Studio

## Problema
Android Studio muestra errores de imports de Google Play Services que no existen en el código actual.

## Causa
Android Studio tiene archivos en caché que no se han actualizado después de los cambios en el código.

## Solución

### Opción 1: Limpieza desde Android Studio

1. **Invalidar caché:**
   - File > Invalidate Caches / Restart
   - Seleccionar "Invalidate and Restart"
   - Esperar a que Android Studio reinicie

2. **Limpiar proyecto:**
   - Build > Clean Project
   - Build > Rebuild Project

3. **Sincronizar Gradle:**
   - File > Sync Project with Gradle Files

### Opción 2: Limpieza desde Terminal (Recomendado)

\`\`\`bash
# Ir a la carpeta android
cd android

# Limpiar completamente
./gradlew clean

# En Windows usar:
gradlew.bat clean

# Eliminar carpetas de build manualmente (opcional pero recomendado)
# En Linux/Mac:
rm -rf app/build
rm -rf build
rm -rf .gradle

# En Windows (PowerShell):
Remove-Item -Recurse -Force app\build
Remove-Item -Recurse -Force build
Remove-Item -Recurse -Force .gradle

# Volver a sincronizar con Capacitor
cd ..
npx cap sync android

# Compilar desde cero
cd android
./gradlew assembleDebug
\`\`\`

### Opción 3: Si persiste el error

Si después de limpiar el caché aún ves errores:

1. **Cerrar Android Studio completamente**

2. **Eliminar carpetas de caché del proyecto:**
   \`\`\`bash
   # Desde la carpeta raíz del proyecto
   rm -rf android/.idea
   rm -rf android/.gradle
   rm -rf android/app/build
   rm -rf android/build
   \`\`\`

3. **Volver a abrir el proyecto en Android Studio**

4. **Esperar a que Gradle sincronice automáticamente**

## Verificación

El archivo `LocationService.java` correcto debe estar en:
\`\`\`
android/app/src/main/java/com/example/app/LocationService.java
\`\`\`

Y NO debe contener imports de:
- `com.google.android.gms.location.FusedLocationProviderClient`
- `com.google.android.gms.location.LocationCallback`
- `com.google.android.gms.location.LocationRequest`

En su lugar, debe usar:
- `android.location.LocationManager`
- `android.location.LocationListener`

## Notas Importantes

- El `google-services.json` es para Firebase Cloud Messaging (FCM) y NO para LocationService
- El LocationService usa APIs nativas de Android que no requieren dependencias adicionales
- El build.gradle solo incluye Firebase para notificaciones push, no para ubicación
