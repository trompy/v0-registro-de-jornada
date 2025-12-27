# Guía de Despliegue de FCM

Esta guía te llevará paso a paso para desplegar completamente el sistema de notificaciones FCM.

## Paso 1: Configurar Firebase (15 minutos)

### 1.1 Crear proyecto Firebase
1. Ve a [Firebase Console](https://console.firebase.google.com/)
2. Haz clic en "Agregar proyecto"
3. Nombra tu proyecto (ej: "registro-jornada")
4. Desactiva Google Analytics (opcional)
5. Haz clic en "Crear proyecto"

### 1.2 Configurar Cloud Messaging
1. En el proyecto, ve a "Project Settings" (ícono de engranaje)
2. Ve a la pestaña "Cloud Messaging"
3. Copia el "Server Key" (comienza con "AAAA...")
4. Ve a "Web Push certificates"
5. Si no existe, genera un nuevo par de claves VAPID
6. Copia la clave pública VAPID

### 1.3 Registrar la aplicación web
1. En "Project Settings", ve a "General"
2. Desplázate hasta "Your apps"
3. Haz clic en el ícono web (</>)
4. Registra la app con un nombre
5. Copia las credenciales de configuración:
   - apiKey
   - authDomain
   - projectId
   - storageBucket
   - messagingSenderId
   - appId

## Paso 2: Configurar Variables de Entorno en Vercel (5 minutos)

Ve a tu proyecto en Vercel → Settings → Environment Variables y agrega:

\`\`\`
NEXT_PUBLIC_FIREBASE_API_KEY=tu_api_key
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=tu_proyecto.firebaseapp.com
NEXT_PUBLIC_FIREBASE_PROJECT_ID=tu_proyecto_id
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=tu_proyecto.appspot.com
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=tu_sender_id
NEXT_PUBLIC_FIREBASE_APP_ID=tu_app_id
NEXT_PUBLIC_FIREBASE_VAPID_KEY=tu_vapid_key_publica
\`\`\`

## Paso 3: Configurar Supabase (10 minutos)

### 3.1 Ejecutar script SQL
1. En Supabase Dashboard, ve a SQL Editor
2. Ejecuta el contenido de `scripts/add_fcm_tokens_v1.sql`

### 3.2 Desplegar Edge Function
\`\`\`bash
# Instalar Supabase CLI si no lo tienes
npm install -g supabase

# Login en Supabase
supabase login

# Link a tu proyecto
supabase link --project-ref tu_proyecto_ref

# Agregar el server key como secret
supabase secrets set FIREBASE_SERVER_KEY=tu_server_key_aqui

# Desplegar la función
supabase functions deploy send-clock-notification
\`\`\`

### 3.3 Configurar triggers
1. En Supabase Dashboard, ve a SQL Editor
2. Ejecuta el contenido de `supabase/migrations/create_fcm_trigger.sql`
3. Ve a Database → Extensions
4. Habilita la extensión "http" (si no está habilitada)

### 3.4 Configurar settings de Supabase
\`\`\`sql
-- Ejecuta esto en SQL Editor
ALTER DATABASE postgres SET "app.supabase_url" TO 'https://tu-proyecto.supabase.co';
ALTER DATABASE postgres SET "app.supabase_service_role_key" TO 'tu_service_role_key';
\`\`\`

## Paso 4: Actualizar Service Worker (2 minutos)

Edita `public/firebase-messaging-sw.js` y reemplaza las credenciales de prueba con las reales:

\`\`\`javascript
const firebaseConfig = {
  apiKey: "tu_api_key",
  authDomain: "tu_proyecto.firebaseapp.com",
  projectId: "tu_proyecto_id",
  storageBucket: "tu_proyecto.appspot.com",
  messagingSenderId: "tu_sender_id",
  appId: "tu_app_id"
};
\`\`\`

## Paso 5: Desplegar y Probar (5 minutos)

### 5.1 Desplegar
\`\`\`bash
# Commit y push los cambios
git add .
git commit -m "Configurar FCM"
git push

# O despliega directamente en Vercel
vercel --prod
\`\`\`

### 5.2 Probar
1. Abre la aplicación en tu navegador
2. Ve a Ajustes en el panel de empleado
3. Activa las notificaciones push
4. Concede los permisos cuando se soliciten
5. Haz un fichaje de prueba
6. Los administradores deberían recibir una notificación (incluso con la app cerrada)

## Troubleshooting

### Error: "FCM no configurado"
- Verifica que todas las variables de entorno estén en Vercel
- Asegúrate de que no haya espacios ni comillas extras
- Redespliega después de agregar las variables

### Error: "Server key no configurado"
- Ejecuta: `supabase secrets list` para verificar
- Agrega el secret: `supabase secrets set FIREBASE_SERVER_KEY=tu_key`
- Redespliega la Edge Function

### Error: "Token inválido"
- Los tokens FCM expiran después de un tiempo
- La app automáticamente registra nuevos tokens
- Verifica en la tabla `fcm_tokens` que los tokens estén activos

### Notificaciones no llegan
- Verifica en Supabase Logs que el trigger se ejecute
- Verifica en Edge Functions Logs que la función se llame
- Verifica que el navegador permita notificaciones
- En iOS, las notificaciones web solo funcionan en Safari 16.4+

## Verificación Final

Checklist de verificación:
- [ ] Proyecto Firebase creado
- [ ] Variables de entorno en Vercel configuradas
- [ ] Script SQL ejecutado en Supabase
- [ ] Edge Function desplegada
- [ ] FIREBASE_SERVER_KEY agregado como secret
- [ ] Triggers de base de datos creados
- [ ] Service Worker actualizado con credenciales reales
- [ ] Aplicación desplegada
- [ ] Notificaciones probadas y funcionando

Una vez completados todos los pasos, el sistema de notificaciones FCM estará completamente funcional.
