import { createAdminClient } from "@/lib/supabase/admin"
import { NextResponse } from "next/server"

export async function POST(request: Request) {
  try {
    console.log("[v0] === INICIO notify-admin-clock ===")
    const supabase = createAdminClient()
    const body = await request.json()

    const { employeeId, employeeName, action, timestamp, companyId } = body
    console.log("[v0] Datos recibidos:", { employeeId, employeeName, action, companyId })

    if (!process.env.FIREBASE_SERVER_KEY) {
      console.error("[v0] ❌ FIREBASE_SERVER_KEY no está configurada")
      return NextResponse.json(
        {
          success: false,
          message:
            "FIREBASE_SERVER_KEY no está configurada. Ve a las variables de entorno y añade tu clave de servidor de Firebase.",
        },
        { status: 500 },
      )
    }

    const { data: adminTokens, error: tokensError } = await supabase
      .from("fcm_tokens")
      .select(`
        token,
        user_id,
        profiles!inner (
          role,
          company_id
        )
      `)
      .eq("profiles.role", "admin")
      .eq("profiles.company_id", companyId)
      .eq("is_active", true)

    if (tokensError) {
      console.error("[v0] Error obteniendo tokens de admin:", tokensError)
      return NextResponse.json(
        {
          success: false,
          message: "Error al obtener tokens de administrador",
          error: tokensError.message,
        },
        { status: 500 },
      )
    }

    console.log(`[v0] Tokens encontrados: ${adminTokens?.length || 0}`)

    if (!adminTokens || adminTokens.length === 0) {
      console.log("[v0] ⚠️ No hay tokens de administrador disponibles")
      return NextResponse.json({
        success: false,
        message: "No hay administradores con notificaciones activas",
      })
    }

    // Preparar mensaje de notificación
    const actionText = action === "clock_in" ? "entrada" : "salida"
    const title = `Fichaje de ${actionText}`
    const body_text = `${employeeName} ha fichado ${actionText} a las ${new Date(timestamp).toLocaleTimeString("es-ES")}`

    console.log(`[v0] 📤 Enviando notificación a ${adminTokens.length} administrador(es)`)

    // Enviar notificación a cada administrador
    const notifications = adminTokens.map(async (admin) => {
      try {
        console.log(`[v0] Enviando a token: ${admin.token.substring(0, 20)}...`)
        const response = await fetch("https://fcm.googleapis.com/fcm/send", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `key=${process.env.FIREBASE_SERVER_KEY}`,
          },
          body: JSON.stringify({
            to: admin.token,
            notification: {
              title,
              body: body_text,
              icon: "/icon.png",
              badge: "/badge.png",
              sound: "default",
            },
            data: {
              type: "employee_clock",
              action,
              employeeId,
              employeeName,
              timestamp,
            },
          }),
        })

        const result = await response.json()
        console.log(`[v0] Respuesta FCM:`, result)
        return result
      } catch (error) {
        console.error("[v0] ❌ Error enviando notificación individual:", error)
        return null
      }
    })

    const results = await Promise.all(notifications)
    console.log("[v0] === FIN notify-admin-clock ===")
    console.log(`[v0] Resultados: ${results.filter((r) => r?.success === 1).length}/${results.length} exitosas`)

    return NextResponse.json({ success: true, sent: results.length })
  } catch (error) {
    console.error("[v0] ❌ Error fatal en notify-admin-clock:", error)
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Error desconocido",
      },
      { status: 500 },
    )
  }
}
