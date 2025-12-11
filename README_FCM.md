# Guía Completa: Firebase Cloud Messaging (FCM) para Notificaciones Push

Esta aplicación ahora soporta notificaciones push en tiempo real que funcionan **incluso cuando la app está cerrada**, gracias a Firebase Cloud Messaging (FCM).

## ¿Qué cambió?

Antes, las notificaciones solo funcionaban con la aplicación abierta. Ahora, con FCM:
- ✅ Notificaciones push incluso con la app completamente cerrada
- ✅ Soporte para iOS, Android y Web
- ✅ Notificaciones automáticas cuando empleados fichan entrada/salida
- ✅ Los administradores reciben alertas en tiempo real
- ✅ Gestión de múltiples dispositivos por usuario

---

## 🔒 Nota Importante: Seguridad del VAPID Key

**Es posible que veas un warning sobre `NEXT_PUBLIC_FIREBASE_VAPID_KEY` siendo expuesta al cliente.**

**Este warning puede ser ignorado de forma segura.** El VAPID key es una **clave PÚBLICA** diseñada específicamente para ser usada en el cliente según el estándar Web Push Protocol.

### Claves en Firebase:
- ✅ **VAPID Key** (BKg3x7y...) - **Pública**, seguro exponerla al cliente
- ❌ **Server Key** (AAAAxxx...) - **Privada**, SOLO en el servidor

Nuestra implementación es segura porque:
1. ✅ La Server Key privada NUNCA se expone (está en Supabase Edge Functions)
2. ✅ Las notificaciones solo se envían desde el servidor
3. ✅ RLS protege los tokens en la base de datos
4. ✅ Los usuarios no pueden enviar notificaciones arbitrarias

**Lee `SECURITY_NOTE_FCM.md` para una explicación detallada.**

---

## 📋 Pasos de Configuración

### 1️⃣ Crear Proyecto en Firebase (5 minutos)

