import { Geolocation } from "@capacitor/geolocation"
import { LocalNotifications } from "@capacitor/local-notifications"
import { Capacitor } from "@capacitor/core"
import { App } from "@capacitor/app"

function isNativePlatform(): boolean {
  return Capacitor.isNativePlatform()
}

export async function requestForegroundLocationPermission(): Promise<boolean> {
  try {
    console.log("[v0] Solicitando permisos de ubicación en primer plano...")

    if (!isNativePlatform()) {
      console.log("[v0] Plataforma web detectada, usando API del navegador")

      if (!("geolocation" in navigator)) {
        console.log("[v0] Geolocalización no disponible en este navegador")
        return false
      }

      // En web, no necesitamos solicitar permisos explícitos
      // El navegador lo hace automáticamente cuando se usa
      return true
    }

    const permissions = await Geolocation.checkPermissions()
    console.log("[v0] Estado actual de permisos:", permissions)

    if (permissions.location === "granted" || permissions.coarseLocation === "granted") {
      console.log("[v0] Permisos de ubicación ya concedidos")
      return true
    }

    if (permissions.location === "prompt" || permissions.location === "denied") {
      console.log("[v0] Solicitando permisos de ubicación al usuario...")
      const result = await Geolocation.requestPermissions()
      console.log("[v0] Resultado de solicitud:", result)

      if (result.location === "granted" || result.coarseLocation === "granted") {
        console.log("[v0] Permisos de ubicación concedidos")
        return true
      }
    }

    console.log("[v0] Permisos de ubicación no concedidos")
    return false
  } catch (error) {
    console.error("[v0] Error al solicitar permisos de ubicación:", error)
    return false
  }
}

export async function requestBackgroundLocationPermission(): Promise<boolean> {
  try {
    if (!isNativePlatform()) {
      console.log("[v0] Permisos de ubicación en segundo plano no disponibles en web")
      return true
    }

    // Solo en Android
    if (Capacitor.getPlatform() !== "android") {
      console.log("[v0] Permisos de ubicación en segundo plano solo necesarios en Android")
      return true
    }

    console.log("[v0] Solicitando permisos de ubicación en segundo plano...")

    // Primero asegurarse de que tenemos permisos de primer plano
    const foregroundGranted = await requestForegroundLocationPermission()
    if (!foregroundGranted) {
      console.log("[v0] No se pueden solicitar permisos de segundo plano sin permisos de primer plano")
      return false
    }

    // Intentar usar el plugin de BackgroundGeolocation para solicitar permisos
    try {
      const BackgroundGeolocation = await import("@capacitor-community/background-geolocation")
      const permissions = await BackgroundGeolocation.BackgroundGeolocation.requestPermissions()
      console.log("[v0] Resultado de permisos de BackgroundGeolocation:", permissions)

      if (permissions && permissions.location === "granted") {
        console.log("[v0] ✅ Permisos de ubicación en segundo plano concedidos")
        return true
      } else {
        console.log("[v0] ⚠️ Permisos de ubicación en segundo plano no concedidos")

        // En Android 10+, mostrar diálogo y abrir configuración
        if (Capacitor.getPlatform() === "android") {
          const message =
            "Para que el fichaje automático funcione en segundo plano, necesitas otorgar el permiso de ubicación 'Siempre'.\n\n" +
            "¿Quieres abrir la configuración de la app ahora?"

          if (confirm(message)) {
            try {
              // Intentar abrir la configuración de la app
              await App.openUrl({ url: "app-settings:" })
              console.log("[v0] Abriendo configuración de la app...")
            } catch (error) {
              console.log("[v0] No se pudo abrir configuración automáticamente")
              console.log("[v0] El usuario debe ir manualmente a:")
              console.log("[v0] Configuración > Aplicaciones > Registro de Jornada > Permisos > Ubicación")
              console.log("[v0] Y seleccionar 'Permitir todo el tiempo'")
            }
          }
        }

        return false
      }
    } catch (bgError) {
      console.log("[v0] Plugin BackgroundGeolocation no disponible, usando método alternativo")

      // Fallback: mostrar instrucciones al usuario
      console.log("[v0] Para habilitar ubicación en segundo plano:")
      console.log("[v0] 1. Ve a Configuración > Aplicaciones > Registro de Jornada")
      console.log("[v0] 2. Toca en 'Permisos'")
      console.log("[v0] 3. Toca en 'Ubicación'")
      console.log("[v0] 4. Selecciona 'Permitir todo el tiempo'")

      // En Android 10+, el permiso de segundo plano se solicita automáticamente
      // después de conceder el de primer plano, pero puede requerir acción manual
      return false
    }
  } catch (error) {
    console.error("[v0] Error al solicitar permisos de ubicación en segundo plano:", error)
    return false
  }
}

