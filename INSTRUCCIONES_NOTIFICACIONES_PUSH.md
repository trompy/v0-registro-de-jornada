# Configuración de Notificaciones Push a Administradores

Este documento explica cómo activar las notificaciones push FCM para que los administradores reciban alertas cuando un empleado fiche entrada o salida.

## Estado Actual

✅ **Ya funcionan:** Notificaciones en tiempo real cuando el admin tiene la app abierta
❌ **Pendiente:** Notificaciones push cuando el admin tiene la app cerrada

## Pasos para Activar Notificaciones Push

### Paso 1: Ejecutar Script SQL

Ejecuta el script `038_configure_fcm_notifications.sql` desde el panel de administración o SQL Editor de Supabase.

Este script crea los triggers automáticos que detectan cuando un empleado ficha.

### Paso 2: Configurar Variables de Entorno en Supabase

Ve a **Supabase Dashboard → Project Settings → Database → Connection Pooling** y agrega:

\`\`\`
app.supabase_url = https://tu-proyecto.supabase.co
app.supabase_service_role_key = tu-service-role-key
\`\`\`

Estas variables permiten que los triggers llamen a las Edge Functions.

### Paso 3: Desplegar Edge Function

Desde tu terminal local (requiere Supabase CLI instalado):

\`\`\`bash
# Instalar Supabase CLI si no lo tienes
npm install -g supabase

# Login en Supabase
supabase login

# Ir a la carpeta del proyecto
cd /ruta/a/tu/proyecto

# Desplegar Edge Function
supabase functions deploy send-fcm-notification --project-ref tu-project-ref
\`\`\`

### Paso 4: Configurar Server Key de Firebase

Ve a **Supabase Dashboard → Project Settings → Edge Functions → Secrets** y agrega:

\`\`\`
FIREBASE_SERVER_KEY = tu-firebase-server-key
\`\`\`

Obtén el Server Key desde Firebase Console → Project Settings → Cloud Messaging → Server Key.

**IMPORTANTE:** Esta es la clave PRIVADA (diferente de VAPID Key que es pública).

### Paso 5: Verificar Configuración

1. **Como administrador**, activa notificaciones push desde Configuración → Notificaciones Push → Activar
2. **Como empleado**, ficha entrada desde la app
3. El **administrador** debe recibir una notificación push incluso si tiene la app cerrada

## Cómo Funciona

\`\`\`
Empleado ficha → INSERT en time_records → Trigger detect → Edge Function llamada
→ Busca tokens FCM de admins → Envía a Firebase → Firebase entrega notificación
\`\`\`

## Tipos de Notificaciones

### 1. Fichaje de Entrada
\`\`\`
Título: "✅ Fichaje de Entrada"
Mensaje: "[Nombre] ha fichado entrada en [Centro] a las [Hora]"
\`\`\`

### 2. Fichaje de Salida
\`\`\`
Título: "🏁 Fichaje de Salida"
Mensaje: "[Nombre] ha fichado salida de [Centro] a las [Hora]. [X]h trabajadas"
\`\`\`

## Troubleshooting

### No recibo notificaciones push

1. **Verifica permisos de navegador**: Configuración → Notificaciones → Permitir
2. **Verifica token guardado**: Mira la tabla `fcm_tokens` en Supabase, debe haber un registro con tu user_id
3. **Verifica Edge Function**: Mira los logs en Supabase Dashboard → Edge Functions
4. **Verifica triggers**: Ejecuta `SELECT * FROM pg_trigger WHERE tgname LIKE '%notify_admin%'`
5. **Verifica Server Key**: Debe ser la clave correcta desde Firebase Console

### Las notificaciones se retrasan

Firebase Cloud Messaging puede tener hasta 2-3 minutos de retraso en entregar notificaciones cuando el dispositivo está en modo de ahorro de batería o con mala conexión.

### Solo funciona en app abierta

Esto significa que las notificaciones en tiempo real (Realtime) funcionan, pero FCM no está configurado. Revisa los pasos 2-4.

## Notas Importantes

- Los administradores deben **activar notificaciones** manualmente desde su configuración
- Cada dispositivo genera un token FCM único
- Los tokens se invalidan si el usuario desinstala la app o borra datos del navegador
- Las notificaciones push requieren HTTPS (no funcionan en localhost sin configuración especial)
- En Android nativo, las notificaciones requieren `google-services.json` configurado

## Seguridad

- Los tokens FCM están protegidos por RLS (Row Level Security)
- Solo los administradores de la misma empresa reciben notificaciones
- Las Edge Functions usan el Service Role Key (solo servidor)
- La VAPID Key es pública (diseñada para el cliente)
- El Server Key es privado (solo en Supabase Secrets)
