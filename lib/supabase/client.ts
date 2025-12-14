import { createBrowserClient } from "@supabase/ssr"
import { createClient as createSupabaseClient } from "@supabase/supabase-js"

export function createClient() {
  // TODO: Replace with environment variables in production
  const supabaseUrl = "https://hvprrajzvzsgmrfitmbb.supabase.co"
  const supabaseAnonKey =
    "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imh2cHJyYWp6dnpzZ21yZml0bWJiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjEwMzYwNjUsImV4cCI6MjA3NjYxMjA2NX0.36kodYoVio8_Ki1s6GqW3357eZGf7s2KMSKRl8JDUxg"

  const isNative = typeof window !== "undefined" && (window as any).Capacitor?.isNativePlatform()
  
  // En Android, usar createClient de supabase-js que funciona mejor con localStorage
  // En web, usar createBrowserClient de ssr que funciona con cookies
  if (isNative) {
    // Para Android: usar supabase-js con almacenamiento en localStorage
    // Esto es necesario porque las cookies no funcionan correctamente en file:// protocol
    // Supabase usa el formato: sb-{project-ref}-auth-token
    const projectRef = supabaseUrl.split('//')[1].split('.')[0]
    const storageKey = `sb-${projectRef}-auth-token`
    
    const client = createSupabaseClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        storage: typeof localStorage !== "undefined" ? {
          getItem: (key: string) => {
            try {
              const value = localStorage.getItem(key)
              // Log todas las claves relacionadas con auth para debug
              if (key.includes('auth') || key.includes('supabase') || key.startsWith('sb-')) {
                const preview = value ? (value.length > 50 ? value.substring(0, 50) + '...' : value) : 'null'
                console.log(`[v0] 📖 Leyendo de localStorage: ${key} = ${value ? '✅ encontrado (' + value.length + ' chars)' : '❌ no encontrado'}`, preview)
              }
              return value
            } catch (e) {
              console.error("[v0] Error leyendo de localStorage:", e)
              return null
            }
          },
          setItem: (key: string, value: string) => {
            try {
              localStorage.setItem(key, value)
              // Log todas las claves relacionadas con auth para debug
              if (key.includes('auth') || key.includes('supabase') || key.startsWith('sb-')) {
                const preview = value.length > 50 ? value.substring(0, 50) + '...' : value
                console.log(`[v0] ✅ Guardado en localStorage: ${key} (${value.length} chars)`, preview)
              }
            } catch (e) {
              console.error("[v0] Error guardando en localStorage:", e)
            }
          },
          removeItem: (key: string) => {
            try {
              localStorage.removeItem(key)
              if (key.includes('auth') || key.includes('supabase')) {
                console.log(`[v0] 🗑️ Removido de localStorage: ${key}`)
              }
            } catch (e) {
              console.error("[v0] Error removiendo de localStorage:", e)
            }
          },
        } : undefined,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
        flowType: 'pkce',
        storageKey: storageKey,
      },
    })
    
    // Forzar inicialización de sesión desde localStorage al crear el cliente
    // Esto es crítico para Android donde la sesión puede no cargarse automáticamente
    if (typeof window !== "undefined" && localStorage) {
      try {
        const storedSession = localStorage.getItem(storageKey)
        if (storedSession) {
          console.log(`[v0] 🔄 Cliente creado: Sesión encontrada en localStorage (${storedSession.length} chars)`)
          // Intentar parsear y verificar que la sesión sea válida
          try {
            const sessionData = JSON.parse(storedSession)
            if (sessionData?.access_token && sessionData?.refresh_token) {
              console.log(`[v0] ✅ Sesión válida encontrada, inicializando cliente...`)
              // Forzar que el cliente cargue la sesión
              client.auth.getSession().then(({ data: { session }, error }) => {
                if (session) {
                  console.log(`[v0] ✅ Sesión inicializada correctamente en cliente`)
                } else if (error) {
                  console.error(`[v0] ❌ Error inicializando sesión:`, error)
                } else {
                  console.log(`[v0] ⚠️ Sesión no encontrada después de inicialización`)
                }
              }).catch(err => {
                console.error(`[v0] ❌ Error en getSession durante inicialización:`, err)
              })
            } else {
              console.log(`[v0] ⚠️ Sesión en localStorage no tiene formato válido`)
            }
          } catch (parseError) {
            console.error(`[v0] ❌ Error parseando sesión desde localStorage:`, parseError)
          }
        } else {
          console.log(`[v0] ⚠️ Cliente creado: No hay sesión en localStorage (clave: ${storageKey})`)
        }
      } catch (e) {
        console.error("[v0] Error verificando sesión al crear cliente:", e)
      }
    }
    
    return client
  }
  
  // Para web: usar createBrowserClient con cookies
  return createBrowserClient(supabaseUrl, supabaseAnonKey)
}
