// Supabase Edge Function para enviar notificaciones FCM
// Debe desplegarse en Supabase con: supabase functions deploy send-fcm-notification

import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from "https://esm.sh/@supabase/supabase-js@2"
import { Deno } from "https://deno.land/std@0.168.0/node/global.ts"

const FIREBASE_SERVER_KEY = Deno.env.get("FIREBASE_SERVER_KEY") // Configurar en Supabase

interface NotificationPayload {
  userIds?: string[]
  companyId?: string
  title: string
  body: string
  data?: Record<string, string>
}

serve(async (req) => {
  try {
    // Verificar método
    if (req.method !== "POST") {
      return new Response(JSON.stringify({ error: "Method not allowed" }), {
        status: 405,
        headers: { "Content-Type": "application/json" },
      })
    }

    // Parsear payload
    const payload: NotificationPayload = await req.json()
    const { userIds, companyId, title, body, data } = payload

    if (!title || !body) {
      return new Response(JSON.stringify({ error: "Title and body are required" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      })
    }

    // Crear cliente de Supabase
    const supabase = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "")

    // Obtener tokens FCM de los usuarios objetivo
    let query = supabase.from("fcm_tokens").select("token").eq("is_active", true)

    if (userIds && userIds.length > 0) {
      query = query.in("user_id", userIds)
    } else if (companyId) {
      query = query.eq("company_id", companyId)
    } else {
      return new Response(JSON.stringify({ error: "userIds or companyId required" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      })
    }

    const { data: tokens, error: tokensError } = await query

    if (tokensError) {
      console.error("Error fetching tokens:", tokensError)
      return new Response(JSON.stringify({ error: "Error fetching tokens" }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      })
    }

    if (!tokens || tokens.length === 0) {
      return new Response(JSON.stringify({ success: true, sent: 0, message: "No tokens found" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    }

    // Enviar notificaciones a FCM
    const fcmUrl = "https://fcm.googleapis.com/fcm/send"
    const results = await Promise.allSettled(
      tokens.map((t) =>
        fetch(fcmUrl, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `key=${FIREBASE_SERVER_KEY}`,
          },
          body: JSON.stringify({
            to: t.token,
            notification: {
              title,
              body,
              icon: "/icon-192x192.png",
              badge: "/icon-192x192.png",
            },
            data: data || {},
          }),
        }),
      ),
    )

    const successCount = results.filter((r) => r.status === "fulfilled").length
    const failureCount = results.filter((r) => r.status === "rejected").length

    console.log(`Sent ${successCount} notifications, ${failureCount} failures`)

    return new Response(
      JSON.stringify({
        success: true,
        sent: successCount,
        failed: failureCount,
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    )
  } catch (error) {
    console.error("Error sending FCM notifications:", error)
    return new Response(JSON.stringify({ error: "Internal server error" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    })
  }
})
