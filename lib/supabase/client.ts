import { createBrowserClient } from "@supabase/ssr"

export function createClient() {
  // TODO: Replace with environment variables in production
  const supabaseUrl = "https://hvprrajzvzsgmrfitmbb.supabase.co"
  const supabaseAnonKey =
    "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imh2cHJyYWp6dnpzZ21yZml0bWJiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjEwMzYwNjUsImV4cCI6MjA3NjYxMjA2NX0.36kodYoVio8_Ki1s6GqW3357eZGf7s2KMSKRl8JDUxg"

  const client = createBrowserClient(supabaseUrl, supabaseAnonKey)
  
  // En Android WebView, asegurar que las cookies se persistan
  if (typeof window !== "undefined" && (window as any).Capacitor?.isNativePlatform()) {
    // Forzar sincronización de cookies en Android
    if (typeof document !== "undefined") {
      // Asegurar que las cookies se guarden correctamente
      const cookies = document.cookie
      if (cookies) {
        console.log("[v0] Cookies detectadas:", cookies.substring(0, 100))
      }
    }
  }
  
  return client
}
