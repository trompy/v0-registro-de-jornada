// Edge Function para enviar notificaciones de fichaje
import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from "https://esm.sh/@supabase/supabase-js@2"
import { Deno } from "https://deno.land/std@0.168.0/node/global.ts"

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders })
  }

  try {
    console.log("[FCM] ========== NUEVA SOLICITUD ==========")

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    const serverKey = Deno.env.get("FIREBASE_SERVER_KEY")

    console.log("[FCM] Variables de entorno:", {
      supabaseUrl: supabaseUrl ? "✓ Configurada" : "✗ Falta",
      supabaseServiceKey: supabaseServiceKey ? "✓ Configurada" : "✗ Falta",
      serverKey: serverKey ? "✓ Configurada" : "✗ Falta",
    })

    if (!serverKey) {
      console.error("[FCM] ✗ FIREBASE_SERVER_KEY no configurado")
      return new Response(JSON.stringify({ error: "Server key no configurado" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      })
    }

    const supabase = createClient(supabaseUrl, supabaseServiceKey)
    const payload = await req.json()
    console.log("[FCM] Payload recibido:", JSON.stringify(payload, null, 2))

    let userIds: string[] = []
    let title = ""
    let body = ""
    let companyId = ""

    // CASO 1: Llamada desde Webhook de Base de Datos (INSERT/UPDATE en time_records)
    if (payload.record) {
      console.log("[FCM] Tipo: Webhook de Base de Datos")
      const record = payload.record
      companyId = record.company_id
      console.log("[FCM] Company ID:", companyId)
      console.log("[FCM] User ID del fichaje:", record.user_id)

      // Obtener info del empleado
      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("full_name")
        .eq("id", record.user_id)
        .single()

      if (profileError) {
        console.error("[FCM] Error obteniendo perfil del empleado:", profileError)
      }

      const employeeName = profile?.full_name || "Un empleado"
      console.log("[FCM] Nombre del empleado:", employeeName)

      // Título y Cuerpo
      if (record.clock_out_time) {
        title = "Fichaje de Salida"
        body = `${employeeName} ha finalizado su jornada.`
      } else {
        title = "Fichaje de Entrada"
        body = `${employeeName} ha iniciado su jornada.`
      }
      console.log("[FCM] Notificación:", { title, body })

      // Buscar administradores de esta empresa
      console.log("[FCM] Buscando administradores de la empresa...")
      const { data: admins, error: adminsError } = await supabase
        .from("profiles")
        .select("id, full_name, email")
        .eq("company_id", companyId)
        .eq("role", "admin")

      if (adminsError) {
        console.error("[FCM] Error buscando admins:", adminsError)
      }

      console.log("[FCM] Administradores encontrados:", admins?.length || 0)
      if (admins && admins.length > 0) {
        console.log("[FCM] Lista de admins:", admins.map((a) => `${a.full_name} (${a.email})`).join(", "))
        userIds = admins.map((a) => a.id)
      } else {
        console.log("[FCM] ✗ No se encontraron administradores")
        return new Response(JSON.stringify({ message: "No admins found to notify" }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        })
      }
    }
    // CASO 2: Llamada directa (API)
    else {
      console.log("[FCM] Tipo: Llamada directa API")
      userIds = payload.userIds
      title = payload.title
      body = payload.body
      companyId = payload.companyId

      if (!userIds && companyId) {
        const { data: admins } = await supabase
          .from("profiles")
          .select("id")
          .eq("company_id", companyId)
          .eq("role", "admin")
        if (admins) userIds = admins.map((a) => a.id)
      }
    }

    if (!userIds || userIds.length === 0) {
      console.log("[FCM] ✗ No hay usuarios para notificar")
      return new Response(JSON.stringify({ message: "No users to notify" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      })
    }

    console.log("[FCM] IDs de usuarios a notificar:", userIds)

    // Obtener tokens activos
    console.log("[FCM] Buscando tokens FCM activos...")
    const { data: tokens, error: tokensError } = await supabase
      .from("fcm_tokens")
      .select("token, user_id")
      .in("user_id", userIds)
      .eq("is_active", true)

    if (tokensError) {
      console.error("[FCM] Error obteniendo tokens:", tokensError)
    }

    console.log("[FCM] Tokens encontrados:", tokens?.length || 0)
    if (tokens && tokens.length > 0) {
      tokens.forEach((t, i) => {
        console.log(`[FCM] Token ${i + 1}: user_id=${t.user_id}, token=${t.token.substring(0, 20)}...`)
      })
    }

    if (!tokens || tokens.length === 0) {
      console.log("[FCM] ✗ No se encontraron tokens activos")
      return new Response(JSON.stringify({ message: "No active tokens found" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      })
    }

    // Enviar notificaciones
    console.log("[FCM] Enviando notificaciones a Firebase...")
    const results = await Promise.all(
      tokens.map(async ({ token, user_id }) => {
        try {
          console.log(`[FCM] Enviando a usuario ${user_id}...`)
          const response = await fetch("https://fcm.googleapis.com/fcm/send", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `key=${serverKey}`,
            },
            body: JSON.stringify({
              to: token,
              notification: {
                title,
                body,
                icon: "/icon-192x192.png",
                click_action: "/",
              },
              priority: "high",
            }),
          })

          const result = await response.json()
          console.log(`[FCM] Respuesta de Firebase para usuario ${user_id}:`, JSON.stringify(result))

          // Manejar tokens inválidos
          if (
            result.failure > 0 &&
            (result.results?.[0]?.error === "NotRegistered" || result.results?.[0]?.error === "InvalidRegistration")
          ) {
            console.log(`[FCM] Token inválido detectado, desactivando...`)
            await supabase.from("fcm_tokens").update({ is_active: false }).eq("token", token)
          }

          return { success: result.success === 1, token, user_id, result }
        } catch (error) {
          console.error(`[FCM] Error enviando a token de usuario ${user_id}:`, error)
          return { success: false, token, user_id, error: error.message }
        }
      }),
    )

    const successCount = results.filter((r) => r.success).length
    console.log(`[FCM] ✓ Notificaciones enviadas: ${successCount}/${results.length}`)
    console.log("[FCM] Resultados detallados:", results)

    return new Response(JSON.stringify({ success: true, sent: successCount, details: results }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    })
  } catch (error) {
    console.error("[FCM] ✗✗✗ ERROR GENERAL:", error)
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    })
  }
})
