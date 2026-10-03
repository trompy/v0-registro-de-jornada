# Guía de Permisos de Android

## Permisos Necesarios para la App

La app necesita los siguientes permisos para funcionar correctamente:

### 1. Ubicación (GPS) - CRÍTICO
- **Mientras usa la app**: Para fichar entrada/salida
- **Siempre (segundo plano)**: Para tracking continuo y geofencing

### 2. Notificaciones
- Para recordatorios de fichaje
- Para alertas de ubicación

### 3. Almacenamiento (opcional)
- Para guardar exportaciones de PDF/Excel

### 4. Cámara (opcional)
- Para futuras funcionalidades de fotos

## Configurar Permiso de Ubicación "SIEMPRE"

### Paso 1: Instalar el APK
1. Transfiere el APK a tu dispositivo Android
2. Abre el archivo APK
3. Permite "Instalar desde fuentes desconocidas" si es necesario
4. Instala la app

### Paso 2: Configurar Ubicación en "Permitir siempre"

**Método 1: Durante la primera ejecución**
1. Abre la app por primera vez
2. Cuando aparezca el mensaje de permisos, toca **"Permitir"**
3. Luego aparecerá otra pantalla preguntando sobre ubicación en segundo plano
4. Selecciona **"Permitir siempre"** (NO "Solo mientras uso la app")

**Método 2: Configuración manual**
1. Ve a **Configuración** de Android
2. Toca **Aplicaciones** o **Apps**
3. Busca **"Registro de Jornada"**
4. Toca **Permisos**
5. Toca **Ubicación**
6. Selecciona **"Permitir siempre"** (la opción más permisiva)

**Método 3: Desde la app**
1. Abre la app
2. Si ves un mensaje de permisos, toca **"Solicitar permisos"**
3. Sigue las instrucciones en pantalla
4. Cuando te pregunte, selecciona **"Permitir siempre"**

### Paso 3: Verificar otros permisos

**Notificaciones:**
1. Configuración > Aplicaciones > Registro de Jornada > Permisos
2. Activa **Notificaciones**

**Almacenamiento (opcional):**
1. Configuración > Aplicaciones > Registro de Jornada > Permisos
2. Activa **Archivos y multimedia** o **Almacenamiento**

## Verificar que funciona

1. Abre la app
2. Ve a la pantalla de fichaje de empleado
3. Deberías ver:
   - Tu ubicación actual (latitud/longitud)
   - El centro de trabajo más cercano
   - La distancia al centro
4. Si no funciona, revisa los permisos siguiendo los pasos anteriores

## Problemas Comunes

### "No se puede obtener la ubicación"
- Verifica que el GPS esté activado en el dispositivo
- Asegúrate de que los permisos de ubicación estén en "Permitir siempre"
- Reinicia la app

### "Permiso denegado"
- Ve a Configuración > Aplicaciones > Registro de Jornada > Permisos
- Activa todos los permisos necesarios
- Reinicia la app

### La app no funciona en segundo plano
- Asegúrate de que el permiso de ubicación esté en **"Permitir siempre"** (no "Solo mientras uso la app")
- Desactiva la optimización de batería para esta app:
  1. Configuración > Batería > Optimización de batería
  2. Busca "Registro de Jornada"
  3. Selecciona "No optimizar"

### El fichaje automático no funciona
1. **Verifica permisos de ubicación "Permitir siempre"**:
   - Configuración > Aplicaciones > Registro de Jornada > Permisos > Ubicación
   - Debe estar en "Permitir siempre"

2. **Desactiva optimización de batería**:
   - Configuración > Batería > Optimización de batería
   - Busca "Registro de Jornada" y selecciona "No optimizar"
   - Esto evita que Android detenga el rastreo en segundo plano

3. **Verifica que el fichaje automático esté activado**:
   - Abre la app
   - Ve a la tarjeta "Fichaje Automático"
   - Asegúrate de que el interruptor esté activado

4. **Verifica notificaciones**:
   - Configuración > Aplicaciones > Registro de Jornada > Notificaciones
   - Deben estar activadas para recibir alertas de fichaje

5. **Prueba manual**:
   - Activa el fichaje automático
   - Acércate al centro de trabajo (dentro del radio permitido)
   - Espera hasta 5 minutos (intervalo de verificación)
   - Deberías recibir una notificación cuando fiches automáticamente

### Consumo de batería alto
El fichaje automático verifica la ubicación cada 5 minutos, lo que puede consumir batería. Para optimizar:
- Asegúrate de que solo está activado cuando lo necesitas
- Desactívalo cuando no estés trabajando
- El sistema solo verifica ubicación, no rastrea continuamente

## Recompilar el APK

Si modificaste los permisos en el código:

1. En Android Studio: **Build > Clean Project**
2. **Build > Rebuild Project**
3. **Build > Build Bundle(s) / APK(s) > Build APK(s)**
4. **Desinstala** la versión anterior del dispositivo
5. Instala el nuevo APK
6. Configura los permisos nuevamente

## Permisos en el AndroidManifest.xml

El archivo ya incluye todos los permisos necesarios:
- ✅ ACCESS_FINE_LOCATION (GPS preciso)
- ✅ ACCESS_COARSE_LOCATION (GPS aproximado)
- ✅ ACCESS_BACKGROUND_LOCATION (ubicación en segundo plano)
- ✅ FOREGROUND_SERVICE (servicio en primer plano)
- ✅ FOREGROUND_SERVICE_LOCATION (servicio de ubicación)
- ✅ POST_NOTIFICATIONS (notificaciones)
- ✅ WAKE_LOCK (mantener dispositivo activo)
- ✅ INTERNET (conexión a internet)
- ✅ CAMERA (cámara, opcional)
- ✅ WRITE_EXTERNAL_STORAGE (guardar archivos, opcional)