export async function requestLocationPermission(): Promise<boolean> {
  return await requestForegroundLocationPermission()
}

export function hasBackgroundLocationPermission(): boolean {
  return "geolocation" in navigator
}

export async function requestNotificationPermission(): Promise<boolean> {
  try {
    console.log("[v0] Solicitando permisos de notificaciones...")

    if (isNativePlatform()) {
      // En Android 13+ (API 33+), usar PushNotifications para solicitar POST_NOTIFICATIONS
      if (Capacitor.getPlatform() === "android") {
        try {
          const { PushNotifications } = await import("@capacitor/push-notifications")

          const permission = await PushNotifications.checkPermissions()
          console.log("[v0] Estado actual de permisos de push notifications:", permission)

          if (permission.receive === "granted") {
            console.log("[v0] Permisos de notificaciones push ya concedidos")
            return true
          }

          const result = await PushNotifications.requestPermissions()
          console.log("[v0] Resultado de solicitud de push notifications:", result)

          if (result.receive === "granted") {
            console.log("[v0] ✅ Permisos de notificaciones push concedidos")
            return true
          } else {
            console.log("[v0] ⚠️ Permisos de notificaciones push no concedidos")
            return false
          }
        } catch (pushError) {
          console.log("[v0] Error con PushNotifications, usando LocalNotifications como fallback:", pushError)
        }
      }

      // Fallback: usar LocalNotifications (para notificaciones locales)
      const permission = await LocalNotifications.checkPermissions()
      console.log("[v0] Estado actual de permisos de notificaciones locales:", permission)

      if (permission.display === "granted") {
        console.log("[v0] Permisos de notificaciones locales ya concedidos")
        return true
      }

      const result = await LocalNotifications.requestPermissions()
      console.log("[v0] Resultado de solicitud de notificaciones locales:", result)
      return result.display === "granted"
    }

    // Fallback para web
    if (!("Notification" in window)) {
      console.log("[v0] Notificaciones no disponibles en este dispositivo")
      return false
    }

    if (Notification.permission === "granted") {
      console.log("[v0] Permiso de notificaciones ya concedido")
      return true
    }

    if (Notification.permission === "denied") {
      console.log("[v0] Permisos de notificaciones denegados")
      console.log("[v0] ⚠️ El usuario ha bloqueado las notificaciones para este sitio.")
      console.log(
        "[v0] Para activarlas, haz clic en el icono del candado en la barra de direcciones y selecciona 'Permitir' en Notificaciones.",
      )
      return false
    }

    const permission = await Notification.requestPermission()
    console.log("[v0] Resultado de solicitud de notificaciones:", permission)
    return permission === "granted"
  } catch (error) {
    console.error("[v0] Error al solicitar permisos de notificaciones:", error)
    return false
  }
}

export async function requestAllPermissions(): Promise<{
  location: boolean
  backgroundLocation: boolean
  notifications: boolean
}> {
  console.log("[v0] Solicitando todos los permisos necesarios...")

  const location = await requestForegroundLocationPermission()
  const notifications = await requestNotificationPermission()

  // Solo solicitar permisos de segundo plano si los de primer plano fueron concedidos
  let backgroundLocation = false
  if (location) {
    backgroundLocation = await requestBackgroundLocationPermission()
  }

  const results = {
    location,
    backgroundLocation,
    notifications,
  }

  console.log("[v0] Resultado de solicitud de permisos:", results)
  return results
}

export async function checkAllPermissions(): Promise<{
  location: boolean
  notifications: boolean
}> {
  try {
    if (!isNativePlatform()) {
      return {
        location: "geolocation" in navigator,
        notifications: "Notification" in window && Notification.permission === "granted",
      }
    }

    const locationPerms = await Geolocation.checkPermissions()
    const locationGranted = locationPerms.location === "granted" || locationPerms.coarseLocation === "granted"

    const notifPerms = await LocalNotifications.checkPermissions()
    const notificationsGranted = notifPerms.display === "granted"

    return {
      location: locationGranted,
      notifications: notificationsGranted,
    }
  } catch (error) {
    console.error("[v0] Error al verificar permisos:", error)
    return {
      location: false,
      notifications: false,
    }
  }
}
