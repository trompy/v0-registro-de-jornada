# 📱 Guía: Abrir Proyecto en Android Studio

## 🚀 Paso 1: Abrir el Proyecto

1. **Abre Android Studio**
2. **File → Open** (o **Open an Existing Project**)
3. **Selecciona la carpeta**: `C:\apk-registro-jornada\android`
4. **Espera** a que Android Studio sincronice el proyecto (Gradle Sync)

---

## ✅ Paso 2: Verificaciones Iniciales

### 2.1 Gradle Sync
- Debe completarse **sin errores**
- Si hay errores, haz clic en **"Sync Now"** o **File → Sync Project with Gradle Files**

### 2.2 Verificar `google-services.json`
- En el panel izquierdo, navega a: `app → google-services.json`
- **Debe existir** este archivo (crítico para notificaciones)
- Si **NO existe**, las notificaciones push no funcionarán

### 2.3 Verificar Estructura del Proyecto
Deberías ver:
```
android/
├── app/
│   ├── google-services.json ✅ (DEBE EXISTIR)
│   ├── build.gradle
│   └── src/main/
│       ├── AndroidManifest.xml
│       └── java/com/example/app/
└── build.gradle
```

---

## 🔍 Paso 3: Verificar Configuración de Notificaciones

### 3.1 Verificar AndroidManifest.xml
- Abre: `app/src/main/AndroidManifest.xml`
- **Debe contener** estos permisos:
  ```xml
  <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
  <uses-permission android:name="android.permission.WAKE_LOCK" />
  ```

### 3.2 Verificar build.gradle
- Abre: `app/build.gradle`
- **Debe tener** al final:
  ```gradle
  apply plugin: 'com.google.gms.google-services'
  ```
- Y en las dependencias:
  ```gradle
  implementation platform('com.google.firebase:firebase-bom:32.7.0')
  implementation 'com.google.firebase:firebase-messaging'
  ```

---

## 🛠️ Paso 4: Compilar desde Android Studio

### Opción A: Compilar APK Debug
1. **Build → Make Project** (o `Ctrl+F9`)
2. Espera a que termine la compilación
3. El APK estará en: `app/build/outputs/apk/debug/app-debug.apk`

### Opción B: Ejecutar en Dispositivo/Emulador
1. **Conecta tu dispositivo Android** (con USB debugging activado)
   - O abre un **emulador Android**
2. **Run → Run 'app'** (o `Shift+F10`)
3. La app se instalará y ejecutará automáticamente

---

## ⚠️ Problemas Comunes y Soluciones

### Problema 1: "Gradle Sync Failed"
**Solución:**
1. **File → Invalidate Caches / Restart**
2. Selecciona **"Invalidate and Restart"**
3. Espera a que se reinicie y sincronice

### Problema 2: "google-services.json not found"
**Solución:**
1. Verifica que el archivo existe en `app/google-services.json`
2. Si no existe, descárgalo desde Firebase Console
3. Cópialo a `android/app/google-services.json`
4. **Sync Project with Gradle Files**

### Problema 3: "Plugin with id 'com.google.gms.google-services' not found"
**Solución:**
1. Abre `android/build.gradle` (raíz)
2. Verifica que tiene:
   ```gradle
   classpath 'com.google.gms:google-services:4.4.0'
   ```
3. **Sync Project with Gradle Files**

### Problema 4: Errores de compilación
**Solución:**
1. **Build → Clean Project**
2. **Build → Rebuild Project**
3. Si persiste, **File → Invalidate Caches / Restart**

---

## 📋 Checklist Antes de Compilar

- [ ] Gradle Sync completado sin errores
- [ ] `google-services.json` existe en `app/`
- [ ] Permisos de notificaciones en `AndroidManifest.xml`
- [ ] Plugin de Google Services aplicado en `app/build.gradle`
- [ ] Dependencias de Firebase configuradas

---

## 🎯 Pasos Recomendados en Android Studio

1. **Abre el proyecto** → `C:\apk-registro-jornada\android`
2. **Espera Gradle Sync** (puede tardar 1-2 minutos la primera vez)
3. **Verifica** que no hay errores en la barra inferior
4. **Build → Clean Project**
5. **Build → Rebuild Project**
6. **Run → Run 'app'** (si tienes dispositivo conectado)
   - O **Build → Build Bundle(s) / APK(s) → Build APK(s)**

---

## 📱 Probar Notificaciones en Android

Una vez que la app esté instalada:

1. **Abre la app** en tu dispositivo
2. **Inicia sesión**
3. Ve a **"Ajustes"** (en el panel de empleado o admin)
4. Busca la sección **"Notificaciones Push"**
5. Haz clic en **"Activar Notificaciones Ahora"**
6. **Concede permisos** cuando se soliciten
7. Deberías ver: **"Dispositivo registrado correctamente"**

---

## 🔧 Comandos Útiles en Android Studio

- **Sync Project**: `Ctrl+Alt+Y` o **File → Sync Project with Gradle Files**
- **Make Project**: `Ctrl+F9` o **Build → Make Project**
- **Run App**: `Shift+F10` o **Run → Run 'app'**
- **Clean Project**: **Build → Clean Project**
- **Rebuild Project**: **Build → Rebuild Project**

---

## 📝 Notas Importantes

- **No modifiques** archivos generados automáticamente por Capacitor
- Si cambias código en `lib/` o `components/`, ejecuta `npm run cap:sync` desde la terminal antes de compilar
- El proyecto usa **Java 17** (verifica en **File → Project Structure → SDK Location**)

---

## ✅ Estado Actual del Proyecto

- ✅ **google-services.json**: Presente
- ✅ **Permisos**: Configurados en AndroidManifest.xml
- ✅ **Plugin Google Services**: Configurado
- ✅ **Dependencias Firebase**: Instaladas
- ✅ **Plugin Push Notifications**: Instalado y sincronizado

**Todo está listo para compilar y probar notificaciones en Android!** 🎉

















