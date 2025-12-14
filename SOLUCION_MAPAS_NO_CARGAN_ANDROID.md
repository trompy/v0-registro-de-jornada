# 🔧 Solución: Mapas No Cargan en Android

## 🔍 Diagnóstico del Problema

Si los mapas no cargan en Android al crear un centro de trabajo, sigue estos pasos:

### 1. Verificar Conexión a Internet

El mapa necesita descargar MapLibre desde internet:
- ✅ Verifica que el dispositivo tenga WiFi o datos móviles activos
- ✅ Abre un navegador en el dispositivo y verifica que puedes acceder a internet
- ✅ Intenta acceder a: https://unpkg.com/maplibre-gl@3.6.2/dist/maplibre-gl.js

### 2. Verificar Permisos de Red

En Android:
1. Ve a **Configuración** → **Apps** → **Registro de Jornada**
2. Verifica que **Permisos** incluye acceso a internet
3. Si no está, actívalo manualmente

### 3. Verificar que el Tab "Mapa" Está Activo

El mapa solo carga cuando el tab está visible:
- ✅ Haz clic en el tab **"Mapa"** (no solo en el formulario)
- ✅ Espera 3-5 segundos para que cargue
- ✅ Si muestra "Cargando mapa...", espera un poco más

### 4. Revisar Información de Debug

El componente muestra información de debug:
- ✅ Busca el mensaje "Debug Info" en la pantalla
- ✅ Revisa los mensajes para ver en qué paso falla
- ✅ Los mensajes muestran el progreso de carga

## 🛠️ Soluciones

### Solución 1: Recargar el Mapa

Si el mapa no carga:
1. Haz clic en **"Recargar Mapa"** (si aparece el botón)
2. O cambia a otro tab y vuelve al tab "Mapa"
3. O cierra y vuelve a abrir el formulario

### Solución 2: Verificar Logs en Android

Conecta el dispositivo y ejecuta:
```powershell
adb logcat | Select-String -Pattern "MapLibre|map|location"
```

Busca mensajes como:
- `[MapLibre] Iniciando carga de MapLibre`
- `[MapLibre] Script onload ejecutado`
- `[MapLibre] ERROR al cargar script`

### Solución 3: Usar Método GPS en Lugar de Mapa

Si el mapa no funciona:
1. Usa el tab **"GPS"** en lugar de **"Mapa"**
2. Haz clic en **"Obtener mi ubicación"**
3. Esto funciona sin necesidad de cargar el mapa

### Solución 4: Usar Método Dirección

Si ni mapa ni GPS funcionan:
1. Usa el tab **"Dirección"**
2. Escribe la dirección manualmente
3. Opcionalmente agrega coordenadas manualmente

## 🔍 Errores Comunes y Soluciones

### Error: "Cargando mapa..." indefinidamente

**Causa**: El script de MapLibre no se está descargando

**Soluciones**:
1. Verifica conexión a internet
2. Verifica permisos de red en Configuración → Apps
3. Intenta recargar el mapa
4. Espera más tiempo (puede tardar hasta 20 segundos)

### Error: "Error al cargar MapLibre. Verifica tu conexión a internet."

**Causa**: No se puede acceder a unpkg.com

**Soluciones**:
1. Verifica que el dispositivo tenga internet
2. Verifica que no haya firewall bloqueando unpkg.com
3. Intenta con otra red (WiFi diferente o datos móviles)
4. Verifica la configuración de red en AndroidManifest.xml

### Error: Mapa en blanco (sin tiles)

**Causa**: No se pueden cargar los tiles de OpenStreetMap

**Soluciones**:
1. Verifica conexión a internet
2. Verifica acceso a tile.openstreetmap.org
3. Espera unos segundos más (los tiles pueden tardar en cargar)

### Error: El mapa no se renderiza (solo se ve el contenedor)

**Causa**: El tab no está visible cuando se inicializa el mapa

**Soluciones**:
1. Cambia a otro tab y vuelve al tab "Mapa"
2. Haz clic en "Recargar Mapa"
3. Cierra y vuelve a abrir el formulario

## 📋 Checklist de Verificación

Antes de reportar el problema, verifica:

- [ ] Dispositivo tiene conexión a internet activa
- [ ] App tiene permisos de internet (Configuración → Apps)
- [ ] El tab "Mapa" está activo (no solo el formulario abierto)
- [ ] Esperaste al menos 10 segundos para que cargue
- [ ] Intentaste recargar el mapa
- [ ] Revisaste los mensajes de debug en la pantalla
- [ ] Verificaste los logs con `adb logcat`

## 🔧 Mejoras Implementadas

El componente ahora incluye:

1. ✅ **Mejor detección de visibilidad del tab**
   - Detecta cuando el tab "Mapa" se hace activo
   - Reinicia la carga automáticamente

2. ✅ **Información de debug mejorada**
   - Muestra mensajes detallados del proceso
   - Indica en qué paso está fallando

3. ✅ **Manejo de errores mejorado**
   - Timeout de 20 segundos para detectar problemas
   - Mensajes de error más descriptivos
   - Botón para recargar el mapa

4. ✅ **Delay más largo en Android**
   - Espera 500ms antes de iniciar (vs 200ms en web)
   - Da tiempo para que el tab sea visible

## 🚀 Próximos Pasos

Si el problema persiste después de estas soluciones:

1. **Recompilar la APK** con los cambios:
   ```powershell
   cd v0-registro-de-jornada
   npm run build
   npm run cap:sync
   cd ..\android
   .\gradlew.bat assembleDebug
   ```

2. **Verificar logs detallados**:
   ```powershell
   adb logcat | Select-String -Pattern "MapLibre|Error|Failed"
   ```

3. **Probar en otro dispositivo** para descartar problemas específicos del dispositivo

4. **Usar método alternativo** (GPS o Dirección) mientras se resuelve

---

**Última actualización**: $(Get-Date -Format "yyyy-MM-dd")
**Versión del componente**: Mejorado con mejor detección de tabs y manejo de errores










