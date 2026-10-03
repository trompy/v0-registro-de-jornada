import { importPKCS8, SignJWT } from "npm:jose@5"

const TOKEN_URI = "https://oauth2.googleapis.com/token"
const FCM_SCOPE = "https://www.googleapis.com/auth/firebase.messaging"
const FCM_PROJECT = "registro-jornada-f61b4"

let cached: { token: string; exp: number } | null = null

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

    const access = await getAccessToken()
    let sent = 0
    const invalid: string[] = []

    for (const t of tokens) {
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

    // Podar tokens muertos
    if (invalid.length) {
      await fetch(`${sbUrl}/rest/v1/fcm_tokens?id=in.(${invalid.join(",")})`, {
        method: "DELETE",
        headers: { apikey: sbKey, Authorization: `Bearer ${sbKey}` },
      })
    }

    return new Response(JSON.stringify({ sent, pruned: invalid.length }), { status: 200 })
  } catch (e) {
    console.error("send-fcm-notification error:", e)
    return new Response(JSON.stringify({ error: String(e) }), { status: 500 })
  }
})

