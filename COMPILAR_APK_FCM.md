# 🔨 Compilar APK con Notificaciones Push

## 📋 Pasos para Recompilar la APK

### Paso 1: Sincronizar con Capacitor

Antes de compilar, asegúrate de sincronizar los cambios:

```bash
npm run cap:sync
```

O si prefieres hacerlo paso a paso:

```bash
# 1. Compilar el proyecto Next.js
npm run build

# 2. Sincronizar con Android
npm run cap:sync
```

---

## 🔨 Opción 1: Compilar desde Terminal (Rápido)

### Compilar APK Debug

```bash
cd android
.\gradlew assembleDebug
```

El APK se generará en:
```
android\app\build\outputs\apk\debug\app-debug.apk
```

### Compilar APK Release (Firmado)

```bash
cd android
.\gradlew assembleRelease
```

El APK se generará en:
```
android\app\build\outputs\apk\release\app-release.apk
```

**Nota**: Para release necesitas configurar la firma. Ver sección "Firmar APK" más abajo.

---

## 🔨 Opción 2: Compilar desde Android Studio (Recomendado)

### Abrir el proyecto

```bash
npm run cap:open:android
```

O manualmente:
1. Abre Android Studio
2. File → Open
3. Selecciona la carpeta `android`

### Compilar APK

1. En Android Studio, ve a: **Build** → **Build Bundle(s) / APK(s)** → **Build APK(s)**
2. Espera a que termine la compilación
3. Cuando termine, haz clic en **"locate"** para ver el APK

El APK se generará en:
```
android\app\build\outputs\apk\debug\app-debug.apk
```

---

## 🔨 Opción 3: Script Completo (Todo en uno)

Crea un script `compilar-apk.ps1`:

```powershell
# Compilar APK con FCM
Write-Host "Compilando APK..." -ForegroundColor Cyan

# 1. Verificar google-services.json
$googleServices = "android\app\google-services.json"
if (-not (Test-Path $googleServices)) {
    Write-Host "ERROR: google-services.json no encontrado!" -ForegroundColor Red
    Write-Host "Por favor, descarga y copia el archivo primero." -ForegroundColor Yellow
    exit 1
}

# 2. Compilar Next.js
Write-Host "Compilando Next.js..." -ForegroundColor Yellow
npm run build
if ($LASTEXITCODE -ne 0) {
    Write-Host "ERROR al compilar Next.js" -ForegroundColor Red
    exit 1
}

# 3. Sincronizar Capacitor
Write-Host "Sincronizando Capacitor..." -ForegroundColor Yellow
npm run cap:sync
if ($LASTEXITCODE -ne 0) {
    Write-Host "ERROR al sincronizar Capacitor" -ForegroundColor Red
    exit 1
}

# 4. Compilar APK
Write-Host "Compilando APK..." -ForegroundColor Yellow
cd android
.\gradlew assembleDebug
if ($LASTEXITCODE -ne 0) {
    Write-Host "ERROR al compilar APK" -ForegroundColor Red
    cd ..
    exit 1
}

cd ..

# 5. Mostrar ubicación del APK
$apkPath = "android\app\build\outputs\apk\debug\app-debug.apk"
if (Test-Path $apkPath) {
    Write-Host ""
    Write-Host "APK compilado exitosamente!" -ForegroundColor Green
    Write-Host "Ubicacion: $((Resolve-Path $apkPath).Path)" -ForegroundColor Cyan
} else {
    Write-Host "ERROR: APK no encontrado" -ForegroundColor Red
}
```

Ejecuta:
```powershell
.\compilar-apk.ps1
```

---

## 📦 Ubicación de los APKs Generados

### APK Debug
```
android\app\build\outputs\apk\debug\app-debug.apk
```

### APK Release
```
android\app\build\outputs\apk\release\app-release.apk
```

### Bundle (AAB) - Para Google Play
```
android\app\build\outputs\bundle\release\app-release.aab
```

---

## 🔐 Firmar APK para Release

### 1. Generar Keystore

```bash
cd android\app
keytool -genkey -v -keystore registro-jornada.keystore -alias registro-jornada -keyalg RSA -keysize 2048 -validity 10000
```

Guarda la contraseña y los datos que te pida.

