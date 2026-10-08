import { importPKCS8, SignJWT } from "npm:jose@5"

const TOKEN_URI = "https://oauth2.googleapis.com/token"
const FCM_SCOPE = "https://www.googleapis.com/auth/firebase.messaging"
const FCM_PROJECT = "registro-jornada-f61b4"

// --- Huawei Push Kit (dispositivos sin Google Play Services, p.ej. Huawei P40) ---
const HW_TOKEN_URI = "https://oauth-login.cloud.huawei.com/oauth2/v3/token"
const HW_PUSH_URI = (projectId: string) =>
  `https://push-api.cloud.huawei.com/v2/${projectId}/messages:send`
const HW_SUCCESS_CODE = "80000000"

let cached: { token: string; exp: number } | null = null
let hwCached: { token: string; exp: number } | null = null

async function getAccessToken(): Promise<string> {
  if (cached && Date.now() < cached.exp - 60_000) return cached.token
  const sa = JSON.parse(Deno.env.get("FCM_SERVICE_ACCOUNT_JSON")!)
  const key = await importPKCS8(sa.private_key.replace(/\\n/g, "\n"), "RS256")
  const now = Math.floor(Date.now() / 1000)
  const assertion = await new SignJWT({ scope: FCM_SCOPE })
    .setProtectedHeader({ alg: "RS256", typ: "JWT" })
    .setIssuer(sa.client_email)
    .setAudience(TOKEN_URI)
    .setIssuedAt(now)
    .setExpirationTime(now + 3600)
    .sign(key)
  const res = await fetch(TOKEN_URI, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  })
  if (!res.ok) throw new Error(`OAuth fallo: ${await res.text()}`)
  const { access_token } = await res.json()
  cached = { token: access_token, exp: Date.now() + 3600_000 }
  return access_token
}

/** OAuth client_credentials de Huawei (token válido 3600s, se cachea). */
async function getHuaweiAccessToken(clientId: string, clientSecret: string): Promise<string> {
  if (hwCached && Date.now() < hwCached.exp - 60_000) return hwCached.token
  const res = await fetch(HW_TOKEN_URI, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      client_id: clientId,
      client_secret: clientSecret,
    }),
  })
  if (!res.ok) throw new Error(`OAuth Huawei fallo: ${await res.text()}`)
  const { access_token, expires_in } = await res.json()
  hwCached = { token: access_token, exp: Date.now() + ((expires_in ?? 3600) - 60) * 1000 }
  return access_token
}

/** Envía una notificación a todos los tokens Huawei en un solo mensaje. */
async function sendHuaweiPush(
  tokens: string[],
  title: string,
  body: string,
): Promise<{ ok: boolean; detail: string }> {
  const projectId = Deno.env.get("HUAWEI_PROJECT_ID")
  const clientId = Deno.env.get("HUAWEI_CLIENT_ID")
  const clientSecret = Deno.env.get("HUAWEI_CLIENT_SECRET")
  if (!projectId || !clientId || !clientSecret) {
    return { ok: false, detail: "credenciales HUAWEI_* no configuradas en secrets" }
  }
  const access = await getHuaweiAccessToken(clientId, clientSecret)
  const res = await fetch(HW_PUSH_URI(projectId), {
    method: "POST",
    headers: { Authorization: `Bearer ${access}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      validate_only: false,
      message: {
        notification: { title, body, click_action: { type: 3 } },
        android: {
          urgency: "HIGH",
          notification: { title, body, click_action: { type: 3 } },
        },
        token: tokens,
      },
    }),
  })
  const json = await res.json()
  const code = String(json.code ?? "")
  if (code === HW_SUCCESS_CODE) return { ok: true, detail: "ok" }
  return { ok: false, detail: `error ${code}: ${json.msg ?? JSON.stringify(json).slice(0, 200)}` }
}

Deno.serve(async (req) => {
  // Solo service role (uso interno desde triggers/cron)
  const auth = req.headers.get("Authorization") ?? ""
  if (auth !== `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`) {
    return new Response(JSON.stringify({ error: "unauthorized" }), { status: 401 })
  }

  try {
    const { userIds, title, body, data } = await req.json()
    if (!Array.isArray(userIds) || userIds.length === 0 || !title || !body) {
      return new Response(JSON.stringify({ error: "bad_request" }), { status: 400 })
    }

    const sbUrl = Deno.env.get("SUPABASE_URL")!
    const sbKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!

    // Tokens activos — esquema real: token, device_type, is_active
    const tokRes = await fetch(
      `${sbUrl}/rest/v1/fcm_tokens?user_id=in.(${userIds.join(",")})&is_active=eq.true&select=id,token,device_type`,
      { headers: { apikey: sbKey, Authorization: `Bearer ${sbKey}` } },
    )
    const tokens: { id: string; token: string; device_type?: string }[] = await tokRes.json()
    if (!tokens.length) {
      return new Response(JSON.stringify({ sent: 0, note: "sin tokens" }), { status: 200 })
    }

    // Separar por canal: Huawei (HMS) vs el resto (FCM/web)
    const huaweiTokens = tokens.filter((t) => t.device_type === "huawei").map((t) => t.token)
    const fcmTokens = tokens.filter((t) => t.device_type !== "huawei")

    let sent = 0
    let huaweiSent = 0
    let note: string | undefined
    const invalid: string[] = []

    // --- Canal FCM / web ---
    if (fcmTokens.length) {
      const access = await getAccessToken()
      for (const t of fcmTokens) {
        const res = await fetch(
          `https://fcm.googleapis.com/v1/projects/${FCM_PROJECT}/messages:send`,
          {
            method: "POST",
            headers: { Authorization: `Bearer ${access}`, "Content-Type": "application/json" },
            body: JSON.stringify({
              message: {
                token: t.token,
                notification: { title, body },
                data: data ?? {},
              },
            }),
          },
        )
        if (res.ok) {
          sent++
        } else {
          const err = await res.text()
          console.error(`FCM ${res.status} token ${t.id}:`, err)
          if (res.status === 404 || err.includes("UNREGISTERED")) invalid.push(t.id)
        }
      }
    }

    // --- Canal Huawei Push Kit ---
    if (huaweiTokens.length) {
      try {
        const result = await sendHuaweiPush(huaweiTokens, title, body)
        if (result.ok) {
          huaweiSent = huaweiTokens.length
        } else {
          note = result.detail
          console.error("Huawei push:", result.detail)
        }
      } catch (e) {
        note = String(e)
        console.error("Huawei push excepción:", e)
      }
    }

    // Podar tokens FCM muertos
    if (invalid.length) {
      await fetch(`${sbUrl}/rest/v1/fcm_tokens?id=in.(${invalid.join(",")})`, {
        method: "DELETE",
        headers: { apikey: sbKey, Authorization: `Bearer ${sbKey}` },
      })
    }

    return new Response(
      JSON.stringify({
        sent: sent + huaweiSent,
        fcm: sent,
        huawei: huaweiSent,
        pruned: invalid.length,
        ...(note ? { note } : {}),
      }),
      { status: 200 },
    )
  } catch (e) {
    console.error("send-fcm-notification error:", e)
    return new Response(JSON.stringify({ error: String(e) }), { status: 500 })
  }
})
