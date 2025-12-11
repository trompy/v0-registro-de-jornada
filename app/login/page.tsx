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
import { isPhoneNumber, normalizePhoneNumber } from "@/lib/phone-utils"

export default function LoginPage() {
  const [emailOrPhone, setEmailOrPhone] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const router = useRouter()

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    const supabase = createClient()
    setIsLoading(true)
    setError(null)

    const loginTimeout = setTimeout(() => {
      setIsLoading(false)
      setError("La conexión está tardando demasiado. Verifica tu conexión a internet e intenta de nuevo.")
    }, 30000)

    try {
      const inputValue = emailOrPhone.trim()
      const isPhone = isPhoneNumber(inputValue)
      let userEmail = inputValue

      if (isPhone) {
        const normalizedInput = normalizePhoneNumber(inputValue)

        const profileTimeout = new Promise((_, reject) =>
          setTimeout(() => reject(new Error("Timeout al buscar perfil")), 10000),
        )

        // Buscar por coincidencia exacta primero
        let { data: profileData, error: profileError } = (await Promise.race([
          supabase
            .from("profiles")
            .select("email, phone_number")
            .eq("phone_number", inputValue)
            .eq("is_active", true)
            .maybeSingle(),
          profileTimeout,
        ])) as any

        // Si no encuentra por coincidencia exacta, buscar todos los perfiles y comparar
        if (!profileData) {
          const { data: allProfiles, error: allError } = (await Promise.race([
            supabase
              .from("profiles")
              .select("email, phone_number")
              .not("phone_number", "is", null)
              .eq("is_active", true),
            profileTimeout,
          ])) as any

          if (allError) throw allError

          // Buscar coincidencia flexible (con o sin prefijo)
          profileData =
            allProfiles?.find((profile: any) => {
              if (!profile.phone_number) return false
              const storedNormalized = normalizePhoneNumber(profile.phone_number)

              // Coincidencia exacta
              if (storedNormalized === normalizedInput) return true

              // El input sin prefijo coincide con el final del número almacenado
              // Ej: almacenado: +34612345678, input: 612345678
              if (storedNormalized.endsWith(normalizedInput) && normalizedInput.length >= 9) {
                return true
              }

              return false
            }) || null
        }

        if (!profileData) {
          throw new Error("No se encontró ninguna cuenta asociada a este número de teléfono")
        }

        userEmail = profileData.email
      }

      const { data, error } = await supabase.auth.signInWithPassword({
        email: userEmail,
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

      clearTimeout(loginTimeout)

      if (profile.company_id) {
        localStorage.setItem("selectedCompanyId", profile.company_id)
      }

      if (profile.role === "admin") {
        router.push("/admin")
      } else {
        router.push("/employee")
      }
    } catch (error: unknown) {
      clearTimeout(loginTimeout)
      console.error("[v0] Login error:", error)
      setError(error instanceof Error ? error.message : "Error al iniciar sesión")
    } finally {
      setIsLoading(false)
    }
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
                    <Label htmlFor="emailOrPhone">Correo Electrónico o Teléfono</Label>
                    <Input
                      id="emailOrPhone"
                      type="text"
                      placeholder="tu@email.com o 612345678"
                      required
                      value={emailOrPhone}
                      onChange={(e) => setEmailOrPhone(e.target.value)}
                    />
                  </div>
                  <div className="grid gap-2">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="password">Contraseña</Label>
                      <Link
                        href="/forgot-password"
                        className="text-xs text-muted-foreground hover:text-primary underline-offset-4 hover:underline"
                      >
                        ¿Olvidaste tu contraseña?
                      </Link>
                    </div>
                    <Input
                      id="password"
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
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
            <p className="text-xs text-muted-foreground">Versión 2.8.0</p>
          </div>
        </div>
      </div>
    </div>
  )
}
