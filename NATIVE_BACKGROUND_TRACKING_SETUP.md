# Configuración de Rastreo Nativo en Segundo Plano

Este documento explica cómo instalar y configurar el plugin nativo de Capacitor para permitir el fichaje automático en segundo plano, incluso cuando la app está cerrada.

## ¿Por qué es necesario?

Las aplicaciones web no pueden ejecutar JavaScript de forma confiable en segundo plano en dispositivos móviles debido a limitaciones del sistema operativo para ahorrar batería. Para tener fichaje automático verdadero que funcione incluso con la app cerrada, necesitamos usar código nativo de Android.

## Instalación del Plugin

### 1. Instalar el plugin de Background Geolocation

\`\`\`bash
npm install @capacitor-community/background-geolocation
npx cap sync
\`\`\`

### 2. Configurar permisos en Android

El archivo `AndroidManifest.xml` ya está configurado con los permisos necesarios:

\`\`\`xml
 Permisos de ubicación 
<uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />
<uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />
<uses-permission android:name="android.permission.ACCESS_BACKGROUND_LOCATION" />

 Permisos para servicio en segundo plano 
<uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
<uses-permission android:name="android.permission.FOREGROUND_SERVICE_LOCATION" />
<uses-permission android:name="android.permission.WAKE_LOCK" />
\`\`\`

### 3. Sincronizar con Android Studio

\`\`\`bash
npx cap sync android
\`\`\`

### 4. Compilar en Android Studio

1. Abre el proyecto en Android Studio
2. **Build > Clean Project**
3. **Build > Rebuild Project**
4. **Build > Build Bundle(s) / APK(s) > Build APK(s)**

## Cómo Funciona

### Rastreo Nativo vs JavaScript

La aplicación ahora tiene dos modos de rastreo:

#### 1. **Rastreo Nativo** (Recomendado)
- ✅ Funciona incluso con la app cerrada
- ✅ Funciona en segundo plano
- ✅ Usa servicios nativos de Android
- ✅ Más confiable y eficiente
- ⚠️ Requiere instalar el plugin

#### 2. **Rastreo JavaScript** (Fallback)
- ⚠️ Solo funciona con la app abierta
- ⚠️ Se pausa cuando la app está en segundo plano
- ✅ No requiere plugins adicionales
- ✅ Funciona en navegador web

### Detección Automática

La aplicación detecta automáticamente si el plugin nativo está disponible:

1. **Si el plugin está instalado**: Usa rastreo nativo (funciona en segundo plano)
2. **Si el plugin NO está instalado**: Usa rastreo JavaScript (solo cuando app está abierta)

## Verificar que Funciona

### En los Logs de la Consola

Cuando actives el fichaje automático, verás uno de estos mensajes:

**Con plugin nativo:**
\`\`\`
[v0] Intentando iniciar rastreo nativo en segundo plano...
[v0] ✅ Rastreo nativo iniciado exitosamente
[v0] ℹ️ El sistema funcionará en segundo plano incluso con la app cerrada
\`\`\`

**Sin plugin nativo (fallback):**
\`\`\`
[v0] ⚠️ Rastreo nativo no disponible, usando rastreo basado en JavaScript
[v0] ℹ️ Nota: El rastreo JavaScript solo funciona cuando la app está abierta
\`\`\`

### Probar el Rastreo en Segundo Plano

1. Activa el fichaje automático en la app
2. Cierra completamente la app (desliza hacia arriba en recientes)
3. Ve al centro de trabajo en el horario de fichaje
4. Espera 1-2 minutos
5. Abre la app y verifica que se haya fichado automáticamente

## Solución de Problemas

### El plugin no se detecta

**Solución:**
\`\`\`bash
# Reinstalar el plugin
npm uninstall @capacitor-community/background-geolocation
npm install @capacitor-community/background-geolocation
npx cap sync android

# Limpiar y recompilar en Android Studio
Build > Clean Project
Build > Rebuild Project
\`\`\`

### Error "Plugin not implemented"

**Causa:** El plugin no está sincronizado correctamente con Android.

**Solución:**
\`\`\`bash
npx cap sync android
\`\`\`

Luego en Android Studio:
1. File > Invalidate Caches / Restart
2. Selecciona "Invalidate and Restart"
3. Espera a que reinicie
4. Build > Rebuild Project

### Los permisos no se solicitan

**Solución:**
1. Desinstala completamente la app del dispositivo
2. Reinstala el APK nuevo
3. Al activar el fichaje automático, acepta todos los permisos
4. En Configuración del dispositivo > Aplicaciones > Tu App > Permisos:
   - Ubicación: **Permitir siempre**
   - Notificaciones: Activado (opcional)

### El fichaje no ocurre en segundo plano

**Verificar:**
1. ¿El plugin está instalado? (ver logs de consola)
2. ¿Los permisos están en "Permitir siempre"?
3. ¿La app tiene permiso para ejecutar en segundo plano?
4. ¿El ahorro de batería está desactivado para la app?

**Configuración recomendada en Android:**
- Configuración > Aplicaciones > Tu App > Batería: **Sin restricciones**
- Configuración > Aplicaciones > Tu App > Permisos > Ubicación: **Permitir siempre**

## Características del Rastreo Nativo

### Geofencing Automático

El sistema crea automáticamente una "geovalla" (geofence) alrededor de cada centro de trabajo:

- **Radio**: Definido en la configuración del centro (ej: 100 metros)
- **Detección de entrada**: Ficha automáticamente al entrar en el radio
- **Detección de salida**: Ficha automáticamente al salir del radio
- **Verificación de horario**: Solo ficha si es día laboral y hora de trabajo

### Notificaciones

Cuando el rastreo nativo está activo, verás una notificación persistente:

\`\`\`
Fichaje Automático Activo
Rastreando ubicación para fichaje automático
\`\`\`

Esta notificación es **requerida por Android** para servicios en segundo plano y no se puede ocultar.

### Consumo de Batería

El rastreo nativo está optimizado para minimizar el consumo de batería:

- Solo verifica ubicación cuando hay cambios significativos (50+ metros)
- Usa geofencing nativo de Android (muy eficiente)
- Se desactiva automáticamente fuera del horario laboral

## Desinstalar el Plugin

Si decides no usar el rastreo nativo:

\`\`\`bash
npm uninstall @capacitor-community/background-geolocation
npx cap sync android
\`\`\`

La app seguirá funcionando con el rastreo JavaScript (solo cuando está abierta).

## Soporte

Si tienes problemas con la instalación o configuración del plugin:

1. Verifica los logs de la consola en Chrome DevTools (`chrome://inspect`)
2. Revisa los permisos en Configuración de Android
3. Asegúrate de que el plugin esté correctamente instalado con `npm list @capacitor-community/background-geolocation`
