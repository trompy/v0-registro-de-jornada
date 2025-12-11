import { createBrowserClient } from "@supabase/ssr"
import { getVapidKey } from "@/app/actions/get-vapid-key"
import { Capacitor } from "@capacitor/core"

// Configuración de Firebase (el usuario debe reemplazar con sus propias credenciales)
const FIREBASE_CONFIG = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
}

let messagingInstance: any = null

/**
 * Registra el Service Worker para notificaciones push en web
 */
async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  try {
    if (!("serviceWorker" in navigator)) {
      console.log("[v0] FCM: Service Worker no soportado")
      return null
    }

    // Registrar Service Worker para FCM
    const registration = await navigator.serviceWorker.register("/firebase-messaging-sw.js", {
      scope: "/",
    })
    
    console.log("[v0] FCM: Service Worker registrado:", registration.scope)
    return registration
  } catch (error) {
    console.error("[v0] FCM: Error al registrar Service Worker:", error)
    // Intentar registrar un Service Worker genérico si el específico falla
    try {
      const registration = await navigator.serviceWorker.register("/sw.js", { scope: "/" })
      console.log("[v0] FCM: Service Worker genérico registrado")
      return registration
    } catch (e) {
      console.warn("[v0] FCM: No se pudo registrar Service Worker, continuando sin él")
      return null
    }
  }
}

/**
 * Inicializa Firebase Cloud Messaging
 * Requiere firebase/app y firebase/messaging instalados
 * Soporta web (con Service Worker) y Android nativo (con Capacitor)
 */
export async function initializeFCM() {
  try {
    // Si es Android nativo, no inicializar FCM web
    if (Capacitor.isNativePlatform()) {
      console.log("[v0] FCM: Plataforma nativa detectada, usando Capacitor Push Notifications")
      return null
    }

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

    // Registrar Service Worker para web
    await registerServiceWorker()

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
    console.log("[v0] FCM: Inicializado correctamente (Web)")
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

    const vapidKey = await getVapidKey()
    
    if (!vapidKey) {
      console.error("[v0] FCM: VAPID Key no encontrada")
      return null
    }

    // Obtener token
    const { getToken } = await import("firebase/messaging")
    const token = await getToken(messagingInstance, {
      vapidKey: vapidKey,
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
 * Solicita token FCM para Android nativo usando Capacitor
 */
export async function requestFCMTokenNative(): Promise<string | null> {
  if (!Capacitor.isNativePlatform()) {
    console.log("[v0] FCM: requestFCMTokenNative solo disponible en plataformas nativas")
    return null
  }

  try {
    const { PushNotifications } = await import("@capacitor/push-notifications")
    
    // Verificar permisos
    const permStatus = await PushNotifications.checkPermissions()
    if (permStatus.receive !== 'granted') {
      const result = await PushNotifications.requestPermissions()
      if (result.receive !== 'granted') {
        console.log("[v0] FCM: Permisos de notificaciones denegados en Android")
        return null
      }
    }

    // Registrar para recibir token
    await PushNotifications.register()
    
    // El token se recibirá en el listener 'registration'
    // Retornamos null porque el token viene asíncronamente
    console.log("[v0] FCM: Registrado para recibir token FCM en Android")
    return "pending-native-token"
  } catch (error) {
    console.error("[v0] FCM: Error al solicitar token nativo:", error)
    return null
  }
}

/**
 * Configura listeners globales de notificaciones para Android
 */
export function setupNativeNotificationListeners() {
  if (!Capacitor.isNativePlatform()) {
    return
  }

  import("@capacitor/push-notifications").then(({ PushNotifications }) => {
    // Listener para cuando se recibe el token
    PushNotifications.addListener("registration", async (token) => {
      console.log("[v0] FCM: Token nativo recibido:", token.value)
      // El token se guardará automáticamente en fcm-native.ts
    })

    // Listener para errores de registro
    PushNotifications.addListener("registrationError", (error) => {
      console.error("[v0] FCM: Error al registrar token nativo:", error)
    })

    // Listener para notificaciones recibidas en foreground
    PushNotifications.addListener("pushNotificationReceived", (notification) => {
      console.log("[v0] FCM: Notificación recibida en foreground (Android):", notification)
    })

    // Listener para cuando se toca una notificación
    PushNotifications.addListener("pushNotificationActionPerformed", (notification) => {
      console.log("[v0] FCM: Notificación tocada (Android):", notification)
    })
  })
}

/**
 * Verifica si FCM está disponible y configurado
 * Detecta automáticamente la plataforma (web vs Android)
 */
export function isFCMAvailable(): boolean {
  // Para Android nativo, siempre está disponible si Capacitor está configurado
  if (Capacitor.isNativePlatform()) {
    return true
  }

  // Para web, verificar requisitos
  return !!(
    FIREBASE_CONFIG.apiKey &&
    FIREBASE_CONFIG.projectId &&
    "Notification" in window &&
    "serviceWorker" in navigator
  )
}
