# Configuración Rápida de FCM (15 minutos)

## Opción 1: Publicar SIN FCM (Recomendado por ahora)
✅ La app funciona perfectamente sin FCM
✅ Las notificaciones funcionan cuando la app está abierta
❌ Las notificaciones NO llegan con la app cerrada

**Para publicar sin FCM:**
1. Click en "Publish" en v0
2. Listo, tu app funciona

---

## Opción 2: Activar FCM más tarde (cuando lo necesites)

### Paso 1: Crear proyecto Firebase (5 min)
1. Ve a https://console.firebase.google.com
2. Click "Add project" / "Agregar proyecto"
3. Nombre: "registro-jornada" (o el que quieras)
4. Desactiva Google Analytics (no lo necesitas)
5. Click "Create project"

### Paso 2: Activar Cloud Messaging (2 min)
1. En tu proyecto Firebase, ve a "Build" > "Cloud Messaging"
2. Click "Get started"
3. Selecciona "Web" (ícono </>) 
4. Registra tu app con un nickname
5. NO marques "Firebase Hosting"
6. Click "Register app"

### Paso 3: Copiar credenciales (3 min)
Firebase te mostrará algo así:
\`\`\`javascript
const firebaseConfig = {
  apiKey: "AIza...",           // ← Copia esto
  projectId: "registro-...",   // ← Copia esto
  messagingSenderId: "123...", // ← Copia esto
  appId: "1:123...",          // ← Copia esto
};
\`\`\`

También necesitas:
- **VAPID Key**: Ve a Project Settings > Cloud Messaging > Web Push certificates
- **Server Key**: Ve a Project Settings > Cloud Messaging > Cloud Messaging API (Server key)

### Paso 4: Agregar en Vercel (3 min)
En tu proyecto de Vercel, ve a Settings > Environment Variables y agrega:

\`\`\`
NEXT_PUBLIC_FIREBASE_API_KEY = (tu apiKey)
NEXT_PUBLIC_FIREBASE_PROJECT_ID = (tu projectId)
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID = (tu messagingSenderId)
NEXT_PUBLIC_FIREBASE_APP_ID = (tu appId)
NEXT_PUBLIC_FIREBASE_VAPID_KEY = (tu vapidKey)
\`\`\`

### Paso 5: Ejecutar scripts SQL (2 min)
En v0, ve a la pestaña "Scripts" y ejecuta:
1. `add_fcm_tokens_v1.sql`
2. Listo

### Paso 6: Re-publicar
1. Click "Publish" en v0
2. Las notificaciones push ahora funcionan incluso con la app cerrada

---

## ¿Cuándo necesitas FCM?

**Activa FCM si:**
- Necesitas notificar a admins aunque no estén viendo la app
- Los empleados quieren recordatorios incluso con la app cerrada
- Quieres un sistema de notificaciones profesional

**Puedes esperar si:**
- Es suficiente con notificaciones cuando la app está abierta
- Quieres lanzar rápido y configurar después
- Estás probando la app primero

---

## Resumen
- ✅ Sin FCM: Publica ya, todo funciona
- ⏰ Con FCM: 15 minutos de setup, notificaciones más potentes
