# 🔄 Comandos para Sincronizar con v0 y Compilar APK

## 📤 Paso 1: Sincronizar Cambios con v0

Como no tienes Git configurado, debes subir los archivos manualmente a v0:

### Opción A: Subir Archivos Modificados a v0

1. **Abre v0** en tu navegador
2. **Sube estos 3 archivos modificados**:
   - `app/admin/page.tsx`
   - `lib/permissions.ts`
   - `android/app/src/main/AndroidManifest.xml`
3. v0 los analizará y sincronizará automáticamente

### Opción B: Copiar Código desde CAMBIOS_PARA_V0.md

1. Abre `CAMBIOS_PARA_V0.md` en tu proyecto
2. Copia cada sección de código
3. Pégalo en v0 en los archivos correspondientes

---

## 🔨 Paso 2: Compilar la APK

### Comandos en PowerShell (Todo en uno):

```powershell
# Ir a la carpeta del proyecto
cd C:\apk-registro-jornada

# Compilar Next.js
npm run build

# Sincronizar con Capacitor
npm run cap:sync

# Compilar APK
cd android
.\gradlew.bat clean assembleDebug
cd ..

# Verificar que se creó
if (Test-Path "android\app\build\outputs\apk\debug\app-debug.apk") {
    Write-Host "`n✅ APK compilada exitosamente!" -ForegroundColor Green
    Write-Host "📍 Ubicación: $(Resolve-Path android\app\build\outputs\apk\debug\app-debug.apk)" -ForegroundColor Yellow
} else {
    Write-Host "`n❌ Error: No se encontró el APK" -ForegroundColor Red
}
```

### Comandos Paso a Paso:

```powershell
# 1. Ir a la carpeta del proyecto
cd C:\apk-registro-jornada

# 2. Compilar Next.js
npm run build

# 3. Sincronizar con Capacitor
npm run cap:sync

# 4. Compilar APK
cd android
.\gradlew.bat clean assembleDebug
cd ..

# 5. El APK estará en:
# android\app\build\outputs\apk\debug\app-debug.apk
```

---

## 🚀 Script Automático Completo

Copia y pega todo esto en PowerShell:

```powershell
# Sincronizar y Compilar APK
Set-Location C:\apk-registro-jornada

Write-Host "📦 Compilando aplicación Next.js..." -ForegroundColor Cyan
npm run build

Write-Host "🔄 Sincronizando con Capacitor..." -ForegroundColor Cyan
npm run cap:sync

Write-Host "🔨 Compilando APK..." -ForegroundColor Cyan
Set-Location android
.\gradlew.bat clean assembleDebug
Set-Location ..

# Verificar resultado
$apkPath = "android\app\build\outputs\apk\debug\app-debug.apk"
if (Test-Path $apkPath) {
    Write-Host "`n✅ APK compilada exitosamente!" -ForegroundColor Green
    Write-Host "📍 Ubicación: $(Resolve-Path $apkPath)" -ForegroundColor Yellow
    Write-Host "`n📱 Siguiente paso: Transfiere el APK a tu dispositivo e instálalo" -ForegroundColor Cyan
} else {
    Write-Host "`n❌ Error: No se encontró el APK" -ForegroundColor Red
    Write-Host "Revisa los errores anteriores" -ForegroundColor Yellow
}
```

---

## 📋 Resumen de Archivos Modificados

Para sincronizar con v0, sube estos archivos:

1. ✅ `app/admin/page.tsx` - Actualización en tiempo real
2. ✅ `lib/permissions.ts` - Permisos mejorados
3. ✅ `android/app/src/main/AndroidManifest.xml` - Permisos Android

---

## ⚠️ Importante Después de Compilar

1. **Habilitar Realtime en Supabase** (si no lo has hecho):
   ```sql
   ALTER PUBLICATION supabase_realtime ADD TABLE time_records;
   ```

2. **Instalar la APK en tu dispositivo**:
   - Transfiere `app-debug.apk` a tu dispositivo
   - Ábrelo e instálalo

3. **Probar la actualización en tiempo real**:
   - Abre el panel de admin en la app Android
   - Ficha desde la web
   - Verifica que aparece automáticamente sin refrescar

---

## 🔄 Para Futuras Sincronizaciones

**Recomendación**: Configura Git para sincronización automática:

```powershell
# Instalar Git (si no lo tienes)
# Descarga desde: https://git-scm.com/download/win

# Inicializar repositorio
cd C:\apk-registro-jornada
git init
git add .
git commit -m "Initial commit"

# Conectar con GitHub (opcional)
# git remote add origin https://github.com/tu-usuario/tu-repo.git
# git push -u origin main
```

Con Git configurado, v0 puede conectarse automáticamente a tu repositorio.

