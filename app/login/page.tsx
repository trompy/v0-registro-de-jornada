"use client"

import type React from "react"

import { createClient } from "@/lib/supabase/client"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { Clock } from "lucide-react"
import { APP_VERSION } from "@/lib/version"

export default function LoginPage() {
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const router = useRouter()

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    const supabase = createClient()
    
    // Establecer loading ANTES de cualquier operación asíncrona
    setIsLoading(true)
    setError(null)

    // Pequeño delay para asegurar que el estado se actualice y se muestre el spinner
    await new Promise(resolve => setTimeout(resolve, 50))

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      })

      if (error) throw error

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role, company_id")
        .eq("id", data.user.id)
        .eq("is_active", true)
        .single()

      if (profileError || !profile) {
        throw new Error("Perfil no encontrado. Contacta al administrador.")
      }

      if (profile.company_id) {
        localStorage.setItem("selectedCompanyId", profile.company_id)
      }

      // Guardar información de sesión en localStorage como respaldo
      const isNative = typeof window !== "undefined" && (window as any).Capacitor?.isNativePlatform()
      if (isNative && data.session) {
        try {
          // Guardar token de acceso en localStorage como respaldo
          localStorage.setItem("supabase_auth_token", data.session.access_token)
          localStorage.setItem("supabase_user_id", data.user.id)
          console.log("[v0] Sesión guardada en localStorage como respaldo")
        } catch (e) {
          console.error("[v0] Error guardando sesión en localStorage:", e)
        }
      }

      // En Android, forzar que la sesión se guarde correctamente
      if (isNative && data.session) {
        // #region agent log
        fetch('http://127.0.0.1:7242/ingest/70fdc30f-94bc-4491-bc77-70a3294ac5a0',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'login/page.tsx:71',message:'Iniciando setSession en Android',data:{hasSession:!!data.session,userId:data.user?.id},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'B'})}).catch(()=>{});
        // #endregion
        // Establecer la sesión explícitamente para asegurar que se guarde en localStorage
        console.log("[v0] Estableciendo sesión explícitamente en Android...")
        
        const { error: setSessionError } = await supabase.auth.setSession({
          access_token: data.session.access_token,
          refresh_token: data.session.refresh_token,
        })
        
        // #region agent log
        fetch('http://127.0.0.1:7242/ingest/70fdc30f-94bc-4491-bc77-70a3294ac5a0',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'login/page.tsx:78',message:'Resultado de setSession',data:{error:setSessionError?.message||null,success:!setSessionError},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'B'})}).catch(()=>{});
        // #endregion
        
        if (setSessionError) {
          console.error("[v0] ❌ Error estableciendo sesión:", setSessionError)
          throw new Error("Error al guardar la sesión. Intenta nuevamente.")
        }
        
        console.log("[v0] ✅ Sesión establecida explícitamente")
        
        // Verificar múltiples veces que la sesión se guardó correctamente
        let sessionVerified = false
        for (let attempt = 0; attempt < 5; attempt++) {
          await new Promise(resolve => setTimeout(resolve, 500))
          
          // #region agent log
          fetch('http://127.0.0.1:7242/ingest/70fdc30f-94bc-4491-bc77-70a3294ac5a0',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'login/page.tsx:88',message:'Verificando sesión (intento '+(attempt+1)+')',data:{attempt:attempt+1},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'B'})}).catch(()=>{});
          // #endregion
          
          // Verificar sesión con getSession
          const { data: { session: verifiedSession }, error: sessionError } = await supabase.auth.getSession()
          if (verifiedSession && !sessionError) {
            console.log(`[v0] ✅ Sesión verificada correctamente (intento ${attempt + 1})`)
            sessionVerified = true
            break
          } else {
            console.log(`[v0] ⚠️ Sesión no encontrada en intento ${attempt + 1}, reintentando...`)
          }
        }
        
        if (!sessionVerified) {
          console.error("[v0] ❌ Error: Sesión no encontrada después de múltiples intentos")
          // Verificar localStorage directamente
          const storageKey = `sb-hvprrajzvzsgmrfitmbb-auth-token`
          const stored = localStorage.getItem(storageKey)
          console.log(`[v0] Estado de localStorage: ${stored ? '✅ encontrado (' + stored.length + ' chars)' : '❌ no encontrado'}`)
          throw new Error("Error al guardar la sesión. Intenta nuevamente.")
        }
        
        // Verificar también getUser
        const { data: { user }, error: userError } = await supabase.auth.getUser()
        
        // #region agent log
        fetch('http://127.0.0.1:7242/ingest/70fdc30f-94bc-4491-bc77-70a3294ac5a0',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'login/page.tsx:91',message:'Resultado de getUser después de setSession',data:{hasUser:!!user,userId:user?.id,error:userError?.message||null},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'B'})}).catch(()=>{});
        // #endregion
        
        if (!user || userError) {
          console.error("[v0] ❌ Error: Usuario no disponible después de setSession")
          throw new Error("Error al guardar la sesión. Intenta nuevamente.")
        }
        console.log("[v0] ✅ Sesión y usuario verificados correctamente antes de redirigir")
        
        // Esperar un tiempo adicional para asegurar que todo esté sincronizado
        await new Promise(resolve => setTimeout(resolve, 1500))
        
        // #region agent log
        const authKeys = Object.keys(localStorage).filter(k=>k.includes('auth')||k.includes('supabase')||k.startsWith('sb-'))
        fetch('http://127.0.0.1:7242/ingest/70fdc30f-94bc-4491-bc77-70a3294ac5a0',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'login/page.tsx:96',message:'Verificando localStorage antes de redirigir',data:{allKeys:authKeys},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'A'})}).catch(()=>{});
        // #endregion
      }

      // Mantener el loading mientras se redirige - NO quitar el loading
      // El spinner se mantendrá visible hasta que la página se redirija
      
      // Verificación final antes de redirigir - crear un nuevo cliente para asegurar que lee la sesión
      console.log("[v0] 🔄 Verificación final: Creando nuevo cliente para verificar sesión...")
      const testClient = createClient()
      const { data: { session: finalSession }, error: finalError } = await testClient.auth.getSession()
      
      if (!finalSession || finalError) {
        console.error("[v0] ❌ ERROR CRÍTICO: Sesión no disponible en nuevo cliente antes de redirigir")
        console.error("[v0] Error:", finalError)
        throw new Error("Error al guardar la sesión. Intenta nuevamente.")
      }
      console.log("[v0] ✅ Verificación final exitosa: Sesión disponible en nuevo cliente")
      
      // Guardar un flag en localStorage para indicar que acabamos de hacer login
      localStorage.setItem("just_logged_in", "true")
      localStorage.setItem("login_timestamp", Date.now().toString())
      
      // #region agent log
      const authKeys = Object.keys(localStorage).filter(k=>k.includes('auth')||k.includes('supabase')||k.startsWith('sb-'))
      fetch('http://127.0.0.1:7242/ingest/70fdc30f-94bc-4491-bc77-70a3294ac5a0',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'login/page.tsx:108',message:'Estado de localStorage justo antes de redirigir',data:{authKeys,justLoggedIn:localStorage.getItem('just_logged_in'),finalSessionExists:!!finalSession,isNative},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'E'})}).catch(()=>{});
      // #endregion
      
      // Esperar un momento adicional antes de redirigir para asegurar que todo esté sincronizado
      await new Promise(resolve => setTimeout(resolve, 500))
      
      const targetPath = profile.role === "admin" ? "/admin" : "/employee"
      console.log("[v0] 🚀 Redirigiendo a:", targetPath)
      console.log("[v0] 🚀 Usando router.push (no window.location.href) para mantener estado de React")
      
      // Usar router.push en lugar de window.location.href para mantener el estado de React
      // Esto es crítico en Android/Capacitor donde window.location.href causa recarga completa
      // y puede perder el estado de la sesión
      try {
        router.push(targetPath)
        console.log("[v0] ✅ router.push ejecutado correctamente")
        
        // Forzar actualización del router después de un breve delay
        await new Promise(resolve => setTimeout(resolve, 200))
        router.refresh()
        console.log("[v0] ✅ router.refresh ejecutado")
      } catch (routerError) {
        console.error("[v0] ❌ Error con router.push:", routerError)
        // Fallback: usar window.location.href solo si router.push falla
        console.log("[v0] ⚠️ Usando window.location.href como fallback")
        window.location.href = targetPath
      }
      // NO establecer setIsLoading(false) aquí - dejar que la redirección maneje el cambio
    } catch (error: unknown) {
      console.error("[v0] Login error:", error)
      setError(error instanceof Error ? error.message : "Error al iniciar sesión")
      setIsLoading(false) // Solo quitar loading si hay error
    }
  }

  if (isLoading) {
    return (
      <div className="flex min-h-svh w-full items-center justify-center p-6 bg-gradient-to-br from-primary/5 via-background to-accent/5">
        <div className="flex flex-col items-center gap-4">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary">
            <Clock className="h-8 w-8 text-primary-foreground animate-pulse" />
          </div>
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          <p className="text-lg font-medium text-foreground">Iniciando sesión...</p>
          <p className="text-sm text-muted-foreground">Por favor espera</p>
        </div>
      </div>
    )
  }

  return (
    <div className="flex min-h-svh w-full items-center justify-center p-6 bg-gradient-to-br from-primary/5 via-background to-accent/5">
      <div className="w-full max-w-sm">
        <div className="flex flex-col gap-6">
          <div className="flex flex-col items-center gap-2 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary">
              <Clock className="h-8 w-8 text-primary-foreground" />
            </div>
            <h1 className="text-2xl font-bold">Control de Horas</h1>
            <p className="text-sm text-muted-foreground">Sistema de registro de jornada laboral</p>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-xl">Iniciar Sesión</CardTitle>
              <CardDescription>Ingresa tus credenciales para acceder</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleLogin}>
                <div className="flex flex-col gap-4">
                  <div className="grid gap-2">
                    <Label htmlFor="email">Correo Electrónico</Label>
                    <Input
                      id="email"
                      type="email"
                      placeholder="tu@email.com"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      disabled={isLoading}
                    />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="password">Contraseña</Label>
                    <Input
                      id="password"
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      disabled={isLoading}
                    />
                  </div>
                  {error && <div className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{error}</div>}
                  <Button type="submit" className="w-full" disabled={isLoading}>
                    {isLoading ? "Iniciando sesión..." : "Iniciar Sesión"}
                  </Button>
                </div>
                <div className="mt-4 text-center text-sm">
                  ¿No tienes cuenta?{" "}
                  <Link href="/signup" className="font-medium text-primary underline-offset-4 hover:underline">
                    Regístrate
                  </Link>
                </div>
              </form>
            </CardContent>
          </Card>

          <div className="text-center">
            <p className="text-xs text-muted-foreground">Versión {APP_VERSION}</p>
          </div>
        </div>
      </div>
    </div>
  )
}
