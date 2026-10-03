// Edge Function para enviar notificaciones de fichaje
import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from "https://esm.sh/@supabase/supabase-js@2"
import { Deno } from "https://deno.land/std@0.168.0/deno.ns.ts" // Added import for Deno

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders })
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    const serverKey = Deno.env.get("FIREBASE_SERVER_KEY")

    if (!serverKey) {
      console.error("[Clock Notification] FIREBASE_SERVER_KEY no configurado")
      return new Response(JSON.stringify({ error: "Server key no configurado" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      })
    }

    const supabase = createClient(supabaseUrl, supabaseServiceKey)

    const { record } = await req.json()

    if (!record || !record.user_id) {
      return new Response(JSON.stringify({ error: "Datos inválidos" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      })
    }

    // Obtener información del empleado
    const { data: profile } = await supabase.from("profiles").select("full_name").eq("id", record.user_id).single()

    // Obtener información del centro
    const { data: center } = await supabase.from("work_centers").select("name").eq("id", record.work_center_id).single()

    // Obtener todos los administradores de la empresa
    const { data: adminProfiles } = await supabase
      .from("profiles")
      .select("id")
      .eq("company_id", record.company_id)
      .eq("role", "admin")

    if (!adminProfiles || adminProfiles.length === 0) {
      console.log("[Clock Notification] No hay administradores para notificar")
      return new Response(JSON.stringify({ message: "No hay administradores" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      })
    }

    const adminIds = adminProfiles.map((p: any) => p.id)

    // Obtener tokens FCM de los administradores
    const { data: tokens } = await supabase
      .from("fcm_tokens")
      .select("token")
      .in("user_id", adminIds)
      .eq("is_active", true)

    if (!tokens || tokens.length === 0) {
      console.log("[Clock Notification] No hay tokens FCM para administradores")
      return new Response(JSON.stringify({ message: "No hay tokens" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      })
    }

    const employeeName = profile?.full_name || "Un empleado"
    const centerName = center?.name || "un centro"

    let title = ""
    let body = ""

    if (record.clock_out_time) {
      // Fichaje de salida
      const time = new Date(record.clock_out_time).toLocaleTimeString("es-ES", {
        hour: "2-digit",
        minute: "2-digit",
      })
      const hours = record.calculated_hours ? `${record.calculated_hours.toFixed(2)}h trabajadas` : ""
      title = "Fichaje de Salida"
      body = `${employeeName} ha fichado salida en ${centerName} a las ${time}. ${hours}`
    } else {
      // Fichaje de entrada
      const time = new Date(record.clock_in_time).toLocaleTimeString("es-ES", {
        hour: "2-digit",
        minute: "2-digit",
      })
      title = "Fichaje de Entrada"
      body = `${employeeName} ha fichado entrada en ${centerName} a las ${time}`
    }

    // Enviar notificación a cada token
    const results = await Promise.all(
      tokens.map(async ({ token }: any) => {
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
                title,
                body,
                icon: "/icon-192x192.png",
                badge: "/icon-192x192.png",
                click_action: "/",
              },
              data: {
                type: "clock_event",
                user_id: record.user_id,
                record_id: record.id,
              },
              priority: "high",
            }),
          })

          const result = await response.json()

          if (!response.ok || result.failure === 1) {
            // Si el token es inválido, marcarlo como inactivo
            if (
              result.results?.[0]?.error === "InvalidRegistration" ||
              result.results?.[0]?.error === "NotRegistered"
            ) {
              await supabase.from("fcm_tokens").update({ is_active: false }).eq("token", token)
            }
            return { success: false, token, error: result }
          }

          return { success: true, token }
        } catch (error) {
          console.error("[Clock Notification] Error:", error)
          return { success: false, token, error }
        }
      }),
    )

    const successCount = results.filter((r: any) => r.success).length

    return new Response(JSON.stringify({ success: true, sent: successCount }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    })
  } catch (error) {
    console.error("[Clock Notification] Error:", error)
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    })
  }
})