### 2. Crear archivo key.properties

Crea `android\key.properties`:

```properties
storePassword=tu_contraseña_keystore
keyPassword=tu_contraseña_key
keyAlias=registro-jornada
storeFile=../app/registro-jornada.keystore
```

### 3. Configurar build.gradle

Agrega al inicio de `android/app/build.gradle`:

```gradle
def keystorePropertiesFile = rootProject.file("key.properties")
def keystoreProperties = new Properties()
if (keystorePropertiesFile.exists()) {
    keystoreProperties.load(new FileInputStream(keystorePropertiesFile))
}
```

Y en la sección `android`:

```gradle
signingConfigs {
    release {
        if (keystorePropertiesFile.exists()) {
            keyAlias keystoreProperties['keyAlias']
            keyPassword keystoreProperties['keyPassword']
            storeFile file(keystoreProperties['storeFile'])
            storePassword keystoreProperties['storePassword']
        }
    }
}
buildTypes {
    release {
        signingConfig signingConfigs.release
        minifyEnabled false
        proguardFiles getDefaultProguardFile('proguard-android.txt'), 'proguard-rules.pro'
    }
}
```

### 4. Compilar APK Firmado

```bash
cd android
.\gradlew assembleRelease
```

---

## ✅ Verificar que FCM está Incluido

Después de compilar, verifica que el APK incluye FCM:

```bash
# Verificar que google-services.json está en el APK
# (Requiere Android SDK tools)
aapt dump badging android\app\build\outputs\apk\debug\app-debug.apk | findstr "package"
```

O simplemente instala el APK y verifica en la app:
1. Abre la app
2. Ve a Ajustes
3. Deberías ver "Notificaciones Push (Android)"
4. Activa las notificaciones
5. Verifica que funcione

---

## 🚀 Comandos Rápidos (Resumen)

### Compilación Rápida Debug
```bash
npm run build && npm run cap:sync && cd android && .\gradlew assembleDebug && cd ..
```

### Compilación Completa
```bash
npm run build
npm run cap:sync
cd android
.\gradlew clean
.\gradlew assembleDebug
cd ..
```

### Limpiar y Recompilar
```bash
cd android
.\gradlew clean
.\gradlew assembleDebug
cd ..
```

---

## 🐛 Solución de Problemas

### Error: "google-services.json not found"
**Solución**: Asegúrate de haber copiado el archivo a `android/app/google-services.json`

### Error: "Task 'assembleDebug' not found"
**Solución**: 
```bash
cd android
.\gradlew tasks
```

### Error: "Gradle sync failed"
**Solución**:
```bash
cd android
.\gradlew clean
.\gradlew --refresh-dependencies
```

### Error: "Build failed"
**Solución**:
1. Limpia el proyecto: `.\gradlew clean`
2. Sincroniza: `npm run cap:sync`
3. Intenta de nuevo: `.\gradlew assembleDebug`

---

## 📱 Instalar APK en Dispositivo

### Opción 1: ADB (Android Debug Bridge)

```bash
# Conectar dispositivo por USB (con depuración USB activada)
adb devices

# Instalar APK
adb install android\app\build\outputs\apk\debug\app-debug.apk
```

### Opción 2: Transferir Manualmente

1. Copia el APK al dispositivo (USB, email, etc.)
2. Abre el archivo en el dispositivo
3. Permite "Instalar desde fuentes desconocidas" si se solicita
4. Instala la app

---

## ✅ Checklist de Compilación

- [ ] `google-services.json` está en `android/app/`
- [ ] `npm run build` ejecutado exitosamente
- [ ] `npm run cap:sync` ejecutado exitosamente
- [ ] APK compilado sin errores
- [ ] APK instalado en dispositivo
- [ ] Notificaciones push activadas en la app
- [ ] Notificación de prueba recibida

---

## 🎯 Próximos Pasos Después de Compilar

1. **Instalar APK** en tu dispositivo Android
2. **Abrir la app**
3. **Ir a Ajustes** → Activar notificaciones push
4. **Probar notificación** desde Firebase Console
5. **Verificar** que la notificación llegue incluso con la app cerrada

---

¡Listo! Tu APK con notificaciones push está compilada. 🎉






