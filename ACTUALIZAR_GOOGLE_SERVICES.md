# Guía: Actualizar google-services.json para Notificaciones Push

## 🔍 Problema Actual

El archivo `google-services.json` tiene el package name `com.baadudox.registrojornada`, pero tu aplicación usa `com.miempresa.fichaje`. Esto impide que las notificaciones push funcionen.

## ✅ Solución: Agregar Nueva App Android en Firebase

### Paso 1: Acceder a Firebase Console

1. Ve a [Firebase Console](https://console.firebase.google.com/)
2. Selecciona tu proyecto: **registro-jornada-f61b4**
   - Project ID: `registro-jornada-f61b4`
   - Project Number: `394105544855`

### Paso 2: Agregar Aplicación Android

1. En el dashboard del proyecto, haz clic en el ícono de **Android** (🟢)
2. O ve a: **Project Settings** → **Your apps** → **Add app** → Selecciona **Android**

### Paso 3: Registrar la App con el Package Name Correcto

1. **Android package name**: Ingresa `com.miempresa.fichaje`
   - ⚠️ **IMPORTANTE**: Debe coincidir exactamente con el `applicationId` en `android/app/build.gradle`
   
2. **App nickname (opcional)**: "Registro de Jornada Android" o el nombre que prefieras

3. **Debug signing certificate SHA-1 (opcional)**: Puedes dejarlo vacío por ahora
   - Solo necesario si usas Google Sign-In o Dynamic Links

4. Haz clic en **"Register app"**

### Paso 4: Descargar google-services.json

1. Firebase te mostrará el archivo `google-services.json`
2. Haz clic en **"Download google-services.json"**
3. **Reemplaza** el archivo existente en:
   ```
   android/app/google-services.json
   ```

### Paso 5: Verificar el Archivo

Abre el nuevo `google-services.json` y verifica que contenga:

```json
{
  "client": [
    {
      "client_info": {
        "android_client_info": {
          "package_name": "com.miempresa.fichaje"  // ← Debe ser este
        }
      }
    }
  ]
}
```

### Paso 6: Recompilar el APK

Después de reemplazar el archivo, recompila el APK:

```bash
cd android
.\gradlew.bat clean assembleDebug
```

## 🔄 Alternativa: Usar el Package Name Existente

Si prefieres mantener el `google-services.json` actual, puedes cambiar el `applicationId` del proyecto:

### Opción B: Cambiar applicationId

1. Edita `android/app/build.gradle`:
   ```gradle
   defaultConfig {
       applicationId "com.baadudox.registrojornada"  // ← Cambiar a este
       // ... resto de la configuración
   }
   ```

2. También actualiza `capacitor.config.ts`:
   ```typescript
   const config: CapacitorConfig = {
     appId: "com.baadudox.registrojornada",  // ← Cambiar a este
     // ...
   }
   ```

3. Recompila el APK

⚠️ **Nota**: Si cambias el `applicationId`, los usuarios tendrán que desinstalar la versión anterior antes de instalar la nueva.

## ✅ Verificación

Después de actualizar `google-services.json` y recompilar:

1. El build debería completarse sin warnings sobre Google Services
2. Las notificaciones push deberían funcionar
3. Puedes verificar en los logs de Android Studio que Firebase se inicializa correctamente

## 📝 Notas Adicionales

- El archivo `google-services.json` debe estar en `android/app/`
- No subas este archivo a Git si contiene información sensible (aunque generalmente es seguro)
- Si tienes múltiples variantes de build (debug/release), el mismo archivo funciona para ambas

## 🆘 Solución de Problemas

### Error: "No matching client found"
- Verifica que el `package_name` en `google-services.json` coincida exactamente con `applicationId`
- Recompila después de cambiar el archivo

### Notificaciones no funcionan
- Verifica que Cloud Messaging esté habilitado en Firebase Console
- Asegúrate de tener las variables de entorno de Firebase configuradas
- Verifica los permisos de notificaciones en el dispositivo



