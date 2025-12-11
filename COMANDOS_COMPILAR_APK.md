# 🔨 Comandos para Compilar APK

## ⚡ Comando Rápido (Todo en uno)

### Opción 1: Script Automático (Recomendado)
```powershell
.\scripts\compilar-apk.ps1
```

### Opción 2: Compilación Manual Rápida
```bash
npm run build
npm run cap:sync
cd android
.\gradlew assembleDebug
cd ..
```

---

## 📋 Compilación Paso a Paso

### 1. Compilar Next.js
```bash
npm run build
```

### 2. Sincronizar con Capacitor
```bash
npm run cap:sync
```

### 3. Compilar APK Debug
```bash
cd android
.\gradlew assembleDebug
cd ..
```

### 4. Compilar APK Release (Firmado)
```bash
cd android
.\gradlew assembleRelease
cd ..
```

---

## 🎯 Ubicación del APK Generado

### APK Debug
```
android\app\build\outputs\apk\debug\app-debug.apk
```

### APK Release
```
android\app\build\outputs\apk\release\app-release.apk
```

---

## 🚀 Comandos Útiles

### Limpiar y Recompilar
```bash
cd android
.\gradlew clean
.\gradlew assembleDebug
cd ..
```

### Ver todas las tareas disponibles
```bash
cd android
.\gradlew tasks
cd ..
```

### Compilar solo si hay cambios
```bash
cd android
.\gradlew assembleDebug --rerun-tasks
cd ..
```

---

## 📱 Instalar APK en Dispositivo

### Con ADB (Android Debug Bridge)
```bash
adb install android\app\build\outputs\apk\debug\app-debug.apk
```

### Verificar dispositivos conectados
```bash
adb devices
```

---

## ✅ Checklist Antes de Compilar

- [ ] `google-services.json` está en `android/app/`
- [ ] Variables de entorno configuradas (si es necesario)
- [ ] Dependencias instaladas: `npm install`
- [ ] Proyecto sincronizado: `npm run cap:sync`

---

## 🐛 Solución de Problemas

### Error: "google-services.json not found"
```bash
# Verificar que existe
Test-Path android\app\google-services.json

# Si no existe, copiarlo primero
.\scripts\copiar-google-services.ps1
```

### Error: "Gradle sync failed"
```bash
cd android
.\gradlew clean
.\gradlew --refresh-dependencies
cd ..
```

### Error: "Build failed"
```bash
# Limpiar todo
cd android
.\gradlew clean
cd ..

# Recompilar Next.js
npm run build

# Sincronizar
npm run cap:sync

# Compilar de nuevo
cd android
.\gradlew assembleDebug
cd ..
```

---

## 📚 Más Información

- **Guía completa**: `COMPILAR_APK_FCM.md`
- **Verificar estado**: `node scripts/verificar-notificaciones-push.js`

---

**¡Listo!** Con estos comandos puedes compilar tu APK con notificaciones push. 🎉