1. Ve a [Firebase Console](https://console.firebase.google.com/)
2. Haz clic en **"Agregar proyecto"**
3. Nombre del proyecto: `Control-de-Horas` (o el nombre que prefieras)
4. Desactiva Google Analytics si no lo necesitas (acelera el proceso)
5. Haz clic en **"Crear proyecto"**

### 2️⃣ Agregar Aplicación Web a Firebase

1. En el dashboard del proyecto, haz clic en el ícono **Web** (`</>`)
2. Nickname de la app: `Control de Horas Web`
3. **NO marques** "Firebase Hosting" (no lo necesitamos)
4. Haz clic en **"Registrar app"**
5. **IMPORTANTE:** Copia las credenciales que aparecen. Necesitarás:
   \`\`\`javascript
   const firebaseConfig = {
     apiKey: "AIza...",
     authDomain: "control-de-horas.firebaseapp.com",
     projectId: "control-de-horas",
     storageBucket: "control-de-horas.appspot.com",
     messagingSenderId: "123456789",
     appId: "1:123456789:web:abcdef"
   };
   \`\`\`

### 3️⃣ Habilitar Cloud Messaging

1. En Firebase Console, ve a **"Configuración del proyecto"** (⚙️ arriba a la izquierda)
2. Ve a la pestaña **"Cloud Messaging"**
3. En la sección **"Web Push certificates"**:
   - Haz clic en **"Generate key pair"**
   - Copia el **Key pair** (VAPID key) - se verá como: `BKg3x7y...`
4. En la misma página, busca **"Cloud Messaging API (Legacy)"**:
   - Si ves un botón para **habilitarlo**, haz clic y habilítalo
   - Espera unos segundos y actualiza la página
   - Ahora deberías ver la **"Server key"** - cópiala (se verá como: `AAAAxxx...`)

### 4️⃣ Configurar Variables de Entorno en Vercel

Ve a tu proyecto en Vercel → Settings → Environment Variables y agrega:

#### Variables del Frontend (NEXT_PUBLIC_*)
\`\`\`env
NEXT_PUBLIC_FIREBASE_API_KEY=AIza...
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=control-de-horas.firebaseapp.com
NEXT_PUBLIC_FIREBASE_PROJECT_ID=control-de-horas
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=control-de-horas.appspot.com
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=123456789
NEXT_PUBLIC_FIREBASE_APP_ID=1:123456789:web:abcdef
NEXT_PUBLIC_FIREBASE_VAPID_KEY=BKg3x7y...
\`\`\`

**Importante:** Estas variables deben estar disponibles en **Development, Preview y Production**.

### 5️⃣ Actualizar Service Worker

Edita el archivo `public/firebase-messaging-sw.js`:

\`\`\`javascript
// Reemplaza 'YOUR_API_KEY' con tus credenciales reales
firebase.initializeApp({
  apiKey: 'AIza...',
  authDomain: 'control-de-horas.firebaseapp.com',
  projectId: 'control-de-horas',
  storageBucket: 'control-de-horas.appspot.com',
  messagingSenderId: '123456789',
  appId: '1:123456789:web:abcdef',
})
\`\`\`

### 6️⃣ Ejecutar Scripts SQL en Supabase

1. Ve a tu proyecto en [Supabase Dashboard](https://app.supabase.com)
2. Ve a **SQL Editor** en el menú lateral
3. Crea una nueva query y pega el contenido de `scripts/add_fcm_tokens_v1.sql`
4. Haz clic en **Run** (▶️)
5. Deberías ver: "Success. No rows returned"

Esto crea:
- Tabla `fcm_tokens` para almacenar tokens de dispositivos
- Índices para búsquedas rápidas
- Políticas RLS para seguridad

### 7️⃣ Configurar Supabase Edge Function

#### Instalar Supabase CLI (si no lo tienes):
\`\`\`bash
npm install -g supabase
\`\`\`

#### Iniciar sesión y vincular proyecto:
\`\`\`bash
# Iniciar sesión
supabase login

# Vincular tu proyecto (encuentra el project-ref en la URL de Supabase)
# URL: https://app.supabase.com/project/ESTE_ES_TU_PROJECT_REF
supabase link --project-ref tu-project-ref
\`\`\`

#### Desplegar la Edge Function:
\`\`\`bash
supabase functions deploy send-fcm-notification
\`\`\`

#### Configurar la Server Key de Firebase:
\`\`\`bash
supabase secrets set FIREBASE_SERVER_KEY=AAAAxxx...
\`\`\`

(Reemplaza `AAAAxxx...` con tu Server Key de Firebase del paso 3)

### 8️⃣ Configurar Database Triggers

1. Ve a Supabase Dashboard → **SQL Editor**
2. Crea una nueva query
3. **Primero**, configura las variables necesarias:
   \`\`\`sql
   -- Reemplaza con tu URL de Supabase
   ALTER DATABASE postgres SET app.supabase_url TO 'https://tuproyecto.supabase.co';
   
   -- Reemplaza con tu Service Role Key (Settings → API → service_role)
   ALTER DATABASE postgres SET app.supabase_service_role_key TO 'eyJhb...';
   \`\`\`
4. Luego, pega el contenido de `supabase/functions/database-triggers.sql`
5. Haz clic en **Run**

Estos triggers envían notificaciones automáticamente cuando:
- Un empleado ficha entrada
- Un empleado ficha salida

---

## 🧪 Probar la Integración

### Paso 1: Activar Notificaciones como Empleado

1. Inicia sesión como **empleado** en la app
2. Ve a la pestaña **"Ajustes"**
3. En la tarjeta **"Notificaciones Push"**, haz clic en **"Activar"**
4. El navegador te pedirá permiso para mostrar notificaciones → **Permitir**
5. Deberías ver: ✅ "Notificaciones push activadas correctamente"

### Paso 2: Activar Notificaciones como Admin

1. Inicia sesión como **administrador** en otra pestaña/navegador
2. Ve a la pestaña **"Ajustes"** (o agrégalo al panel de admin)
3. Activa las notificaciones push de la misma manera

### Paso 3: Probar Fichaje

1. Como **empleado**, realiza un fichaje de entrada
2. El **administrador** debería recibir una notificación:
   - Si tiene la app abierta: Toast en pantalla + notificación del navegador
   - Si tiene la app cerrada: **Notificación push del sistema operativo** ✨

### Paso 4: Probar con App Cerrada

1. **Cierra completamente** la pestaña del administrador
2. Como empleado, realiza un fichaje de salida
3. El administrador debería recibir una **notificación del sistema** aunque la app esté cerrada

---

## 🔍 Solución de Problemas

### ❌ "FCM: Credenciales de Firebase no configuradas"

**Causa:** Las variables de entorno no están configuradas correctamente.

**Solución:**
1. Verifica que todas las variables `NEXT_PUBLIC_FIREBASE_*` estén en Vercel
2. Asegúrate de hacer **Redeploy** después de agregar variables
3. En desarrollo local, crea un archivo `.env.local`:
   \`\`\`env
   NEXT_PUBLIC_FIREBASE_API_KEY=...
   NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=...
   # ... todas las demás variables
   \`\`\`

### ❌ "No se pudo obtener el token"

**Causa:** Service Worker no está registrado o configurado incorrectamente.

**Solución:**
1. Abre DevTools (F12) → **Application** → **Service Workers**
2. Verifica que `firebase-messaging-sw.js` esté registrado y activo
3. Si no aparece, verifica que el archivo esté en `public/firebase-messaging-sw.js`
4. Si aparece con error, verifica que las credenciales en el archivo sean correctas

### ❌ "Error al guardar el token en base de datos"

**Causa:** El script SQL no se ejecutó correctamente o hay un error de RLS.

**Solución:**
1. Ve a Supabase → **Table Editor**
2. Verifica que la tabla `fcm_tokens` exista
3. Si no existe, ejecuta el script `scripts/add_fcm_tokens_v1.sql` nuevamente
4. Verifica los logs del navegador (F12 → Console) para ver el error exacto

### ❌ "Las notificaciones no llegan con la app cerrada"

**Causa:** Edge Function no está desplegada o configurada incorrectamente.

**Solución:**
1. Verifica que la función esté desplegada:
   \`\`\`bash
   supabase functions list
   \`\`\`
   Deberías ver `send-fcm-notification` en la lista
2. Verifica que la Server Key esté configurada:
   \`\`\`bash
   supabase secrets list
   \`\`\`
   Deberías ver `FIREBASE_SERVER_KEY`
3. Verifica los logs de la función:
   \`\`\`bash
   supabase functions logs send-fcm-notification
   \`\`\`
4. Prueba la función manualmente en Supabase Dashboard → **Edge Functions**

### ❌ Los triggers no se ejecutan

**Causa:** Las variables de configuración no están establecidas o los triggers no están creados.

**Solución:**
1. Verifica las variables de configuración en Supabase → **SQL Editor**:
   \`\`\`sql
   SHOW app.supabase_url;
   SHOW app.supabase_service_role_key;
   \`\`\`
2. Si están vacías, ejecútalas nuevamente:
   \`\`\`sql
   ALTER DATABASE postgres SET app.supabase_url TO 'https://tuproyecto.supabase.co';
   ALTER DATABASE postgres SET app.supabase_service_role_key TO 'eyJhb...';
   \`\`\`
3. Verifica que los triggers existan:
   \`\`\`sql
   SELECT * FROM pg_trigger WHERE tgname LIKE '%notify%';
   \`\`\`

---

## 📱 Soporte por Plataforma

| Plataforma | App Abierta | App en Background | App Cerrada |
|------------|-------------|-------------------|-------------|
| Chrome (Desktop) | ✅ | ✅ | ✅ |
| Firefox (Desktop) | ✅ | ✅ | ✅ |
| Safari (Desktop) | ✅ | ⚠️ Limitado | ❌ |
| Chrome (Android) | ✅ | ✅ | ✅ |
| Safari (iOS) | ✅ | ⚠️ Limitado | ⚠️ Limitado |

**Nota sobre iOS/Safari:** Las notificaciones push en iOS Safari tienen limitaciones. Para mejor soporte en iOS, se recomienda usar la app nativa con Capacitor.

---

## 🏗️ Arquitectura del Sistema

\`\`\`
┌─────────────┐
│  Empleado   │
│  Ficha      │
└──────┬──────┘
       │
       ▼
┌─────────────────────┐
│   Supabase DB       │
│   time_records      │
└──────┬──────────────┘
       │
       ▼ (Trigger automático)
┌─────────────────────┐
│  Edge Function      │
│  send-fcm-          │
│  notification       │
└──────┬──────────────┘
       │
       ▼
┌─────────────────────┐
│  Firebase FCM       │
│  Servidor           │
└──────┬──────────────┘
       │
       ▼
┌─────────────────────┐
│  Dispositivo del    │
│  Administrador      │
│  (aunque esté       │
│   cerrada la app)   │
└─────────────────────┘
\`\`\`

---

## 📊 Datos que se envían

Cuando un empleado ficha, los administradores reciben:

**Fichaje de Entrada:**
\`\`\`
Título: "Fichaje de Entrada"
Mensaje: "[Nombre] ha fichado entrada en [Centro]"
Datos: user_id, work_center_id
\`\`\`

**Fichaje de Salida:**
\`\`\`
Título: "Fichaje de Salida"
Mensaje: "[Nombre] ha fichado salida de [Centro] (X.XX h trabajadas)"
Datos: user_id, work_center_id, hours_worked
\`\`\`

---

## 🔐 Seguridad

- Los tokens FCM se almacenan de forma segura en Supabase
- RLS (Row Level Security) está habilitado en la tabla `fcm_tokens`
- Los usuarios solo pueden gestionar sus propios tokens
- Los admins solo ven tokens de su empresa
- La Server Key de Firebase se almacena como secreto en Supabase (NUNCA expuesta al cliente)
- El VAPID key es público por diseño y seguro exponerlo
- Las notificaciones solo pueden enviarse desde Edge Functions autenticadas

---

## 💡 Consejos

1. **Múltiples dispositivos:** Los usuarios pueden activar notificaciones en varios dispositivos. Todos recibirán las notificaciones.

2. **Desactivar notificaciones:** Para desactivar, simplemente revoca los permisos desde el navegador (ícono de candado en la barra de direcciones).

3. **Testing en desarrollo:** Las notificaciones funcionan perfectamente en localhost. No necesitas desplegar para probar.

4. **Monitoreo:** Usa Supabase Edge Function logs para monitorear el envío de notificaciones:
   \`\`\`bash
   supabase functions logs send-fcm-notification --tail
   \`\`\`

5. **Límites de Firebase:** El plan gratuito de Firebase permite envíos ilimitados de notificaciones push. Solo pagas si usas otros servicios de Firebase.

---

## ✅ Checklist de Configuración

Usa este checklist para asegurarte de que todo esté configurado:

- [ ] Proyecto de Firebase creado
- [ ] App Web agregada a Firebase
- [ ] Cloud Messaging habilitado
- [ ] VAPID Key obtenida
- [ ] Server Key obtenida
- [ ] Variables de entorno agregadas en Vercel
- [ ] Service Worker actualizado con credenciales
- [ ] Script SQL ejecutado en Supabase (`add_fcm_tokens_v1.sql`)
- [ ] Supabase CLI instalado y vinculado
- [ ] Edge Function desplegada
- [ ] FIREBASE_SERVER_KEY configurada en Supabase Secrets
- [ ] Variables de configuración DB establecidas
- [ ] Database Triggers creados
- [ ] Notificaciones probadas con app abierta
- [ ] Notificaciones probadas con app cerrada
- [ ] Componente FCMTokenManager visible en panel de empleados

---

## 🚀 Próximos Pasos

Una vez configurado FCM, puedes extender el sistema para:

1. **Notificaciones de vacaciones:** Avisar cuando se aprueban/rechazan solicitudes
2. **Recordatorios automáticos:** Notificar si alguien olvidó fichar
3. **Alertas de geolocalización:** Avisar cuando alguien ficha fuera del radio permitido
4. **Reportes programados:** Enviar resúmenes diarios/semanales
5. **Notificaciones personalizadas:** Permitir a los admins enviar mensajes personalizados

---

¿Problemas? Revisa los logs:
- **Frontend:** Abre DevTools (F12) → Console → busca `[v0] FCM:`
- **Edge Function:** `supabase functions logs send-fcm-notification`
- **Database:** Supabase Dashboard → Logs

¡Felicidades! Ahora tienes un sistema de notificaciones push profesional. 🎉
