import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from "https://esm.sh/@supabase/supabase-js@2"

const FIREBASE_PROJECT_ID = Deno.env.get("FIREBASE_PROJECT_ID")
const FIREBASE_CLIENT_EMAIL = Deno.env.get("FIREBASE_CLIENT_EMAIL")
const FIREBASE_PRIVATE_KEY = Deno.env.get("FIREBASE_PRIVATE_KEY")

interface NotificationPayload {
  userIds?: string[]
  companyId?: string
  title: string
  body: string
  data?: Record<string, string>
}

async function getAccessToken(): Promise<string> {
  const jwtHeader = btoa(JSON.stringify({ alg: "RS256", typ: "JWT" }))
  const now = Math.floor(Date.now() / 1000)
  const jwtClaimSet = btoa(
    JSON.stringify({
      iss: FIREBASE_CLIENT_EMAIL,
      scope: "https://www.googleapis.com/auth/firebase.messaging",
      aud: "https://oauth2.googleapis.com/token",
      exp: now + 3600,
      iat: now,
    }),
  )

  // Manejo robusto del private key
  let privateKey = FIREBASE_PRIVATE_KEY
  if (!privateKey) {
    console.error("[FCM] ERROR: FIREBASE_PRIVATE_KEY no está configurada")
    throw new Error("FIREBASE_PRIVATE_KEY no configurada")
  }
  
  // Detectar y convertir caracteres \n literales
  // Primero reemplazar \\n (dos caracteres) por \n (un carácter)
  privateKey = privateKey.replace(/\\n/g, "\n")
  // También manejar casos donde viene como string literal
  if (privateKey.includes("\\n") && !privateKey.includes("\n")) {
    privateKey = privateKey.replace(/\\\\n/g, "\n")
  }
  
  console.log("[FCM] Private key procesada, longitud:", privateKey.length)
  const encoder = new TextEncoder()
  const data = encoder.encode(`${jwtHeader}.${jwtClaimSet}`)

  const keyData = await crypto.subtle.importKey(
    "pkcs8",
    pemToArrayBuffer(privateKey!),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  )

  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", keyData, data)
  const jwtSignature = btoa(String.fromCharCode(...new Uint8Array(signature)))

  const jwt = `${jwtHeader}.${jwtClaimSet}.${jwtSignature}`

  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=${jwt}`,
  })

  const { access_token } = await response.json()
  return access_token
}

function pemToArrayBuffer(pem: string): ArrayBuffer {
  const b64 = pem.replace(/-----BEGIN PRIVATE KEY-----/, "").replace(/-----END PRIVATE KEY-----/, "").replace(/\s/g, "")
  const binaryString = atob(b64)
  const bytes = new Uint8Array(binaryString.length)
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i)
  }
  return bytes.buffer
}

serve(async (req) => {
  try {
    if (req.method !== "POST") {
      return new Response(JSON.stringify({ error: "Method not allowed" }), {
        status: 405,
        headers: { "Content-Type": "application/json" },
      })
    }

    const payload: NotificationPayload = await req.json()
    const { userIds, companyId, title, body, data } = payload

    if (!title || !body) {
      return new Response(JSON.stringify({ error: "Title and body are required" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      })
    }

    const supabase = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "")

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

    console.log(`[FCM] Enviando notificaciones a ${tokens.length} tokens`)
    console.log(`[FCM] Título: "${title}", Cuerpo: "${body}"`)
    
    const accessToken = await getAccessToken()
    if (!accessToken) {
      console.error("[FCM] ERROR: No se pudo obtener access token")
      return new Response(JSON.stringify({ error: "Error obteniendo access token" }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      })
    }
    
    console.log("[FCM] Access token obtenido correctamente")
    const fcmV1Url = `https://fcm.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/messages:send`

    const results = await Promise.allSettled(
      tokens.map((t) =>
        fetch(fcmV1Url, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify({
            message: {
              token: t.token,
              notification: {
                title,
                body,
              },
              data: data || {},
              android: {
                priority: "high",
                notification: {
                  icon: "ic_notification",
                  color: "#4F46E5",
                  channelId: "default",
                  sound: "default",
                },
              },
              webpush: {
                notification: {
                  icon: "/icon-192x192.png",
                  badge: "/icon-192x192.png",
                },
              },
            },
          }),
        }),
      ),
    )

    const successCount = results.filter((r) => r.status === "fulfilled").length
    const failureCount = results.filter((r) => r.status === "rejected").length
    
    // Logs detallados de diagnóstico
    console.log(`[FCM] Resultados: ${successCount} exitosas, ${failureCount} fallidas`)
    results.forEach((result, index) => {
      if (result.status === "rejected") {
        console.error(`[FCM] Error en token ${index + 1}:`, result.reason)
      } else if (result.status === "fulfilled") {
        const response = result.value
        if (!response.ok) {
          const errorText = response.statusText || "Unknown error"
          console.error(`[FCM] Token ${index + 1} falló con status ${response.status}: ${errorText}`)
        } else {
          console.log(`[FCM] Token ${index + 1} enviado correctamente`)
        }
      }
    })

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
