# Guía de Configuración para Android

## Requisitos Previos
- Node.js instalado
- Android Studio instalado
- Java JDK 17 o superior

## Configuración Dual: Web y Android

**Esta aplicación ahora soporta dos modos:**
- **Web (Vercel)**: Build dinámico con Server Actions y todas las funcionalidades
- **Android (APK)**: Build estático con archivos incluidos en el APK

## Pasos para Abrir en Android Studio

### 1. Construir para Android
Usa el comando especial que construye específicamente para Android:

\`\`\`bash
npm run build:android
\`\`\`

O ejecuta todo el proceso de una vez:

\`\`\`bash
npm run cap:build
\`\`\`

Esto construye la app en modo estático y sincroniza con Android automáticamente.

### 2. Abrir en Android Studio
\`\`\`bash
npx cap open android
\`\`\`

O manualmente:
1. Abre Android Studio
2. Selecciona "Open an Existing Project"
3. Navega a la carpeta `android` dentro de tu proyecto
4. Haz clic en "OK"

### 3. Configurar el Emulador o Dispositivo
- **Emulador**: En Android Studio, ve a Tools → Device Manager y crea un dispositivo virtual
- **Dispositivo físico**: Habilita "Opciones de desarrollador" y "Depuración USB" en tu teléfono

### 4. Ejecutar la Aplicación
- Haz clic en el botón "Run" (▶️) en Android Studio
- Selecciona tu dispositivo o emulador
- La app se instalará y ejecutará

## Desarrollo

### Hacer Cambios para Android
Cada vez que hagas cambios en tu código Next.js:

\`\`\`bash
# Opción 1: Todo en un comando
npm run cap:build

# Opción 2: Paso a paso
npm run build:android
npx cap sync android
# Luego ejecuta en Android Studio
\`\`\`

### Desplegar a Vercel (Web)
Para la versión web, simplemente haz push a tu repositorio:

\`\`\`bash
git add .
git commit -m "tus cambios"
git push
\`\`\`

Vercel automáticamente construirá la versión web con todas las funcionalidades del servidor.

## Diferencias entre Web y Android

### Versión Web (Vercel)
- ✅ Server Actions
- ✅ API Routes
- ✅ Middleware
- ✅ Renderizado dinámico
- ✅ Optimización de imágenes

### Versión Android (APK)
- ✅ Archivos estáticos incluidos en el APK
- ✅ Funciona sin conexión (UI)
- ✅ Conexión directa a Supabase
- ⚠️ Requiere internet para datos

## Permisos de Android

La app ya está configurada con los siguientes permisos en `android/app/src/main/AndroidManifest.xml`:
- Ubicación (para registro de entrada/salida con GPS)
- Internet (para conexión con Supabase)
- Notificaciones push

## Publicar en Google Play Store

### 1. Generar Keystore
\`\`\`bash
keytool -genkey -v -keystore my-release-key.keystore -alias my-key-alias -keyalg RSA -keysize 2048 -validity 10000
\`\`\`

### 2. Configurar Firma
Edita `android/app/build.gradle` y agrega:
\`\`\`gradle
android {
    signingConfigs {
        release {
            storeFile file("my-release-key.keystore")
            storePassword "tu-password"
            keyAlias "my-key-alias"
            keyPassword "tu-password"
        }
    }
    buildTypes {
        release {
            signingConfig signingConfigs.release
        }
    }
}
\`\`\`

### 3. Generar APK/Bundle
En Android Studio:
- Build → Generate Signed Bundle / APK
- Selecciona "Android App Bundle" (recomendado para Play Store)
- Sigue el asistente

### 4. Subir a Google Play Console
1. Ve a [Google Play Console](https://play.google.com/console)
2. Crea una nueva aplicación
3. Sube el archivo `.aab` generado
4. Completa la información requerida
5. Envía para revisión

## Solución de Problemas

### Error: "SDK location not found"
Crea un archivo `android/local.properties`:
\`\`\`
sdk.dir=/ruta/a/tu/Android/Sdk
\`\`\`

### Error de Gradle
\`\`\`bash
cd android
./gradlew clean
cd ..
npx cap sync android
\`\`\`

### La app no se conecta a Supabase
Verifica que las variables de entorno estén configuradas correctamente. Las variables de Supabase deben estar en el código (no en .env) para que funcionen en la exportación estática.

### Los cambios no aparecen en el APK
Asegúrate de usar el comando correcto:
\`\`\`bash
npm run cap:build
\`\`\`

No uses `npm run build` para Android, ya que ese comando es para la versión web.

## Comandos Rápidos

\`\`\`bash
# Para Android
npm run cap:build          # Construir y sincronizar para Android
npx cap open android       # Abrir Android Studio

# Para Web (desarrollo local)
npm run dev                # Servidor de desarrollo

# Para Web (Vercel)
git push                   # Desplegar automáticamente
\`\`\`

## Recursos Adicionales
- [Documentación de Capacitor](https://capacitorjs.com/docs)
- [Guía de Android Studio](https://developer.android.com/studio/intro)
- [Publicar en Google Play](https://developer.android.com/studio/publish)
