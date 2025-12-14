# Configuración de APK Android como WebView

Esta guía explica cómo configurar la aplicación Android para que funcione como un WebView que apunta directamente a la URL de tu aplicación web desplegada.

## ¿Qué es esto?

La aplicación Android ahora funciona como un **wrapper WebView** que carga tu aplicación web directamente desde su URL de despliegue (por ejemplo, Vercel, Netlify, etc.). Esto significa que:

- ✅ La APK es básicamente un navegador que apunta a tu web
- ✅ Las actualizaciones de la web se reflejan automáticamente sin necesidad de actualizar el APK
- ✅ Mantiene acceso a funcionalidades nativas (GPS, notificaciones, etc.)
- ✅ Funciona con todas las funcionalidades de tu aplicación web

## Configuración

### Paso 1: Configurar la URL de tu aplicación web

Edita el archivo `capacitor.config.ts` y reemplaza la URL en la propiedad `server.url`:

```typescript
server: {
  url: "https://tu-app.vercel.app", // ← Reemplaza con tu URL real
  androidScheme: "https",
  // ...
}
```

**Opciones para configurar la URL:**

#### Opción A: Editar directamente en `capacitor.config.ts`
```typescript
url: "https://tu-dominio.com",
```

#### Opción B: Usar variable de entorno
1. Crea un archivo `.env.local` en la raíz del proyecto:
```env
CAPACITOR_SERVER_URL=https://tu-app.vercel.app
```

2. El código ya está configurado para leer esta variable automáticamente.

### Paso 2: Sincronizar cambios con Android

Después de cambiar la URL, sincroniza los cambios:

```bash
npx cap sync android
```

### Paso 3: Compilar el APK

```bash
# Opción 1: Desde la línea de comandos
cd android
./gradlew assembleDebug

# Opción 2: Abrir en Android Studio
npx cap open android
# Luego: Build > Build Bundle(s) / APK(s) > Build APK(s)
```

## Verificación

Para verificar que la configuración es correcta:

1. **Verifica el archivo de configuración de Capacitor en Android:**
   - Abre: `android/app/src/main/assets/capacitor.config.json`
   - Debe contener la URL que configuraste en `server.url`

2. **Prueba la aplicación:**
   - Instala el APK en un dispositivo o emulador
   - La aplicación debe cargar directamente desde la URL configurada

## Dominios permitidos

La configuración actual permite navegar a:
- `*.vercel.app` (Vercel)
- `*.supabase.co` (Supabase)
- `unpkg.com` (CDN)
- `*.openstreetmap.org` (Mapas)

Si necesitas agregar más dominios, edita `capacitor.config.ts` en la propiedad `server.allowNavigation`.

## Solución de problemas

### La app no carga la URL

1. Verifica que la URL sea correcta y accesible desde un navegador
2. Verifica que uses HTTPS (HTTP solo funciona en desarrollo)
3. Revisa los logs de Android:
   ```bash
   adb logcat | grep -i capacitor
   ```

### Errores de CORS o conexión

1. Asegúrate de que tu aplicación web permita ser embebida en WebView
2. Verifica que el dominio esté en `allowNavigation` en `capacitor.config.ts`
3. Revisa `network_security_config.xml` para permisos de red

### La app carga pero no funcionan las funcionalidades nativas

- Las funcionalidades nativas (GPS, notificaciones) deberían funcionar automáticamente
- Si no funcionan, verifica que los plugins de Capacitor estén instalados:
  ```bash
  npm install @capacitor/geolocation @capacitor/push-notifications
  ```

## Ventajas de este enfoque

1. **Actualizaciones instantáneas**: Los cambios en la web se reflejan inmediatamente sin actualizar el APK
2. **Mantenimiento simplificado**: Solo mantienes una versión de código (la web)
3. **Funcionalidades nativas**: Mantiene acceso a GPS, notificaciones, etc.
4. **Despliegue flexible**: Puedes cambiar la URL apuntando a diferentes entornos (dev, staging, prod)

## Notas importantes

- ⚠️ La aplicación requiere conexión a internet para funcionar
- ⚠️ Si cambias la URL, debes ejecutar `npx cap sync android` antes de compilar
- ⚠️ Para producción, asegúrate de usar HTTPS
- ⚠️ El `webDir: "out"` se mantiene pero no se usa cuando `server.url` está configurado









