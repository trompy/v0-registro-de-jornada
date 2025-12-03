# Configurar Notificaciones Push con Firebase Cloud Messaging API V1

## Paso 1: Obtener credenciales de Firebase (Service Account)

1. Ve a **Firebase Console** → https://console.firebase.google.com
2. Selecciona tu proyecto **"registro-jornada"**
3. Haz clic en el **ícono de engranaje ⚙️** → **Configuración del proyecto**
4. Ve a la pestaña **"Cuentas de servicio"**
5. Haz clic en **"Generar nueva clave privada"**
6. Se descargará un archivo JSON (por ejemplo: `registro-jornada-firebase-adminsdk-xxxxx.json`)
7. Abre ese archivo JSON con un editor de texto

El archivo JSON contiene algo como esto:
\`\`\`json
{
  "type": "service_account",
  "project_id": "registro-jornada",
  "private_key_id": "xxxxx",
  "private_key": "-----BEGIN PRIVATE KEY-----\nMIIEvQIBADANBg...\n-----END PRIVATE KEY-----\n",
  "client_email": "firebase-adminsdk-xxxxx@registro-jornada.iam.gserviceaccount.com",
  "client_id": "xxxxx",
  "auth_uri": "https://accounts.google.com/o/oauth2/auth",
  "token_uri": "https://oauth2.googleapis.com/token",
  ...
}
\`\`\`

## Paso 2: Configurar secretos en Supabase Edge Functions

1. Ve a **Supabase Dashboard** → https://supabase.com/dashboard
2. Selecciona tu proyecto
3. En el menú lateral, haz clic en **"Edge Functions"**
4. Haz clic en la pestaña **"Secrets"** o **"Environment Variables"**
5. Agrega estos 3 secretos (copia los valores del archivo JSON):

\`\`\`
FIREBASE_PROJECT_ID = registro-jornada
FIREBASE_CLIENT_EMAIL = firebase-adminsdk-xxxxx@registro-jornada.iam.gserviceaccount.com
FIREBASE_PRIVATE_KEY = -----BEGIN PRIVATE KEY-----\nMIIEvQIBADANBg...\n-----END PRIVATE KEY-----\n
\`\`\`

**IMPORTANTE**: 
- Copia `FIREBASE_PRIVATE_KEY` exactamente como está en el JSON, con los `\n`
- NO quites los saltos de línea ni modifiques el formato

## Paso 3: Verificar que la Edge Function esté desplegada

1. En Supabase Dashboard → **Edge Functions**
2. Busca la función **"send-fcm-notification"**
3. Si no existe, necesitas desplegarla desde v0:
   - Publica tu proyecto desde v0
   - La función se desplegará automáticamente

## Paso 4: Ejecutar el script SQL

1. Ve al **panel de administración** de tu app
2. Busca el script **"038_configure_fcm_notifications.sql"**
3. Haz clic en **"Ejecutar"**

Este script crea los triggers que detectan cuando un empleado ficha y llaman automáticamente a la Edge Function.

## Paso 5: Probar

1. Abre la app como **administrador** en tu móvil
2. Abre la app como **empleado** en otro móvil (o en el mismo después de cerrar sesión)
3. Ficha entrada o salida como empleado
4. El administrador debería recibir una notificación push instantánea

## Solución de problemas

Si no recibes notificaciones:

1. **Verifica los secretos en Supabase**:
   - Ve a Edge Functions → Secrets
   - Confirma que los 3 secretos están configurados correctamente

2. **Verifica los logs de la Edge Function**:
   - Ve a Edge Functions → send-fcm-notification → Logs
   - Busca errores cuando alguien fiche

3. **Verifica que el admin tenga token FCM**:
   - En la app como admin, ve a Configuración
   - Debería aparecer "Notificaciones habilitadas"

4. **Verifica que la API V1 esté habilitada**:
   - En Firebase Console → Cloud Messaging
   - Debe decir "API de Firebase Cloud Messaging (V1): Habilitado"

## Ventajas de usar API V1

- ✅ **Moderna y recomendada** por Google
- ✅ **Más segura** (usa OAuth2)
- ✅ **Mejor control** de notificaciones por plataforma
- ✅ **No se deprecará** (la API Legacy sí)
