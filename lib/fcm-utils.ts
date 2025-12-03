import { createBrowserClient } from "@supabase/ssr"
import { getVapidKey } from "@/app/actions/get-vapid-key"
import { Capacitor } from "@capacitor/core"
import { PushNotifications } from "@capacitor/push-notifications"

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
let capacitorListenersAdded = false

function isNativePlatform(): boolean {
  const isNative = Capacitor.isNativePlatform()
  const platform = Capacitor.getPlatform()
  console.log("[v0] FCM: Platform detection ->", { isNative, platform })
  return isNative
}

if (isNativePlatform()) {
  console.log("[v0] FCM Native: Configurando listeners globales...")

  PushNotifications.addListener("registration", (token) => {
    console.log("[v0] FCM Native: Token recibido:", token.value.substring(0, 20) + "...")
  })

  PushNotifications.addListener("registrationError", (error) => {
    console.error("[v0] FCM Native: Error al obtener token:", error)
  })

  // Listener para notificaciones en primer plano
  PushNotifications.addListener("pushNotificationReceived", (notification) => {
    console.log("[v0] FCM Native: Notificación recibida en primer plano:", notification)

    // Mostrar notificación local
    PushNotifications.createChannel({
      id: "default",
      name: "Default",
      description: "Default notification channel",
      importance: 5,
      visibility: 1,
      sound: "default",
      vibration: true,
    })
      .then(() => {
        // Notificación ya se muestra automáticamente en Android
        console.log("[v0] FCM Native: Notificación mostrada")
      })
      .catch((error) => {
        console.error("[v0] FCM Native: Error al crear canal:", error)
      })
  })

  // Listener para cuando el usuario hace clic en una notificación
  PushNotifications.addListener("pushNotificationActionPerformed", (notification) => {
    console.log("[v0] FCM Native: Notificación clickeada:", notification)
    // Aquí puedes navegar a una ruta específica si es necesario
  })

  capacitorListenersAdded = true
  console.log("[v0] FCM Native: Listeners configurados")
}

async function initializeFCMNative(): Promise<boolean> {
  try {
    console.log("[v0] FCM Native: Solicitando permisos...")

    // Verificar permisos actuales
    const permStatus = await PushNotifications.checkPermissions()

    if (permStatus.receive === "prompt" || permStatus.receive === "prompt-with-rationale") {
      // Solicitar permisos
      const result = await PushNotifications.requestPermissions()
      if (result.receive === "denied") {
        console.log("[v0] FCM Native: Permisos denegados")
        return false
      }
    } else if (permStatus.receive === "denied") {
      console.log("[v0] FCM Native: Permisos previamente denegados")
      return false
    }

    console.log("[v0] FCM Native: Registrando para notificaciones...")
    await PushNotifications.register()
    console.log("[v0] FCM Native: Registrado para notificaciones")

    return true
  } catch (error) {
    console.error("[v0] FCM Native: Error al inicializar:", error)
    return false
  }
}

/**
 * Inicializa Firebase Cloud Messaging
 * Requiere firebase/app y firebase/messaging instalados
 */
export async function initializeFCM() {
  if (isNativePlatform()) {
    return await initializeFCMNative()
  }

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

    console.log("[v0] FCM: Registrando Service Worker...")
    try {
      const registration = await navigator.serviceWorker.register("/firebase-messaging-sw.js", {
        scope: "/",
      })
      console.log("[v0] FCM: Service Worker registrado:", registration.scope)

      // Esperar a que el SW esté activo
      if (registration.installing) {
        console.log("[v0] FCM: SW instalándose, esperando...")
        await new Promise<void>((resolve) => {
          const sw = registration.installing
          sw?.addEventListener("statechange", () => {
            if (sw.state === "activated") {
              console.log("[v0] FCM: SW activado")
              resolve()
            }
          })
        })
      } else if (registration.waiting) {
        console.log("[v0] FCM: SW esperando, activando...")
        await registration.update()
      } else {
        console.log("[v0] FCM: SW ya está activo")
      }
    } catch (swError) {
      console.error("[v0] FCM: Error registrando Service Worker:", swError)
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

async function getExistingNativeToken(): Promise<string | null> {
  try {
    // Intentar obtener el token de algún almacenamiento local si es posible
    // Por ahora, solo retornaremos null y dejaremos que el sistema lo maneje
    return null
  } catch {
    return null
  }
}

async function requestFCMTokenNative(): Promise<string | null> {
  return new Promise((resolve) => {
    let resolved = false

    const tokenListener = PushNotifications.addListener("registration", (token) => {
      console.log("[v0] FCM Native: Token obtenido para esta petición:", token.value.substring(0, 20) + "...")
      if (!resolved) {
        resolved = true
        tokenListener.remove()
        resolve(token.value)
      }
    })

    const errorListener = PushNotifications.addListener("registrationError", (error) => {
      console.error("[v0] FCM Native: Error al obtener token:", error)
      if (!resolved) {
        resolved = true
        errorListener.remove()
        resolve(null)
      }
    })

    // Timeout de 10 segundos
    setTimeout(() => {
      if (!resolved) {
        console.error("[v0] FCM Native: Timeout esperando token")
        resolved = true
        tokenListener.remove()
        errorListener.remove()
        resolve(null)
      }
    }, 10000)
  })
}

/**
 * Solicita permiso para notificaciones y obtiene el token FCM
 */
export async function requestFCMToken(): Promise<string | null> {
  try {
    if (isNativePlatform()) {
      const initialized = await initializeFCMNative()
      if (!initialized) {
        return null
      }
      return await requestFCMTokenNative()
    }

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

    let deviceType = "web"
    const isNative = isNativePlatform()
    const capacitorPlatform = Capacitor.getPlatform()
    console.log("[v0] FCM: Guardando token - Platform info:", {
      isNative,
      capacitorPlatform,
      userAgent: navigator.userAgent,
    })

    if (isNative) {
      const platform = Capacitor.getPlatform()
      deviceType = platform === "ios" ? "ios" : platform === "android" ? "android" : "web"
      console.log("[v0] FCM: Detectado como nativo:", deviceType)
    } else {
      deviceType = /iPhone|iPad|iPod/.test(navigator.userAgent)
        ? "ios"
        : /Android/.test(navigator.userAgent)
          ? "android"
          : "web"
      console.log("[v0] FCM: Detectado desde User Agent:", deviceType)
    }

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

async function onForegroundMessageNative(callback: (payload: any) => void) {
  // Los listeners ya están configurados globalmente
  return () => {}
}

/**
 * Configura el listener para mensajes en primer plano
 */
export async function onForegroundMessage(callback: (payload: any) => void) {
  try {
    if (isNativePlatform()) {
      console.log("[v0] FCM Native: Listeners ya configurados globalmente")
      return () => {}
    }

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
  if (isNativePlatform()) {
    return true
  }

  const hasApiKey = !!FIREBASE_CONFIG.apiKey
  const hasProjectId = !!FIREBASE_CONFIG.projectId
  const hasNotification = "Notification" in window
  const hasServiceWorker = "serviceWorker" in navigator

  console.log("[v0] FCM Availability Check:", {
    hasApiKey,
    hasProjectId,
    hasNotification,
    hasServiceWorker,
    apiKey: FIREBASE_CONFIG.apiKey ? `${FIREBASE_CONFIG.apiKey.substring(0, 10)}...` : "MISSING",
    projectId: FIREBASE_CONFIG.projectId || "MISSING",
  })

  return !!(hasApiKey && hasProjectId && hasNotification && hasServiceWorker)
}
