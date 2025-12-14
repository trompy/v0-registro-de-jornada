# Instrucciones para Compilar la APK Android

## ✅ Cambios Realizados

1. **Configuración de WebView**: La aplicación Android ahora está configurada para cargar directamente desde una URL web
2. **Archivo `capacitor.config.ts`**: Configurado con `server.url` apuntando a la web
3. **Archivo `capacitor.config.json` en Android**: Actualizado manualmente con la configuración del servidor
4. **Permisos de red**: Configurados en `AndroidManifest.xml` y `network_security_config.xml`

## ⚠️ IMPORTANTE: Configurar la URL

Antes de compilar, **DEBES** editar la URL en estos archivos:

1. **`capacitor.config.ts`** (línea 11):
   ```typescript
   url: "https://tu-app.vercel.app", // ← CAMBIA ESTA URL
   ```

2. **`android/app/src/main/assets/capacitor.config.json`** (línea 6):
   ```json
   "url": "https://tu-app.vercel.app", // ← CAMBIA ESTA URL
   ```

Reemplaza `"https://tu-app.vercel.app"` con la URL real de tu aplicación web desplegada.

## 🔨 Compilar la APK

### Opción 1: Desde la línea de comandos (Recomendado)

```powershell
# 1. Sincronizar cambios de Capacitor
cd c:\apk-registro-jornada
npx cap sync android

# 2. Compilar APK
cd android
.\gradlew.bat clean assembleDebug

# 3. El APK estará en:
# android\app\build\outputs\apk\debug\app-debug.apk
```

### Opción 2: Usar el script PowerShell

```powershell
cd c:\apk-registro-jornada
powershell -ExecutionPolicy Bypass -File compilar-apk.ps1
```

### Opción 3: Desde Android Studio

```powershell
# 1. Abrir el proyecto en Android Studio
cd c:\apk-registro-jornada
npx cap open android

# 2. En Android Studio:
#    - Build > Clean Project
#    - Build > Build Bundle(s) / APK(s) > Build APK(s)
#    - El APK estará en: app/build/outputs/apk/debug/app-debug.apk
```

## 📱 Instalar el APK

Una vez compilado, puedes instalar el APK en un dispositivo Android:

```powershell
# Conecta tu dispositivo Android vía USB y habilita la depuración USB
adb install android\app\build\outputs\apk\debug\app-debug.apk
```

O simplemente copia el archivo `.apk` al dispositivo e instálalo manualmente.

## 🔍 Verificar la Compilación

Si la compilación falla, verifica:

1. **Java JDK instalado**: `java -version` (debe ser Java 17 o superior)
2. **Android SDK configurado**: Verifica que `ANDROID_HOME` esté configurado
3. **Dependencias de Gradle**: El primer build puede tardar mientras descarga dependencias
4. **Logs de error**: Revisa la salida de `gradlew.bat` para ver errores específicos

## 📝 Notas

- La aplicación requiere conexión a internet para funcionar (carga desde la URL web)
- Si cambias la URL después de compilar, debes recompilar el APK
- El APK de debug no está firmado y es para pruebas
- Para producción, usa `assembleRelease` y firma el APK

## 🐛 Solución de Problemas

### Error: "Gradle sync failed"
- Verifica que Java JDK esté instalado
- Verifica que Android SDK esté configurado
- Ejecuta: `.\gradlew.bat --refresh-dependencies`

### Error: "Build failed"
- Limpia el proyecto: `.\gradlew.bat clean`
- Verifica que todas las dependencias estén descargadas
- Revisa los logs en `android\app\build\outputs\logs`

### La app no carga la URL
- Verifica que la URL sea correcta y accesible
- Verifica que uses HTTPS (HTTP solo funciona en desarrollo)
- Revisa `network_security_config.xml` para permisos de red









