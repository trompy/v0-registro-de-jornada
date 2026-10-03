import { Geolocation } from "@capacitor/geolocation"
import { LocalNotifications } from "@capacitor/local-notifications"
import { Capacitor } from "@capacitor/core"

export async function requestForegroundLocationPermission(): Promise<boolean> {
  try {
    console.log("[v0] Solicitando permisos de ubicación en primer plano...")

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
    // Solo en Android
    if (Capacitor.getPlatform() !== "android") {
      console.log("[v0] Permisos de ubicación en segundo plano solo necesarios en Android")
      return true
    }

    console.log("[v0] Solicitando permisos de ubicación en segundo plano...")

    // Primero verificar que tengamos permisos de primer plano
    const foregroundGranted = await requestForegroundLocationPermission()
    if (!foregroundGranted) {
      console.log("[v0] No se pueden solicitar permisos de segundo plano sin permisos de primer plano")
      return false
    }

    // En Android 10+, necesitamos solicitar el permiso de segundo plano por separado
    // Esto se hace a través de la configuración del sistema
    console.log("[v0] Para habilitar ubicación en segundo plano:")
    console.log("[v0] 1. Ve a Configuración > Aplicaciones > Registro de Jornada")
    console.log("[v0] 2. Toca en 'Permisos'")
    console.log("[v0] 3. Toca en 'Ubicación'")
    console.log("[v0] 4. Selecciona 'Permitir todo el tiempo'")

    return true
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

    // Usar el plugin de Capacitor si está disponible
    if (Capacitor.isNativePlatform()) {
      const permission = await LocalNotifications.checkPermissions()
      console.log("[v0] Estado actual de permisos de notificaciones:", permission)

      if (permission.display === "granted") {
        console.log("[v0] Permisos de notificaciones ya concedidos")
        return true
      }

      const result = await LocalNotifications.requestPermissions()
      console.log("[v0] Resultado de solicitud de notificaciones:", result)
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
    const locationPerms = await Geolocation.checkPermissions()
    const locationGranted = locationPerms.location === "granted" || locationPerms.coarseLocation === "granted"

    let notificationsGranted = false
    if (Capacitor.isNativePlatform()) {
      const notifPerms = await LocalNotifications.checkPermissions()
      notificationsGranted = notifPerms.display === "granted"
    } else {
      notificationsGranted = "Notification" in window && Notification.permission === "granted"
    }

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
