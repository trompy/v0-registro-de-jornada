import { createBrowserClient } from "@supabase/ssr"

export function createClient() {
  // TODO: Replace with environment variables in production
  const supabaseUrl = "https://hvprrajzvzsgmrfitmbb.supabase.co"
  const supabaseAnonKey =
    "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imh2cHJyYWp6dnpzZ21yZml0bWJiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjEwMzYwNjUsImV4cCI6MjA3NjYxMjA2NX0.36kodYoVio8_Ki1s6GqW3357eZGf7s2KMSKRl8JDUxg"

  return createBrowserClient(supabaseUrl, supabaseAnonKey)
}
