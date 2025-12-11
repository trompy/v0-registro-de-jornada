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

      // Esperar un momento para asegurar que la sesión se guarde
      await new Promise(resolve => setTimeout(resolve, 500))
      
      // Verificar que la sesión se guardó correctamente
      const { data: { user: verifyUser } } = await supabase.auth.getUser()
      if (!verifyUser) {
        throw new Error("Error al guardar la sesión. Intenta nuevamente.")
      }

      // Mantener el loading mientras se redirige - NO quitar el loading
      // El spinner se mantendrá visible hasta que la página se redirija
      if (profile.role === "admin") {
        // Usar window.location para forzar la navegación completa
        window.location.href = "/admin"
      } else {
        window.location.href = "/employee"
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
