# 📥 Guía: Descargar y Configurar google-services.json

## Información del Proyecto

- **Package Name**: `com.baadudox.registrojornada`
- **Project ID**: `registro-jornada-f61b4` (según documentación)
- **Ubicación del archivo**: `android/app/google-services.json`

---

## 📋 Pasos para Descargar google-services.json

### Paso 1: Acceder a Firebase Console

1. Abre tu navegador y ve a: **[Firebase Console](https://console.firebase.google.com/)**
2. Inicia sesión con tu cuenta de Google
3. Selecciona el proyecto: **registro-jornada-f61b4** (o crea uno nuevo si no existe)

### Paso 2: Verificar/Crear App Android

#### Si ya tienes una app Android registrada:
1. En el dashboard, haz clic en el ícono de **Android** (🟢)
2. Si ya está registrada, ve al **Paso 3**

#### Si NO tienes una app Android registrada:
1. En el dashboard, haz clic en **"Agregar app"** o el ícono **"+"**
2. Selecciona **Android** (ícono 🟢)
3. Completa el formulario:
   - **Nombre del paquete Android**: `com.baadudox.registrojornada`
   - **Apodo de la app** (opcional): `Registro de Jornada`
   - **Certificado de firma SHA-1** (opcional, déjalo vacío por ahora)
4. Haz clic en **"Registrar app"**

### Paso 3: Descargar google-services.json

1. Firebase te mostrará una página con instrucciones
2. Haz clic en el botón **"Descargar google-services.json"**
3. El archivo se descargará automáticamente a tu carpeta de descargas

### Paso 4: Copiar el archivo a la ubicación correcta

1. **Ubicación del archivo descargado**: 
   - Normalmente está en: `C:\Users\TuUsuario\Downloads\google-services.json`

2. **Ubicación destino**:
   - `C:\apk-registro-jornada\android\app\google-services.json`

3. **Copiar el archivo**:
   - Abre el Explorador de Archivos
   - Ve a tu carpeta de descargas
   - Copia `google-services.json`
   - Navega a `C:\apk-registro-jornada\android\app\`
   - Pega el archivo ahí

**O usa PowerShell**:
```powershell
# Desde la carpeta del proyecto
Copy-Item "$env:USERPROFILE\Downloads\google-services.json" -Destination "android\app\google-services.json"
```

### Paso 5: Verificar que el archivo esté en el lugar correcto

Ejecuta el script de verificación:
```bash
node scripts/verificar-notificaciones-push.js
```

Deberías ver:
```
✅ google-services.json existe
✅ google-services.json válido (Project ID: registro-jornada-f61b4)
```

### Paso 6: Sincronizar con Capacitor

```bash
npm run cap:sync
```

Esto sincronizará los cambios con el proyecto Android.

---

## 🔍 Verificación Manual

### Verificar que el archivo existe:
```powershell
Test-Path "android\app\google-services.json"
```
Debería devolver: `True`

### Verificar contenido del archivo:
```powershell
Get-Content "android\app\google-services.json" | ConvertFrom-Json | Select-Object -ExpandProperty project_info | Select-Object project_id
```
Debería mostrar: `registro-jornada-f61b4`

---

## ⚠️ Si el Proyecto Firebase NO Existe

Si no tienes un proyecto Firebase, créalo primero:

### Crear Nuevo Proyecto Firebase:

1. Ve a [Firebase Console](https://console.firebase.google.com/)
2. Haz clic en **"Agregar proyecto"** o **"Crear proyecto"**
3. Nombre del proyecto: `registro-jornada` (o el que prefieras)
4. Desactiva Google Analytics (opcional, no es necesario)
5. Haz clic en **"Crear proyecto"**
6. Espera a que se cree (puede tardar unos segundos)
7. Una vez creado, sigue los pasos desde el **Paso 2** arriba

---

## 🎯 Después de Configurar

Una vez que tengas el archivo en su lugar:

1. **Sincronizar**:
   ```bash
   npm run cap:sync
   ```

2. **Abrir en Android Studio** (opcional):
   ```bash
   npm run cap:open:android
   ```

3. **Recompilar la APK**:
   - En Android Studio: Build → Build Bundle(s) / APK(s) → Build APK(s)
   - O desde terminal: `cd android && .\gradlew assembleDebug`

4. **Probar notificaciones**:
   - Instala el APK en tu dispositivo
   - Abre la app
   - Ve a Ajustes → Activa notificaciones push
   - Prueba enviando una notificación desde Firebase Console

---

## ❓ Solución de Problemas

### Error: "No puedo encontrar el proyecto"
- Verifica que estés usando la cuenta de Google correcta
- Verifica que el proyecto exista en Firebase Console
- Si no existe, créalo siguiendo los pasos en "Si el Proyecto Firebase NO Existe"

### Error: "El archivo no se descarga"
- Intenta con otro navegador
- Verifica que no haya bloqueadores de descargas
- Intenta registrando la app Android de nuevo

### Error: "google-services.json no válido"
- Verifica que el package name sea exactamente: `com.baadudox.registrojornada`
- Descarga el archivo nuevamente desde Firebase Console
- Verifica que el archivo no esté corrupto

### Error después de copiar: "Plugin not applied"
- Ejecuta `npm run cap:sync`
- Verifica que el archivo esté en `android/app/google-services.json` (no en otra ubicación)
- Recompila el proyecto

---

## ✅ Checklist Final

- [ ] Proyecto Firebase existe o fue creado
- [ ] App Android registrada en Firebase
- [ ] google-services.json descargado
- [ ] Archivo copiado a `android/app/google-services.json`
- [ ] Script de verificación pasa sin errores
- [ ] `npm run cap:sync` ejecutado exitosamente
- [ ] APK recompilada
- [ ] Notificaciones probadas en dispositivo

---

## 📞 ¿Necesitas Ayuda?

Si tienes problemas, verifica:
1. El package name es exactamente: `com.baadudox.registrojornada`
2. El archivo está en la ubicación correcta: `android/app/google-services.json`
3. Has ejecutado `npm run cap:sync` después de copiar el archivo
4. Has recompilado la APK después de sincronizar

