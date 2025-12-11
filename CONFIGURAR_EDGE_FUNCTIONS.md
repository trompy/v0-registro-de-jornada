# Configurar Notificaciones Push con Edge Functions - Guía Simple

Sigue estos 4 pasos en orden:

---

## Paso 1: Obtener Firebase Server Key

1. Ve a https://console.firebase.google.com
2. Selecciona tu proyecto "Registro Jornada"
3. Click en el ícono de engranaje ⚙️ arriba a la izquierda
4. Click en **"Project Settings"**
5. Ve a la pestaña **"Cloud Messaging"**
6. Busca **"Server key"** (empieza con `AAAA...`)
7. Copia esa clave

---

## Paso 2: Configurar secretos en Supabase Edge Functions

1. Ve a https://supabase.com/dashboard
2. Selecciona tu proyecto
3. En el menú lateral izquierdo, busca y click en **"Edge Functions"**
4. En la parte superior, busca el botón **"Manage secrets"** o **"Configure"**
5. Agrega este secreto:

\`\`\`
Nombre: FIREBASE_SERVER_KEY
Valor: (pega aquí la clave de Firebase del Paso 1)
\`\`\`

**Nota:** Los otros dos secretos (SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY) ya están disponibles automáticamente en las Edge Functions, no necesitas agregarlos manualmente.

---

## Paso 3: Configurar variables en Supabase Database

1. En Supabase Dashboard, ve a **Settings** (engranaje) → **Database**
2. Busca la sección **"Connection string"**
3. Copia tu URL de Supabase (algo como `https://xscfnhtdiwqzwrqujlxz.supabase.co`)
4. Ahora ve a **Settings → API**
5. Busca **"Project API keys"**
6. Copia la clave **"service_role"** (NO la "anon")

Ahora ejecuta este SQL en el SQL Editor:

\`\`\`sql
-- Configurar variables para los triggers
ALTER DATABASE postgres SET app.supabase_url = 'https://xscfnhtdiwqzwrqujlxz.supabase.co';
ALTER DATABASE postgres SET app.supabase_service_role_key = 'TU_SERVICE_ROLE_KEY_AQUI';
\`\`\`

Reemplaza:
- `https://xscfnhtdiwqzwrqujlxz.supabase.co` con tu URL real
- `TU_SERVICE_ROLE_KEY_AQUI` con tu service_role key real

---

## Paso 4: Ejecutar el script SQL

Ejecuta el script **`038_configure_fcm_notifications.sql`** desde:
- El panel de administración de tu app, O
- El SQL Editor de Supabase

Este script crea los triggers automáticos que detectan fichajes y envían notificaciones.

---

## Verificar que funciona

1. Desde tu móvil (como empleado), ficha entrada
2. Los administradores deben recibir notificación push en sus dispositivos
3. Si no funciona, revisa los logs:
   - Ve a Supabase → **Edge Functions → send-fcm-notification → Logs**
   - Ahí verás si hay errores

---

## Problemas comunes

**"FIREBASE_SERVER_KEY not defined"**
→ Revisa el Paso 2, asegúrate de guardar el secreto

**"No tokens found"** 
→ Los administradores no tienen FCM tokens. Deben abrir la app una vez para registrar su dispositivo

**"Configuration not available"**
→ Revisa el Paso 3, las variables de base de datos no están configuradas

**"Error sending to FCM"**
→ La Firebase Server Key es incorrecta, verifica el Paso 1
