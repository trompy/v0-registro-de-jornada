import { createServerClient } from "@supabase/ssr"
import { cookies } from "next/headers"

export async function createClient() {
  const cookieStore = await cookies()

  // TODO: Replace with environment variables in production
  const supabaseUrl = "https://hvprrajzvzsgmrfitmbb.supabase.co"
  const supabaseAnonKey =
    "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imh2cHJyYWp6dnpzZ21yZml0bWJiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjEwMzYwNjUsImV4cCI6MjA3NjYxMjA2NX0.36kodYoVio8_Ki1s6GqW3357eZGf7s2KMSKRl8JDUxg"

  return createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll()
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options))
        } catch {
          // The "setAll" method was called from a Server Component.
          // This can be ignored if you have middleware refreshing
          // user sessions.
        }
      },
    },
  })
}
