import { PushNotifications } from "@capacitor/push-notifications"
import { Capacitor } from "@capacitor/core"
import { createClient } from "@/lib/supabase/client"

export interface FCMNativeService {
  initialize: () => Promise<void>
  requestPermission: () => Promise<boolean>
  getToken: () => Promise<string | null>
  onNotificationReceived: (callback: (notification: any) => void) => void
  saveFCMToken: (token: string) => Promise<boolean>
  retryPendingToken: () => Promise<void>
}

let isInitialized = false
let pendingToken: string | null = null // Token pendiente de guardar cuando el usuario se loguee

export const fcmNative: FCMNativeService = {
  /**
   * Inicializa el servicio de notificaciones push nativas
   */
  async initialize() {
    console.log("[v0] [FCM-NATIVE] ========== INICIO initialize() ==========")
    console.log("[v0] [FCM-NATIVE] Verificando plataforma nativa...")
    
    if (!Capacitor.isNativePlatform()) {
      console.log("[v0] [FCM-NATIVE] ❌ No es plataforma nativa, saliendo")
      return
    }

    console.log("[v0] [FCM-NATIVE] ✓ Es plataforma nativa:", Capacitor.getPlatform())

    if (isInitialized) {
      console.log("[v0] [FCM-NATIVE] ⚠️ Ya está inicializado, saliendo")
      return
    }

    console.log("[v0] [FCM-NATIVE] Iniciando configuración de listeners...")

    try {
      // Registrar listeners de notificaciones
      console.log("[v0] [FCM-NATIVE] Registrando listener 'registration'...")
      await PushNotifications.addListener("registration", async (token) => {
        console.log("[v0] [FCM-NATIVE] ========== EVENTO: registration ==========")
        console.log("[v0] [FCM-NATIVE] Token recibido:", token.value)
        console.log("[v0] [FCM-NATIVE] Longitud del token:", token.value?.length || 0)
        console.log("[v0] [FCM-NATIVE] Intentando guardar token en BD...")
        
        const saved = await fcmNative.saveFCMToken(token.value)
        
        if (!saved) {
          // Si no se pudo guardar (usuario no logueado), guardarlo para intentar más tarde
          pendingToken = token.value
          console.log("[v0] [FCM-NATIVE] ⚠️ Token NO guardado (usuario no logueado o sin company_id)")
          console.log("[v0] [FCM-NATIVE] Token guardado como pendiente:", pendingToken?.substring(0, 20) + "...")
          console.log("[v0] [FCM-NATIVE] Se intentará guardar cuando el usuario se loguee")
        } else {
          console.log("[v0] [FCM-NATIVE] ✅ Token FCM guardado exitosamente en la base de datos")
          console.log("[v0] [FCM-NATIVE] Disparando evento 'fcm-token-saved'...")
          // Disparar evento personalizado para que los componentes sepan que el token se guardó
          if (typeof window !== 'undefined') {
            const event = new CustomEvent('fcm-token-saved', { detail: { token: token.value } })
            window.dispatchEvent(event)
            console.log("[v0] [FCM-NATIVE] ✓ Evento 'fcm-token-saved' disparado")
          } else {
            console.log("[v0] [FCM-NATIVE] ⚠️ window no disponible, no se puede disparar evento")
          }
        }
        console.log("[v0] [FCM-NATIVE] ========== FIN EVENTO: registration ==========")
      })

      console.log("[v0] [FCM-NATIVE] Registrando listener 'registrationError'...")
      await PushNotifications.addListener("registrationError", (error) => {
        console.error("[v0] [FCM-NATIVE] ========== ERROR EN REGISTRO ==========")
        console.error("[v0] [FCM-NATIVE] Error completo:", JSON.stringify(error, null, 2))
        console.error("[v0] [FCM-NATIVE] Mensaje:", error.message || "Sin mensaje")
        console.error("[v0] [FCM-NATIVE] ========================================")
      })

      console.log("[v0] [FCM-NATIVE] Registrando listener 'pushNotificationReceived'...")
      await PushNotifications.addListener("pushNotificationReceived", (notification) => {
        console.log("[v0] [FCM-NATIVE] ========== NOTIFICACIÓN RECIBIDA (foreground) ==========")
        console.log("[v0] [FCM-NATIVE] Notificación completa:", JSON.stringify(notification, null, 2))
        console.log("[v0] [FCM-NATIVE] Título:", notification.title)
        console.log("[v0] [FCM-NATIVE] Cuerpo:", notification.body)
        console.log("[v0] [FCM-NATIVE] Datos:", notification.data)
        console.log("[v0] [FCM-NATIVE] ========================================================")
      })

      console.log("[v0] [FCM-NATIVE] Registrando listener 'pushNotificationActionPerformed'...")
      await PushNotifications.addListener("pushNotificationActionPerformed", (notification) => {
        console.log("[v0] [FCM-NATIVE] ========== NOTIFICACIÓN TOCADA ==========")
        console.log("[v0] [FCM-NATIVE] Notificación completa:", JSON.stringify(notification, null, 2))
        console.log("[v0] [FCM-NATIVE] Action ID:", notification.actionId)
        console.log("[v0] [FCM-NATIVE] Input value:", notification.inputValue)
        console.log("[v0] [FCM-NATIVE] =========================================")
      })

      isInitialized = true
      console.log("[v0] [FCM-NATIVE] ✅ Todos los listeners registrados correctamente")
      console.log("[v0] [FCM-NATIVE] isInitialized = true")
      
      // Intentar registrar si ya tenemos permisos
      console.log("[v0] [FCM-NATIVE] Verificando permisos existentes...")
      const permStatus = await PushNotifications.checkPermissions()
      console.log("[v0] [FCM-NATIVE] Estado de permisos:", JSON.stringify(permStatus, null, 2))
      
      if (permStatus.receive === 'granted') {
        console.log("[v0] [FCM-NATIVE] ✓ Permisos ya concedidos, registrando push notifications...")
        await PushNotifications.register()
        console.log("[v0] [FCM-NATIVE] ✓ PushNotifications.register() llamado")
      } else {
        console.log("[v0] [FCM-NATIVE] ⚠️ Permisos NO concedidos aún. El usuario debe activarlos manualmente.")
      }
      
      console.log("[v0] [FCM-NATIVE] ========== FIN initialize() ==========")
    } catch (error) {
      console.error("[v0] [FCM-NATIVE] ========== EXCEPCIÓN EN initialize() ==========")
      console.error("[v0] [FCM-NATIVE] Error:", error)
      console.error("[v0] [FCM-NATIVE] Stack:", error instanceof Error ? error.stack : "N/A")
      console.error("[v0] [FCM-NATIVE] ==============================================")
    }
  },

  /**
   * Solicita permisos de notificaciones push
   */
  async requestPermission(): Promise<boolean> {
    console.log("[v0] [FCM-NATIVE] ========== INICIO requestPermission() ==========")
    
    if (!Capacitor.isNativePlatform()) {
      console.log("[v0] [FCM-NATIVE] ❌ No es plataforma nativa")
      return false
    }

    try {
      console.log("[v0] [FCM-NATIVE] Solicitando permisos de notificaciones...")
      const result = await PushNotifications.requestPermissions()
      console.log("[v0] [FCM-NATIVE] Resultado de permisos:", JSON.stringify(result, null, 2))

      if (result.receive === "granted") {
        console.log("[v0] [FCM-NATIVE] ✅ Permisos de notificaciones CONCEDIDOS")
        console.log("[v0] [FCM-NATIVE] Registrando push notifications...")
        // Registrar para recibir notificaciones
        await PushNotifications.register()
        console.log("[v0] [FCM-NATIVE] ✓ PushNotifications.register() llamado después de conceder permisos")
        console.log("[v0] [FCM-NATIVE] ========== FIN requestPermission() ==========")
        return true
      } else {
        console.log("[v0] [FCM-NATIVE] ❌ Permisos de notificaciones DENEGADOS")
        console.log("[v0] [FCM-NATIVE] Estado recibido:", result.receive)
        console.log("[v0] [FCM-NATIVE] ========== FIN requestPermission() ==========")
        return false
      }
    } catch (error) {
      console.error("[v0] [FCM-NATIVE] ========== EXCEPCIÓN EN requestPermission() ==========")
      console.error("[v0] [FCM-NATIVE] Error:", error)
      console.error("[v0] [FCM-NATIVE] Stack:", error instanceof Error ? error.stack : "N/A")
      console.error("[v0] [FCM-NATIVE] ======================================================")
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
    console.log("[v0] [FCM-NATIVE] ========== INICIO saveFCMToken() ==========")
    console.log("[v0] [FCM-NATIVE] Token recibido:", token?.substring(0, 30) + "..." || "null/undefined")
    console.log("[v0] [FCM-NATIVE] Longitud del token:", token?.length || 0)
    
    try {
      console.log("[v0] [FCM-NATIVE] Creando cliente Supabase...")
      const supabase = createClient()
      
      console.log("[v0] [FCM-NATIVE] Obteniendo usuario actual...")
      const {
        data: { user },
        error: userError
      } = await supabase.auth.getUser()

      if (userError) {
        console.error("[v0] [FCM-NATIVE] ❌ Error al obtener usuario:", userError)
        console.error("[v0] [FCM-NATIVE] Mensaje:", userError.message)
        pendingToken = token
        return false
      }

      if (!user) {
        console.log("[v0] [FCM-NATIVE] ⚠️ No hay usuario logueado")
        console.log("[v0] [FCM-NATIVE] Guardando token como pendiente...")
        pendingToken = token // Guardar token pendiente
        console.log("[v0] [FCM-NATIVE] Token pendiente guardado:", pendingToken?.substring(0, 20) + "...")
        console.log("[v0] [FCM-NATIVE] Se intentará guardar cuando el usuario se loguee")
        console.log("[v0] [FCM-NATIVE] ========== FIN saveFCMToken() ==========")
        return false
      }

      console.log("[v0] [FCM-NATIVE] ✅ Usuario encontrado:")
      console.log("[v0] [FCM-NATIVE]   - ID:", user.id)
      console.log("[v0] [FCM-NATIVE]   - Email:", user.email)

      // Obtener company_id del perfil
      console.log("[v0] [FCM-NATIVE] Obteniendo perfil del usuario...")
      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("company_id")
        .eq("id", user.id)
        .single()

      if (profileError) {
        console.error("[v0] [FCM-NATIVE] ❌ Error al obtener perfil:", profileError)
        console.error("[v0] [FCM-NATIVE] Mensaje:", profileError.message)
        pendingToken = token
        return false
      }

      console.log("[v0] [FCM-NATIVE] Perfil obtenido:", JSON.stringify(profile, null, 2))

      const platform = Capacitor.getPlatform() // 'android' o 'ios'
      console.log("[v0] [FCM-NATIVE] Plataforma detectada:", platform)
      
      // Validar que el usuario tenga company_id antes de guardar
      if (!profile?.company_id) {
        console.warn("[v0] [FCM-NATIVE] ⚠️ Usuario sin company_id")
        console.warn("[v0] [FCM-NATIVE] Perfil completo:", JSON.stringify(profile, null, 2))
        console.warn("[v0] [FCM-NATIVE] Guardando token como pendiente...")
        pendingToken = token // Guardar para intentar más tarde
        console.log("[v0] [FCM-NATIVE] ========== FIN saveFCMToken() ==========")
        return false
      }

      console.log("[v0] [FCM-NATIVE] ✅ company_id encontrado:", profile.company_id)

      const deviceInfo = {
        platform: platform,
        userAgent: navigator.userAgent || "unknown",
        updatedAt: new Date().toISOString()
      }

      console.log("[v0] [FCM-NATIVE] Preparando datos para upsert:")
      console.log("[v0] [FCM-NATIVE]   - user_id:", user.id)
      console.log("[v0] [FCM-NATIVE]   - company_id:", profile.company_id)
      console.log("[v0] [FCM-NATIVE]   - token:", token?.substring(0, 30) + "...")
      console.log("[v0] [FCM-NATIVE]   - device_type:", platform)
      console.log("[v0] [FCM-NATIVE]   - device_info:", JSON.stringify(deviceInfo, null, 2))

      console.log("[v0] [FCM-NATIVE] Ejecutando upsert en tabla fcm_tokens...")
      const { error } = await supabase.from("fcm_tokens").upsert(
        {
          user_id: user.id,
          company_id: profile.company_id,
          token: token,
          device_type: platform,
          device_info: JSON.stringify(deviceInfo),
          is_active: true,
          last_used_at: new Date().toISOString(),
        },
        {
          onConflict: "user_id,token", // Debe coincidir con el UNIQUE constraint de la BD
        },
      )

      if (error) {
        console.error("[v0] [FCM-NATIVE] ========== ERROR AL GUARDAR TOKEN ==========")
        console.error("[v0] [FCM-NATIVE] Error completo:", JSON.stringify(error, null, 2))
        console.error("[v0] [FCM-NATIVE] Mensaje:", error.message)
        console.error("[v0] [FCM-NATIVE] Código:", error.code)
        console.error("[v0] [FCM-NATIVE] Detalles:", error.details)
        console.error("[v0] [FCM-NATIVE] Hint:", error.hint)
        console.error("[v0] [FCM-NATIVE] ==========================================")
        console.log("[v0] [FCM-NATIVE] ========== FIN saveFCMToken() ==========")
        return false
      } else {
        console.log("[v0] [FCM-NATIVE] ✅ Token FCM guardado correctamente en la base de datos")
        console.log("[v0] [FCM-NATIVE] Usuario:", user.email)
        console.log("[v0] [FCM-NATIVE] Company ID:", profile.company_id)
        console.log("[v0] [FCM-NATIVE] Limpiando token pendiente...")
        pendingToken = null // Limpiar token pendiente si se guardó correctamente
        console.log("[v0] [FCM-NATIVE] Token pendiente limpiado")
        console.log("[v0] [FCM-NATIVE] ========== FIN saveFCMToken() ==========")
        return true
      }
    } catch (error) {
      console.error("[v0] [FCM-NATIVE] ========== EXCEPCIÓN EN saveFCMToken() ==========")
      console.error("[v0] [FCM-NATIVE] Error:", error)
      console.error("[v0] [FCM-NATIVE] Tipo:", error instanceof Error ? error.constructor.name : typeof error)
      console.error("[v0] [FCM-NATIVE] Mensaje:", error instanceof Error ? error.message : "N/A")
      console.error("[v0] [FCM-NATIVE] Stack:", error instanceof Error ? error.stack : "N/A")
      console.error("[v0] [FCM-NATIVE] ===============================================")
      console.log("[v0] [FCM-NATIVE] ========== FIN saveFCMToken() ==========")
      return false
    }
  },

  /**
   * Intenta guardar el token pendiente (si existe) cuando el usuario se loguea
   */
  async retryPendingToken() {
    console.log("[v0] [FCM-NATIVE] ========== INICIO retryPendingToken() ==========")
    
    if (pendingToken) {
      console.log("[v0] [FCM-NATIVE] ✓ Token pendiente encontrado")
      console.log("[v0] [FCM-NATIVE] Token pendiente:", pendingToken?.substring(0, 30) + "...")
      console.log("[v0] [FCM-NATIVE] Intentando guardar token pendiente después del login...")
      
      const saved = await fcmNative.saveFCMToken(pendingToken)
      
      if (saved) {
        console.log("[v0] [FCM-NATIVE] ✅ Token pendiente guardado exitosamente")
        pendingToken = null
        console.log("[v0] [FCM-NATIVE] Token pendiente limpiado")
      } else {
        console.log("[v0] [FCM-NATIVE] ⚠️ No se pudo guardar el token pendiente aún")
        console.log("[v0] [FCM-NATIVE] El token seguirá pendiente para el próximo intento")
      }
    } else {
      console.log("[v0] [FCM-NATIVE] ℹ️ No hay token pendiente para guardar")
    }
    
    console.log("[v0] [FCM-NATIVE] ========== FIN retryPendingToken() ==========")
  },
}
