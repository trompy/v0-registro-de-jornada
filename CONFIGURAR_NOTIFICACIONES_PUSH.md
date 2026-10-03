# Configuración de Notificaciones Push para Administradores

## ⚠️ Requisito Importante

Para que las notificaciones push funcionen, necesitas agregar una variable de entorno en Vercel:

### Paso 1: Obtener la Server Key de Firebase

1. Ve a la consola de Firebase: https://console.firebase.google.com/
2. Selecciona tu proyecto
3. Ve a **Configuración del proyecto** (ícono de engranaje)
4. Ve a la pestaña **Cloud Messaging**
5. En la sección **Cloud Messaging API (Legacy)**, copia la **Server key**

### Paso 2: Agregar Variable de Entorno en Vercel

1. Ve a tu proyecto en Vercel Dashboard
2. Ve a **Settings → Environment Variables**
3. Agrega una nueva variable:
   - **Name**: `FIREBASE_SERVER_KEY`
   - **Value**: (pega la Server Key que copiaste de Firebase)
   - **Environment**: Marca Production, Preview y Development

4. Click en **Save**

### Paso 3: Redesplegar

1. Después de agregar la variable, ve a **Deployments**
2. Click en los 3 puntos del último deployment
3. Click en **Redeploy**

## ✅ Cómo Funciona

Una vez configurado:

1. **Cuando un empleado ficha entrada o salida**, la app automáticamente:
   - Guarda el registro en la base de datos
   - Envía una notificación push a TODOS los administradores
   
2. **Los administradores recibirán**:
   - Notificación en tiempo real (si tienen la app abierta)
   - Notificación push (si tienen la app cerrada o en segundo plano)
   - Sonido y vibración
   
3. **La notificación muestra**:
   - Nombre del empleado
   - Tipo de fichaje (entrada o salida)
   - Hora exacta del fichaje

## 🔧 Solución de Problemas

- **No recibo notificaciones**: Verifica que `FIREBASE_SERVER_KEY` esté configurada correctamente
- **Error 401**: La Server Key es incorrecta, verifica que copiaste la clave correcta
- **Solo funciona en web**: Asegúrate de haber recompilado la APK después de configurar
