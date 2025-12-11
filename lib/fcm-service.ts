// Servicio completo de FCM para enviar notificaciones desde Edge Functions
import { createClient } from "@supabase/supabase-js"

interface FCMNotification {
  title: string
  body: string
  userId?: string
  userIds?: string[]
  data?: Record<string, string>
  icon?: string
  badge?: string
  click_action?: string
}

export async function sendFCMNotification(notification: FCMNotification) {
  const supabaseUrl = process.env.SUPABASE_SUPABASE_URL!
  const supabaseServiceKey = process.env.SUPABASE_SUPABASE_SERVICE_ROLE_KEY!
  const serverKey = process.env.FIREBASE_SERVER_KEY!

  if (!serverKey) {
    console.error("[FCM Service] FIREBASE_SERVER_KEY no configurado")
    return { success: false, error: "Server key no configurado" }
  }

  const supabase = createClient(supabaseUrl, supabaseServiceKey)

  try {
    // Obtener tokens FCM de los usuarios objetivo
    let query = supabase.from("fcm_tokens").select("token, user_id").eq("is_active", true)

    if (notification.userId) {
      query = query.eq("user_id", notification.userId)
    } else if (notification.userIds && notification.userIds.length > 0) {
      query = query.in("user_id", notification.userIds)
    } else {
      console.error("[FCM Service] Debe proporcionar userId o userIds")
      return { success: false, error: "No se especificaron destinatarios" }
    }

    const { data: tokens, error: tokensError } = await query

    if (tokensError) {
      console.error("[FCM Service] Error obteniendo tokens:", tokensError)
      return { success: false, error: tokensError.message }
    }

    if (!tokens || tokens.length === 0) {
      console.log("[FCM Service] No hay tokens FCM para enviar")
      return { success: true, message: "No hay tokens disponibles" }
    }

    // Enviar notificación a cada token
    const results = await Promise.all(
      tokens.map(async ({ token }) => {
        try {
          const response = await fetch("https://fcm.googleapis.com/fcm/send", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `key=${serverKey}`,
            },
            body: JSON.stringify({
              to: token,
              notification: {
                title: notification.title,
                body: notification.body,
                icon: notification.icon || "/icon-192x192.png",
                badge: notification.badge || "/icon-192x192.png",
                click_action: notification.click_action || "/",
              },
              data: notification.data || {},
              priority: "high",
            }),
          })

          const result = await response.json()

          if (!response.ok || result.failure === 1) {
            console.error("[FCM Service] Error enviando a token:", result)

            // Si el token es inválido, marcarlo como inactivo
            if (
              result.results?.[0]?.error === "InvalidRegistration" ||
              result.results?.[0]?.error === "NotRegistered"
            ) {
              await supabase.from("fcm_tokens").update({ is_active: false }).eq("token", token)
              console.log("[FCM Service] Token marcado como inactivo:", token)
            }

            return { success: false, token, error: result }
          }

          return { success: true, token, result }
        } catch (error) {
          console.error("[FCM Service] Error enviando notificación:", error)
          return { success: false, token, error }
        }
      }),
    )

    const successCount = results.filter((r) => r.success).length
    const failureCount = results.filter((r) => !r.success).length

    console.log(`[FCM Service] Enviado: ${successCount} exitosas, ${failureCount} fallidas`)

    return {
      success: true,
      sent: successCount,
      failed: failureCount,
      results,
    }
  } catch (error) {
    console.error("[FCM Service] Error general:", error)
    return { success: false, error: error instanceof Error ? error.message : "Error desconocido" }
  }
}
