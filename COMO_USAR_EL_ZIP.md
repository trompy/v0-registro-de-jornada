# 📦 Cómo Usar el ZIP: android-hour-tracking-app.zip

## ✅ Pasos Rápidos

### Opción 1: Usar el Script Automático (Recomendado)

1. **Coloca el ZIP en la carpeta del proyecto**:
   ```
   C:\apk-registro-jornada\android-hour-tracking-app.zip
   ```

2. **Ejecuta el script en PowerShell**:
   ```powershell
   cd C:\apk-registro-jornada
   .\extraer_y_copiar_desde_zip.ps1
   ```

3. **Si el ZIP está en otra ubicación**, especifica la ruta:
   ```powershell
   .\extraer_y_copiar_desde_zip.ps1 -ZipPath "C:\Users\TuUsuario\Downloads\android-hour-tracking-app.zip"
   ```

---

### Opción 2: Manual (Si prefieres hacerlo tú mismo)

1. **Extrae el ZIP** en una carpeta temporal (ejemplo: `C:\temp\v0-archivos`)

2. **Copia estos archivos** desde el ZIP extraído a tu proyecto:

   | Archivo en el ZIP | Copiar a |
   |-------------------|----------|
   | `lib/fcm-native.ts` | `C:\apk-registro-jornada\lib\fcm-native.ts` |
   | `components/admin/admin-notifications.tsx` | `C:\apk-registro-jornada\components\admin\admin-notifications.tsx` |
   | `components/fcm-native-initializer.tsx` | `C:\apk-registro-jornada\components\fcm-native-initializer.tsx` |
   | `supabase/functions/send-fcm-notification/index.ts` | `C:\apk-registro-jornada\supabase\functions\send-fcm-notification\index.ts` |
   | `components/clock-in-out-card.tsx` | `C:\apk-registro-jornada\components\clock-in-out-card.tsx` |
   | `app/admin/page.tsx` | `C:\apk-registro-jornada\app\admin\page.tsx` |
   | `lib/permissions.ts` | `C:\apk-registro-jornada\lib\permissions.ts` |
   | `android/app/src/main/AndroidManifest.xml` | `C:\apk-registro-jornada\android\app\src\main\AndroidManifest.xml` |

3. **Reemplaza los archivos** si Windows pregunta

---

## 🔍 Verificar Estructura del ZIP

Antes de copiar, puedes verificar qué contiene el ZIP:

```powershell
# Ver contenido del ZIP (sin extraer)
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [System.IO.Compression.ZipFile]::OpenRead("android-hour-tracking-app.zip")
$zip.Entries | Select-Object FullName | Format-Table -AutoSize
$zip.Dispose()
```

---

## ✅ Después de Copiar

Una vez copiados los archivos, avísame y ejecuto:

1. `npm run build` - Compilar Next.js
2. Copiar archivos a Android
3. `gradlew clean assembleDebug` - Compilar APK desde cero

---

## 🆘 Si Hay Problemas

### Problema: "No se puede ejecutar scripts"
**Solución**: Ejecuta en PowerShell:
```powershell
Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser
```

### Problema: "El ZIP tiene una estructura diferente"
**Solución**: 
1. Extrae el ZIP manualmente
2. Revisa qué carpetas tiene
3. Copia los archivos manualmente arrastrándolos

### Problema: "No encuentro algunos archivos en el ZIP"
**Solución**: Es normal. Solo copia los que encuentres. Los que no estén probablemente no fueron modificados en v0.

---

**¿Dónde está el ZIP ahora?** Si me dices la ruta completa, puedo ayudarte a copiarlo automáticamente.

