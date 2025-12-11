# 🚀 Inicio Rápido: Configurar Notificaciones Push

## Resumen

Las notificaciones push están **completamente implementadas** en el código, pero falta el archivo `google-services.json` para que funcionen en Android.

---

## ⚡ Opción Rápida (Recomendada)

### Paso 1: Descargar google-services.json

1. Ve a **[Firebase Console](https://console.firebase.google.com/)**
2. Selecciona tu proyecto (o créalo si no existe)
3. Agrega una app Android:
   - Package name: `com.baadudox.registrojornada`
   - Descarga `google-services.json`

### Paso 2: Copiar el archivo

**Opción A: Usando el script automático** (más fácil)
```powershell
# Si el archivo está en Descargas:
.\scripts\copiar-google-services.ps1

# Si está en otra ubicación:
.\scripts\copiar-google-services.ps1 'C:\ruta\completa\google-services.json'
```

**Opción B: Manualmente**
- Copia el archivo descargado a: `android\app\google-services.json`

### Paso 3: Sincronizar y compilar

```bash
npm run cap:sync
```

Luego recompila la APK en Android Studio o con:
```bash
cd android
.\gradlew assembleDebug
```

---

## 📚 Guías Detalladas

- **Guía completa**: `GUIA_DESCARGAR_GOOGLE_SERVICES.md`
- **Estado actual**: `ESTADO_NOTIFICACIONES_PUSH.md`
- **Verificación**: Ejecuta `node scripts/verificar-notificaciones-push.js`

---

## 🛠️ Scripts Disponibles

### Verificar configuración
```bash
node scripts/verificar-notificaciones-push.js
```

### Configurar interactivamente
```powershell
.\scripts\configurar-fcm-android.ps1
```

### Copiar google-services.json
```powershell
.\scripts\copiar-google-services.ps1 [ruta-del-archivo]
```

---

## ✅ Checklist

- [ ] Proyecto Firebase creado o seleccionado
- [ ] App Android agregada en Firebase
- [ ] google-services.json descargado
- [ ] Archivo copiado a `android/app/google-services.json`
- [ ] `npm run cap:sync` ejecutado
- [ ] APK recompilada
- [ ] Notificaciones probadas

---

## 🎯 Después de Configurar

Una vez que tengas `google-services.json` en su lugar:

1. **Sincronizar**: `npm run cap:sync`
2. **Recompilar APK**
3. **Instalar en dispositivo**
4. **Activar notificaciones** desde la app (Tab Ajustes)
5. **Probar** enviando una notificación desde Firebase Console

---

## ❓ ¿Necesitas Ayuda?

- Lee `GUIA_DESCARGAR_GOOGLE_SERVICES.md` para instrucciones paso a paso
- Ejecuta `node scripts/verificar-notificaciones-push.js` para verificar el estado
- Revisa `ESTADO_NOTIFICACIONES_PUSH.md` para el estado completo

---

**¡Listo!** Una vez configurado, las notificaciones push funcionarán incluso cuando la app esté cerrada. 🎉

