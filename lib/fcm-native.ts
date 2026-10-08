import { PushNotifications } from "@capacitor/push-notifications"
import { Capacitor } from "@capacitor/core"
import { createClient } from "@/lib/supabase/client"

export interface FCMNativeService {
  initialize: () => Promise<void>
  requestPermission: () => Promise<boolean>
  getToken: () => Promise<string | null>
  onNotificationReceived: (callback: (notification: any) => void) => void
  saveFCMToken: (token: string, deviceType?: string) => Promise<void>
  retrySaveToken: () => Promise<void>
  registerHuaweiToken: () => Promise<void>
}

let isInitialized = false
let pendingToken: string | null = null

export const fcmNative: FCMNativeService = {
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
      console.log("[v0] FCM Native: Iniciando configuración...")
      console.log("[v0] FCM Native: Plataforma detectada:", Capacitor.getPlatform())

      // Registrar listeners de notificaciones
      await PushNotifications.addListener("registration", async (token) => {
        console.log("[v0] FCM Native: Token registrado exitosamente!")
        console.log("[v0] FCM Native: Token primeros 20 chars:", token.value.substring(0, 20))
        await this.saveFCMToken(token.value)
      })

      await PushNotifications.addListener("registrationError", (error) => {
        console.error("[v0] FCM Native: Error al registrar:", JSON.stringify(error))
      })

      await PushNotifications.addListener("pushNotificationReceived", (notification) => {
        console.log("[v0] FCM Native: Notificación recibida en foreground:", notification)
        console.log("[v0] FCM Native: Título:", notification.title)
        console.log("[v0] FCM Native: Cuerpo:", notification.body)
      })

      await PushNotifications.addListener("pushNotificationActionPerformed", (notification) => {
        console.log("[v0] FCM Native: Notificación tocada:", notification)
      })

      isInitialized = true
      console.log("[v0] FCM Native: Inicialización completa")

      // Intentar registrar si ya tenemos permisos
      const permStatus = await PushNotifications.checkPermissions()
      console.log("[v0] FCM Native: Estado de permisos:", JSON.stringify(permStatus))

      if (permStatus.receive === "granted") {
        console.log("[v0] FCM Native: Permisos concedidos, registrando...")
        await PushNotifications.register()
      } else {
        console.log("[v0] FCM Native: Permisos no concedidos, esperando solicitud del usuario")
      }

      // Huawei Push Kit: alternativa a FCM en dispositivos Huawei (P40 sin Play Services)
      void this.registerHuaweiToken()
    } catch (error) {
      console.error("[v0] FCM Native: Error crítico en inicialización:", error)
    }
  },

  /**
   * Intenta obtener y guardar el token de Huawei Push Kit (HMS).
   * No falla la inicialización si el dispositivo no es Huawei o no está configurado.
   */
  async registerHuaweiToken() {
    if (!Capacitor.isNativePlatform()) return
    try {
      const { default: huaweiPush } = await import("@/lib/huawei-push")
      const { token } = await huaweiPush.getToken()
      if (token) {
        console.log("[v0] Huawei Push: token obtenido:", token.substring(0, 16) + "...")
        await this.saveFCMToken(token, "huawei")
      }
    } catch (e: any) {
      // Normal en dispositivos no Huawei o sin agconnect-services.json
      console.log("[v0] Huawei Push no disponible:", e?.message ?? e)
    }
  },

  async requestPermission(): Promise<boolean> {
    if (!Capacitor.isNativePlatform()) {
      console.log("[v0] FCM Native: Permisos solo en plataformas nativas")
      return false
    }

    try {
      console.log("[v0] FCM Native: Solicitando permisos...")
      const result = await PushNotifications.requestPermissions()
      console.log("[v0] FCM Native: Resultado de permisos:", JSON.stringify(result))

      if (result.receive === "granted") {
        console.log("[v0] FCM Native: Permisos concedidos, registrando dispositivo...")
        await PushNotifications.register()
        return true
      } else {
        console.log("[v0] FCM Native: Permisos denegados por el usuario")
        return false
      }
    } catch (error) {
      console.error("[v0] FCM Native: Error al solicitar permisos:", error)
      return false
    }
  },

  async getToken(): Promise<string | null> {
    if (!Capacitor.isNativePlatform()) {
      return null
    }
    return null
  },

  onNotificationReceived(callback: (notification: any) => void) {
    if (!Capacitor.isNativePlatform()) {
      return
    }
    PushNotifications.addListener("pushNotificationReceived", callback)
  },

  async saveFCMToken(token: string, deviceType?: string) {
    try {
      console.log("[v0] FCM Native: Intentando guardar token en BD...")

      const supabase = createClient()
      const {
        data: { user },
      } = await supabase.auth.getUser()

      if (!user) {
        console.log("[v0] FCM Native: No hay usuario logueado. Token guardado para reintento.")
        pendingToken = token
        return
      }

      console.log("[v0] FCM Native: Usuario detectado:", user.email)

      if (token === pendingToken) {
        pendingToken = null
      }

      const { data: profile } = await supabase.from("profiles").select("company_id").eq("id", user.id).single()
      console.log("[v0] FCM Native: Company ID:", profile?.company_id)

      const platform = Capacitor.getPlatform()
      console.log("[v0] FCM Native: Plataforma para BD:", platform)

      const tokenData = {
        user_id: user.id,
        company_id: profile?.company_id,
        token: token,
        device_type: deviceType ?? platform,
        device_info: JSON.stringify({
          platform: platform,
          userAgent: navigator.userAgent,
          updatedAt: new Date().toISOString(),
          capacitorPlatform: Capacitor.getPlatform(),
          isNative: Capacitor.isNativePlatform(),
        }),
        is_active: true,
        last_used_at: new Date().toISOString(),
      }

      console.log("[v0] FCM Native: Datos a guardar:", JSON.stringify(tokenData, null, 2))

      // La tabla tiene UNIQUE(user_id, token) → el onConflict debe ser esa combinación
      const { error } = await supabase.from("fcm_tokens").upsert(tokenData, {
        onConflict: "user_id,token",
      })

      if (error) {
        console.error("[v0] FCM Native: Error al guardar en BD:", error)
      } else {
        console.log("[v0] FCM Native: Token guardado exitosamente en BD")
        console.log("[v0] FCM Native: Usuario:", user.email, "Platform:", platform)
      }
    } catch (error) {
      console.error("[v0] FCM Native: Excepción al guardar token:", error)
    }
  },

  async retrySaveToken() {
    if (pendingToken) {
      console.log("[v0] FCM Native: Reintentando guardar token pendiente...")
      await this.saveFCMToken(pendingToken)
    } else {
      console.log("[v0] FCM Native: No hay token pendiente para reintentar")
    }
  },
}
