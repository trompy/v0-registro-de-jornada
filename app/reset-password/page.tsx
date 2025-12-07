"use client"

import type React from "react"

import { createClient } from "@/lib/supabase/client"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState, useEffect } from "react"
import { Clock, CheckCircle2 } from "lucide-react"

export default function ResetPasswordPage() {
  const [password, setPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [isValidToken, setIsValidToken] = useState(false)
  const router = useRouter()

  useEffect(() => {
    const checkSession = async () => {
      const supabase = createClient()
      const {
        data: { session },
      } = await supabase.auth.getSession()

      if (!session) {
        setError("Enlace de recuperación inválido o expirado. Solicita uno nuevo.")
      } else {
        setIsValidToken(true)
      }
    }

    checkSession()
  }, [])

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsLoading(true)
    setError(null)

    if (password !== confirmPassword) {
      setError("Las contraseñas no coinciden")
      setIsLoading(false)
      return
    }

    if (password.length < 6) {
      setError("La contraseña debe tener al menos 6 caracteres")
      setIsLoading(false)
      return
    }

    try {
      const supabase = createClient()

      const { error } = await supabase.auth.updateUser({
        password: password,
      })

      if (error) throw error

      setSuccess(true)

      setTimeout(() => {
        router.push("/login")
      }, 3000)
    } catch (error: unknown) {
      console.error("[v0] Password update error:", error)
      setError(error instanceof Error ? error.message : "Error al actualizar la contraseña")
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
            <h1 className="text-2xl font-bold">Nueva Contraseña</h1>
            <p className="text-sm text-muted-foreground">Ingresa tu nueva contraseña</p>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-xl">Restablecer Contraseña</CardTitle>
              <CardDescription>Elige una contraseña segura</CardDescription>
            </CardHeader>
            <CardContent>
              {success ? (
                <div className="space-y-4">
                  <div className="flex items-center justify-center">
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-green-500/10">
                      <CheckCircle2 className="h-6 w-6 text-green-500" />
                    </div>
                  </div>
                  <div className="space-y-2 text-center">
                    <p className="font-medium">Contraseña actualizada correctamente</p>
                    <p className="text-sm text-muted-foreground">
                      Serás redirigido al inicio de sesión en unos segundos...
                    </p>
                  </div>
                  <Button asChild className="w-full">
                    <Link href="/login">Ir al inicio de sesión</Link>
                  </Button>
                </div>
              ) : !isValidToken ? (
                <div className="space-y-4">
                  <div className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
                    {error || "Enlace de recuperación inválido o expirado"}
                  </div>
                  <Button asChild className="w-full">
                    <Link href="/forgot-password">Solicitar nuevo enlace</Link>
                  </Button>
                  <Button variant="ghost" asChild className="w-full">
                    <Link href="/login">Volver al inicio de sesión</Link>
                  </Button>
                </div>
              ) : (
                <form onSubmit={handleResetPassword}>
                  <div className="flex flex-col gap-4">
                    <div className="grid gap-2">
                      <Label htmlFor="password">Nueva Contraseña</Label>
                      <Input
                        id="password"
                        type="password"
                        required
                        minLength={6}
                        placeholder="Mínimo 6 caracteres"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                      />
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor="confirmPassword">Confirmar Contraseña</Label>
                      <Input
                        id="confirmPassword"
                        type="password"
                        required
                        minLength={6}
                        placeholder="Repite la contraseña"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                      />
                    </div>
                    {error && <div className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{error}</div>}
                    <Button type="submit" className="w-full" disabled={isLoading}>
                      {isLoading ? "Actualizando..." : "Actualizar Contraseña"}
                    </Button>
                    <Button type="button" variant="ghost" asChild className="w-full">
                      <Link href="/login">Cancelar</Link>
                    </Button>
                  </div>
                </form>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
