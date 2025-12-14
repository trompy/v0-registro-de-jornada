# 📱 Cómo Ver Logs de Android (Logcat)

## 🔧 Opción 1: Instalar ADB (Recomendado)

### Windows:

1. **Descargar Android Platform Tools:**
   - Ve a: https://developer.android.com/tools/releases/platform-tools
   - Descarga "SDK Platform-Tools for Windows"
   - O usa Chocolatey: `choco install adb`

2. **Agregar ADB al PATH:**
   - Extrae el ZIP descargado
   - Copia la ruta (ej: `C:\platform-tools`)
   - Agrega al PATH de Windows:
     - Busca "Variables de entorno" en Windows
     - Edita "Path" en Variables del sistema
     - Agrega la carpeta `platform-tools`

3. **Verificar instalación:**
   ```powershell
   adb version
   ```

### Conectar tu dispositivo:

1. **Habilitar Opciones de Desarrollador:**
   - Ve a Configuración → Acerca del teléfono
   - Toca 7 veces en "Número de compilación"

2. **Habilitar Depuración USB:**
   - Ve a Configuración → Opciones de desarrollador
   - Activa "Depuración USB"

3. **Conectar dispositivo:**
   ```powershell
   adb devices
   ```
   Deberías ver tu dispositivo listado

## 📋 Comandos para Ver Logs

### Ver todos los logs de nuestra app:
```powershell
adb logcat | Select-String "v0"
```

### Ver solo logs importantes (filtrado):
```powershell
adb logcat *:S ReactNativeJS:V chromium:V | Select-String "v0|supabase|auth|session"
```

### Guardar logs en archivo:
```powershell
adb logcat > logcat.txt
```

### Limpiar logs y ver solo nuevos:
```powershell
adb logcat -c
adb logcat | Select-String "v0"
```

### Ver logs en tiempo real filtrados:
```powershell
adb logcat -s ReactNativeJS:* chromium:* | Select-String -Pattern "v0|supabase|localStorage|auth"
```

## 🎯 Opción 2: Android Studio

Si tienes Android Studio instalado:

1. Abre Android Studio
2. Conecta tu dispositivo
3. Ve a **View → Tool Windows → Logcat**
4. Filtra por: `v0` o `ReactNativeJS`

## 🌐 Opción 3: Chrome DevTools (Solo WebView)

Si la app está en modo debug:

1. Abre Chrome en tu PC
2. Ve a: `chrome://inspect`
3. Busca tu dispositivo y haz clic en "inspect"
4. Ve a la pestaña "Console" para ver logs

## 📊 Logs Importantes a Buscar

Cuando pruebes el login, busca estos mensajes:

### Durante el login:
- `[v0] Estableciendo sesión explícitamente en Android...`
- `[v0] ✅ Sesión establecida explícitamente`
- `[v0] ✅ Guardado en localStorage: sb-...-auth-token`

### Después de redirección:
- `[v0] ⏳ ADMIN/EMPLOYEE: Login reciente detectado...`
- `[v0] ADMIN/EMPLOYEE: Sesión disponible: ✅ o ❌`
- `[v0] 📖 Leyendo de localStorage: sb-...-auth-token`
- `[v0] ✅ ADMIN/EMPLOYEE: Usuario encontrado`

### Si hay errores:
- `[v0] ❌ Error: Sesión no disponible`
- `[v0] ⚠️ No hay sesión, intentando recuperar...`

## 🚀 Script Rápido

He creado un script `ver-logs.ps1` que puedes ejecutar directamente.



