import { PushNotifications } from "@capacitor/push-notifications"
import { Capacitor } from "@capacitor/core"
import { createClient } from "@/lib/supabase/client"

export interface FCMNativeService {
  initialize: () => Promise<void>
  requestPermission: () => Promise<boolean>
  getToken: () => Promise<string | null>
  onNotificationReceived: (callback: (notification: any) => void) => void
  saveFCMToken: (token: string) => Promise<void>
}

let isInitialized = false

export const fcmNative: FCMNativeService = {
  /**
   * Inicializa el servicio de notificaciones push nativas
   */
  async initialize() {
    if (!Capacitor.isNativePlatform()) {
      console.log("[v0] FCM Nativo solo disponible en plataformas nativas")
      return
    }

    if (isInitialized) {
      console.log("[v0] FCM Nativo ya está inicializado")
      return
    }

    try {
      // Registrar listeners de notificaciones
      await PushNotifications.addListener("registration", async (token) => {
        console.log("[v0] FCM Token registrado:", token.value)
        await this.saveFCMToken(token.value)
      })

      await PushNotifications.addListener("registrationError", (error) => {
        console.error("[v0] Error al registrar FCM:", error)
      })

      await PushNotifications.addListener("pushNotificationReceived", (notification) => {
        console.log("[v0] Notificación recibida en foreground:", notification)
      })

      await PushNotifications.addListener("pushNotificationActionPerformed", (notification) => {
        console.log("[v0] Notificación tocada:", notification)
      })

      isInitialized = true
      console.log("[v0] FCM Nativo inicializado correctamente")
      
      // Intentar registrar si ya tenemos permisos
      const permStatus = await PushNotifications.checkPermissions()
      if (permStatus.receive === 'granted') {
        await PushNotifications.register()
      }
      
    } catch (error) {
      console.error("[v0] Error al inicializar FCM Nativo:", error)
    }
  },

  /**
   * Solicita permisos de notificaciones push
   */
  async requestPermission(): Promise<boolean> {
    if (!Capacitor.isNativePlatform()) {
      console.log("[v0] Permisos de notificaciones solo en plataformas nativas")
      return false
    }

    try {
      const result = await PushNotifications.requestPermissions()

      if (result.receive === "granted") {
        console.log("[v0] Permisos de notificaciones concedidos")
        // Registrar para recibir notificaciones
        await PushNotifications.register()
        return true
      } else {
        console.log("[v0] Permisos de notificaciones denegados")
        return false
      }
    } catch (error) {
      console.error("[v0] Error al solicitar permisos:", error)
      return false
    }
  },

  /**
   * Obtiene el token FCM actual
   */
  async getToken(): Promise<string | null> {
    if (!Capacitor.isNativePlatform()) {
      return null
    }
    // En nativo, el token viene por el evento 'registration'
    return null
  },

  /**
   * Callback cuando se recibe una notificación
   */
  onNotificationReceived(callback: (notification: any) => void) {
    if (!Capacitor.isNativePlatform()) {
      return
    }

    PushNotifications.addListener("pushNotificationReceived", callback)
  },

  /**
   * Guarda el token FCM en la base de datos
   */
  async saveFCMToken(token: string) {
    try {
      const supabase = createClient()
      const {
        data: { user },
      } = await supabase.auth.getUser()

      if (!user) {
        console.log("[v0] No hay usuario logueado para guardar token FCM. Se intentará más tarde.")
        return
      }

      // Obtener company_id del perfil
      const { data: profile } = await supabase
        .from("profiles")
        .select("company_id")
        .eq("id", user.id)
        .single()

      const platform = Capacitor.getPlatform() // 'android' o 'ios'
      
      const { error } = await supabase.from("fcm_tokens").upsert(
        {
          user_id: user.id,
          company_id: profile?.company_id, // Puede ser null si no tiene empresa
          token: token,
          device_type: platform,
          device_info: {
            platform: platform,
            userAgent: navigator.userAgent,
            updatedAt: new Date().toISOString()
          },
          is_active: true,
          last_used_at: new Date().toISOString(),
        },
        {
          onConflict: "token",
        },
      )

      if (error) {
        console.error("[v0] Error al guardar token FCM en BD:", error)
      } else {
        console.log("[v0] Token FCM guardado correctamente en la base de datos para usuario:", user.email)
      }
    } catch (error) {
      console.error("[v0] Excepción al guardar token FCM:", error)
    }
  },
}
