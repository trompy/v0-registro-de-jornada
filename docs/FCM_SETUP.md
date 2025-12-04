# Configuración de Firebase Cloud Messaging (FCM)

Esta guía te ayudará a configurar Firebase Cloud Messaging para enviar notificaciones push incluso cuando la aplicación está cerrada.

## Paso 1: Crear Proyecto en Firebase

1. Ve a [Firebase Console](https://console.firebase.google.com/)
2. Haz clic en "Agregar proyecto"
3. Ingresa el nombre del proyecto (ej: "Control de Horas")
4. Sigue los pasos del asistente
5. Una vez creado, ve a "Configuración del proyecto" (ícono de engranaje)

## Paso 2: Agregar Aplicación Web

1. En "Configuración del proyecto", haz clic en el ícono de Web (</>) para agregar una app web
2. Registra la app con un nombre (ej: "Control de Horas Web")
3. Copia las credenciales de Firebase que aparecen (apiKey, authDomain, projectId, etc.)

## Paso 3: Obtener Clave de Servidor

1. Ve a "Configuración del proyecto" → "Cloud Messaging"
2. En la sección "Web Push certificates", haz clic en "Generate key pair"
3. Copia la "Key pair" (VAPID key)
4. Ve a "Cloud Messaging API (Legacy)" y actívalo si está deshabilitado
5. Copia la "Server key"

## Paso 4: Configurar Variables de Entorno

Agrega las siguientes variables de entorno en tu proyecto de Vercel:

### Variables para el Frontend (Next.js)
\`\`\`
NEXT_PUBLIC_FIREBASE_API_KEY=tu_api_key
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=tu_auth_domain
NEXT_PUBLIC_FIREBASE_PROJECT_ID=tu_project_id
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=tu_storage_bucket
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=tu_messaging_sender_id
NEXT_PUBLIC_FIREBASE_APP_ID=tu_app_id
NEXT_PUBLIC_FIREBASE_VAPID_KEY=tu_vapid_key
\`\`\`

### Variables para Supabase Edge Functions
\`\`\`
FIREBASE_SERVER_KEY=tu_server_key
\`\`\`

## Paso 5: Actualizar Service Worker

Edita el archivo `public/firebase-messaging-sw.js` y reemplaza las credenciales de Firebase:

\`\`\`javascript
firebase.initializeApp({
  apiKey: 'TU_API_KEY',
  authDomain: 'TU_AUTH_DOMAIN',
  projectId: 'TU_PROJECT_ID',
  storageBucket: 'TU_STORAGE_BUCKET',
  messagingSenderId: 'TU_MESSAGING_SENDER_ID',
  appId: 'TU_APP_ID',
})
\`\`\`

## Paso 6: Instalar Dependencias

\`\`\`bash
npm install firebase
\`\`\`

## Paso 7: Ejecutar Script SQL

Ejecuta el script `scripts/add_fcm_tokens_v1.sql` en tu base de datos de Supabase para crear las tablas necesarias.

## Paso 8: Desplegar Edge Function

1. Instala Supabase CLI: `npm install -g supabase`
2. Inicia sesión: `supabase login`
3. Vincula tu proyecto: `supabase link --project-ref tu-project-ref`
4. Despliega la función: `supabase functions deploy send-fcm-notification`
5. Configura la variable de entorno: 
   \`\`\`bash
   supabase secrets set FIREBASE_SERVER_KEY=tu_server_key
   \`\`\`

## Paso 9: Configurar Triggers de Base de Datos

Ejecuta el script `supabase/functions/database-triggers.sql` en tu base de datos de Supabase.

Nota: Necesitarás configurar las variables `app.supabase_url` y `app.supabase_service_role_key`:

\`\`\`sql
ALTER DATABASE postgres SET app.supabase_url TO 'https://tu-proyecto.supabase.co';
ALTER DATABASE postgres SET app.supabase_service_role_key TO 'tu-service-role-key';
\`\`\`

## Paso 10: Probar la Integración

1. Abre la aplicación en el navegador
2. Ve a la pestaña "Ajustes" en el panel del empleado
3. Haz clic en "Activar" en la sección "Notificaciones Push"
4. Acepta los permisos de notificaciones del navegador
5. Realiza un fichaje de prueba
6. Los administradores deberían recibir una notificación push incluso con la app cerrada

## Solución de Problemas

### "No se pudo obtener el token"
- Verifica que las credenciales de Firebase estén correctamente configuradas
- Asegúrate de que el Service Worker esté registrado (ve a DevTools → Application → Service Workers)
- Verifica que los permisos de notificaciones estén concedidos

### "Error al guardar el token"
- Verifica que el script SQL se haya ejecutado correctamente
- Comprueba que la tabla `fcm_tokens` existe en Supabase

### Las notificaciones no llegan
- Verifica que la Edge Function esté desplegada correctamente
- Comprueba los logs de la Edge Function en Supabase
- Asegúrate de que `FIREBASE_SERVER_KEY` esté configurado en Supabase
- Verifica que los triggers de base de datos estén activos

## Características Implementadas

✅ Notificaciones push incluso con la app cerrada
✅ Soporte para múltiples dispositivos por usuario
✅ Notificaciones en tiempo real cuando empleados fichan
✅ Gestión automática de tokens expirados
✅ Notificaciones en primer plano con toast visual
✅ Service Worker para notificaciones en segundo plano
✅ Triggers de base de datos para envío automático

## Arquitectura

\`\`\`
Usuario ficha → Supabase DB → Trigger → Edge Function → FCM → Dispositivo
\`\`\`

Las notificaciones se envían automáticamente cuando:
- Un empleado ficha entrada
- Un empleado ficha salida
- Se actualizan registros importantes

Los administradores reciben notificaciones en tiempo real, incluso si tienen la aplicación cerrada.
\`\`\`

\`\`\`json file="" isHidden
