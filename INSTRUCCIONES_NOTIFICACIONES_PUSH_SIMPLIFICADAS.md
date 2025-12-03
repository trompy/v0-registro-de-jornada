# Configurar Notificaciones Push - Guía Simplificada

## ¿Qué hace este sistema?

Cuando un empleado ficha entrada o salida, el administrador recibe automáticamente una notificación push en su móvil, incluso si tiene la app cerrada.

## Pasos para activar (SOLO 3 PASOS)

### PASO 1: Ejecutar el script SQL

1. Abre el panel de **Administración** de tu app
2. Busca el script **039_notificaciones_push_automaticas.sql**
3. Haz clic en **Ejecutar**

Esto creará:
- ✅ Una tabla de cola de notificaciones
- ✅ Triggers que detectan cuando alguien ficha
- ✅ Funciones automáticas que agregan notificaciones a la cola

### PASO 2: Obtener la clave del servidor de Firebase

1. Ve a [Firebase Console](https://console.firebase.google.com/)
2. Selecciona tu proyecto
3. Click en el ícono de **engranaje** → **Project Settings**
4. Ve a la pestaña **Cloud Messaging**
5. En la sección **Cloud Messaging API (Legacy)**, busca **Server key**
6. Copia esa clave (empieza con `AAAA...`)

### PASO 3: Agregar la clave en Vercel

1. Ve a tu proyecto en [Vercel Dashboard](https://vercel.com/dashboard)
2. Click en **Settings** → **Environment Variables**
3. Agrega una nueva variable:
   - **Name**: `FIREBASE_SERVER_KEY`
   - **Value**: (pega la clave que copiaste)
   - Marca las casillas: **Production**, **Preview**, **Development**
4. Click en **Save**
5. **Importante**: Vuelve a publicar tu app desde v0 para que tome la nueva variable

## ¿Cómo funciona?

\`\`\`
Empleado ficha → Trigger en BD → Se agrega a cola → App procesa cola cada 10s → Envía push a admins
\`\`\`

- La app revisa cada **10 segundos** si hay notificaciones pendientes
- Las envía automáticamente usando Firebase Cloud Messaging
- Los admins reciben notificaciones incluso con la app cerrada

## Verificar que funciona

1. Abre la app como **administrador**
2. Deja la app abierta en segundo plano (o ciérrala si quieres probar notificaciones con app cerrada)
3. Pide a un empleado que fiche entrada o salida
4. Deberías recibir una notificación en 10-20 segundos

## Notas importantes

- ✅ **No requiere configurar nada en Supabase Dashboard** - el script hace todo
- ✅ **No requiere Edge Functions** - usa la API de Next.js
- ✅ **Funciona con la app cerrada** - usa FCM nativo de Android
- ⚠️ Las notificaciones se procesan cada 10 segundos (no son instantáneas pero es suficiente)
- ⚠️ Si no recibes notificaciones, verifica que agregaste `FIREBASE_SERVER_KEY` en Vercel y republicaste

## Troubleshooting

**No recibo notificaciones:**
1. Verifica que ejecutaste el script SQL 039
2. Verifica que agregaste `FIREBASE_SERVER_KEY` en Vercel
3. Verifica que republicaste la app después de agregar la variable
4. Abre la consola del navegador y busca logs `[v0] Procesando X notificaciones`

**Las notificaciones llegan tarde:**
- Es normal, se procesan cada 10 segundos. Puedes ajustar el intervalo en `notification-processor.tsx` línea 90

**Quiero ver las notificaciones pendientes:**
Ejecuta en SQL Editor:
\`\`\`sql
SELECT * FROM notification_queue WHERE processed = false;
