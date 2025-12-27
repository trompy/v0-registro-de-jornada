import { createBrowserClient } from "@supabase/ssr"

// NOTA IMPORTANTE SOBRE SEGURIDAD:
// El warning sobre NEXT_PUBLIC_FIREBASE_VAPID_KEY es un FALSO POSITIVO.
//
// El VAPID key es una CLAVE PÚBLICA diseñada específicamente para ser expuesta al cliente.
// Es parte del estándar Web Push y NO representa un riesgo de seguridad.
//
// Claves en Firebase:
// ✅ VAPID Key (pública) - Se usa en el cliente para identificar el servidor de aplicaciones
// ❌ Server Key (privada) - Solo se usa en el servidor (Supabase Edge Functions)
//
// Referencias:
// - https://firebase.google.com/docs/cloud-messaging/js/client
// - https://web.dev/push-notifications-web-push-protocol/

// Configuración de Firebase (el usuario debe reemplazar con sus propias credenciales)
const FIREBASE_CONFIG = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  vapidKey: process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY, // CLAVE PÚBLICA - seguro exponerla
}

let messagingInstance: any = null

/**
 * Inicializa Firebase Cloud Messaging
 * Requiere firebase/app y firebase/messaging instalados
 */
export async function initializeFCM() {
  try {
    // Verificar si las credenciales de Firebase están configuradas
    if (!FIREBASE_CONFIG.apiKey || !FIREBASE_CONFIG.projectId) {
      console.log("[v0] FCM: Credenciales de Firebase no configuradas. Las notificaciones push no funcionarán.")
      return null
    }

    // Verificar soporte del navegador
    if (!("Notification" in window) || !("serviceWorker" in navigator)) {
      console.log("[v0] FCM: El navegador no soporta notificaciones push")
      return null
    }

    // Importar Firebase dinámicamente
    const { initializeApp, getApps } = await import("firebase/app")
    const { getMessaging, isSupported } = await import("firebase/messaging")

    // Verificar soporte de FCM
    const supported = await isSupported()
    if (!supported) {
      console.log("[v0] FCM: Firebase Messaging no soportado en este navegador")
      return null
    }

    // Inicializar Firebase solo si no está ya inicializado
    const apps = getApps()
    const app = apps.length === 0 ? initializeApp(FIREBASE_CONFIG) : apps[0]

    messagingInstance = getMessaging(app)
    console.log("[v0] FCM: Inicializado correctamente")
    return messagingInstance
  } catch (error) {
    console.error("[v0] FCM: Error al inicializar:", error)
    return null
  }
}

/**
 * Solicita permiso para notificaciones y obtiene el token FCM
 */
export async function requestFCMToken(): Promise<string | null> {
  try {
    // Solicitar permiso para notificaciones
    const permission = await Notification.requestPermission()
    if (permission !== "granted") {
      console.log("[v0] FCM: Permiso de notificaciones denegado")
      return null
    }

    // Inicializar FCM si no está inicializado
    if (!messagingInstance) {
      messagingInstance = await initializeFCM()
    }

    if (!messagingInstance) {
      return null
    }

    // Obtener token
    const { getToken } = await import("firebase/messaging")
    const token = await getToken(messagingInstance, {
      vapidKey: FIREBASE_CONFIG.vapidKey,
    })

    console.log("[v0] FCM: Token obtenido:", token.substring(0, 20) + "...")
    return token
  } catch (error) {
    console.error("[v0] FCM: Error al obtener token:", error)
    return null
  }
}

/**
 * Guarda el token FCM en la base de datos
 */
export async function saveFCMToken(userId: string, companyId: string, token: string) {
  try {
    const supabase = createBrowserClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    )

    // Detectar tipo de dispositivo
    const deviceType = /iPhone|iPad|iPod/.test(navigator.userAgent)
      ? "ios"
      : /Android/.test(navigator.userAgent)
        ? "android"
        : "web"

    const deviceInfo = `${navigator.userAgent.substring(0, 100)}`

    // Insertar o actualizar token
    const { error } = await supabase.from("fcm_tokens").upsert(
      {
        user_id: userId,
        company_id: companyId,
        token,
        device_type: deviceType,
        device_info: deviceInfo,
        last_used_at: new Date().toISOString(),
        is_active: true,
      },
      {
        onConflict: "user_id,token",
      },
    )

    if (error) {
      console.error("[v0] FCM: Error al guardar token:", error)
      return false
    }

    console.log("[v0] FCM: Token guardado en base de datos")
    return true
  } catch (error) {
    console.error("[v0] FCM: Error al guardar token:", error)
    return false
  }
}

/**
 * Elimina el token FCM de la base de datos
 */
export async function removeFCMToken(token: string) {
  try {
    const supabase = createBrowserClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    )

    const { error } = await supabase.from("fcm_tokens").update({ is_active: false }).eq("token", token)

    if (error) {
      console.error("[v0] FCM: Error al eliminar token:", error)
      return false
    }

    console.log("[v0] FCM: Token eliminado de base de datos")
    return true
  } catch (error) {
    console.error("[v0] FCM: Error al eliminar token:", error)
    return false
  }
}

/**
 * Configura el listener para mensajes en primer plano
 */
export async function onForegroundMessage(callback: (payload: any) => void) {
  try {
    if (!messagingInstance) {
      messagingInstance = await initializeFCM()
    }

    if (!messagingInstance) {
      return () => {}
    }

    const { onMessage } = await import("firebase/messaging")
    const unsubscribe = onMessage(messagingInstance, (payload) => {
      console.log("[v0] FCM: Mensaje recibido en primer plano:", payload)
      callback(payload)
    })

    return unsubscribe
  } catch (error) {
    console.error("[v0] FCM: Error al configurar listener:", error)
    return () => {}
  }
}

/**
 * Verifica si FCM está disponible y configurado
 */
export function isFCMAvailable(): boolean {
  return !!(
    FIREBASE_CONFIG.apiKey &&
    FIREBASE_CONFIG.projectId &&
    "Notification" in window &&
    "serviceWorker" in navigator
  )
}
