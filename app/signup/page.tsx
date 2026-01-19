"use client"

import type React from "react"

import { createClient } from "../../lib/supabase/client"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { Clock, Building2, Users } from "lucide-react"

export default function SignUpPage() {
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [fullName, setFullName] = useState("")
  const [phoneNumber, setPhoneNumber] = useState("")
  const [companyName, setCompanyName] = useState("")
  const [invitationCode, setInvitationCode] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [success, setSuccess] = useState(false)
  const [signupType, setSignupType] = useState<"company" | "employee">("company")
  const router = useRouter()

  const handleCompanySignUp = async (e: React.FormEvent) => {
    e.preventDefault()
    const supabase = createClient()
    setIsLoading(true)
    setError(null)

    try {
      console.log("Starting company signup...")

      // Step 1: Create auth user
      const { data: authData, error: authError } = await supabase.auth.signUp({
        email: email.trim(),
        password: password.trim(),
        options: {
          data: {
            full_name: fullName.trim(),
            role: "admin",
          },
          emailRedirectTo: process.env.NEXT_PUBLIC_DEV_SUPABASE_REDIRECT_URL || `${window.location.origin}/login`,
        },
      })

      if (authError) throw authError
      if (!authData.user) throw new Error("No se pudo crear el usuario")

      console.log("Auth user created:", authData.user.id)

      // Step 2: Create company with owner_id
      const { data: companyData, error: companyError } = await supabase
        .from("companies")
        .insert({
          company_name: companyName.trim(),
          owner_id: authData.user.id,
          created_at: new Date().toISOString(),
        })
        .select()
        .single()

      if (companyError) {
        console.error("Company creation error:", companyError)
        throw new Error(`Error al crear la empresa: ${companyError.message}`)
      }
      console.log("Company created:", companyData.id)

      // Step 3: Create profile
      const { error: profileError } = await supabase.from("profiles").insert({
        id: authData.user.id,
        email: email.trim(),
        full_name: fullName.trim(),
        phone_number: phoneNumber.trim() || null,
        company_id: companyData.id,
        role: "admin",
        is_active: true,
        vacation_days_per_year: 24,
        vacation_days_used: 0,
        created_at: new Date().toISOString(),
      })

      if (profileError) {
        console.error("Profile creation error:", profileError)
        throw new Error(`Error al crear el perfil: ${profileError.message}`)
      }

      console.log("Profile created successfully")
      setSuccess(true)
    } catch (error: unknown) {
      console.error("Company signup error:", error)
      setError(error instanceof Error ? error.message : "Error al crear la empresa")
    } finally {
      setIsLoading(false)
    }
  }

  const handleEmployeeSignUp = async (e: React.FormEvent) => {
    e.preventDefault()
    const supabase = createClient()
    setIsLoading(true)
    setError(null)

    try {
      console.log("Starting employee signup...")

      // ✅ PASO 0: Verificar si el usuario existe pero está desactivado
      const { data: existingProfile } = await supabase
        .from("profiles")
        .select("id, is_active, company_id, role")
        .eq("email", email.trim())
        .maybeSingle()

      // Step 1: Validate invitation code
      const { data: invitationData, error: invitationError } = await supabase
        .from("invitation_codes")
        .select("*")
        .eq("code", invitationCode.toUpperCase())
        .eq("is_active", true)
        .single()

      if (invitationError || !invitationData) {
        throw new Error("Código de invitación inválido o expirado")
      }

      if (new Date(invitationData.expires_at) < new Date()) {
        throw new Error("El código de invitación ha expirado")
      }

      if (invitationData.uses_count >= invitationData.max_uses) {
        throw new Error("El código de invitación ya ha sido utilizado el máximo de veces")
      }

      // ✅ SI EXISTE USUARIO DESACTIVADO: Reactivarlo
      if (existingProfile && !existingProfile.is_active) {
        console.log("Reactivating existing user:", existingProfile.id)

        const { error: reactivateError } = await supabase
          .from("profiles")
          .update({
            is_active: true,
            full_name: fullName.trim(),
            phone_number: phoneNumber.trim() || null,
            company_id: invitationData.company_id,
            role: invitationData.role || "employee",
            deactivated_at: null,
            vacation_days_per_year: 24,
            vacation_days_used: 0,
          })
          .eq("id", existingProfile.id)

        if (reactivateError) throw reactivateError

        // Incrementar uso del código de invitación
        await supabase
          .from("invitation_codes")
          .update({
            uses_count: invitationData.uses_count + 1,
          })
          .eq("id", invitationData.id)

        console.log("User reactivated successfully")
        setSuccess(true)
        return
      }

      // ✅ SI EL USUARIO YA EXISTE Y ESTÁ ACTIVO: Error
      if (existingProfile && existingProfile.is_active) {
        throw new Error("Ya existe un usuario activo con este email")
      }

      // ✅ SI NO EXISTE: Crear nuevo usuario
      // Step 2: Create auth user
      const { data: authData, error: authError } = await supabase.auth.signUp({
        email: email.trim(),
        password: password.trim(),
        options: {
          data: {
            full_name: fullName.trim(),
            role: invitationData.role || "employee",
          },
          emailRedirectTo: process.env.NEXT_PUBLIC_DEV_SUPABASE_REDIRECT_URL || `${window.location.origin}/login`,
        },
      })

      if (authError) throw authError
      if (!authData.user) throw new Error("No se pudo crear el usuario")

      console.log("Auth user created:", authData.user.id)

      // Step 3: Create profile
      const { error: profileError } = await supabase.from("profiles").insert({
        id: authData.user.id,
        email: email.trim(),
        full_name: fullName.trim(),
        phone_number: phoneNumber.trim() || null,
        company_id: invitationData.company_id,
        role: invitationData.role || "employee",
        is_active: true,
        vacation_days_per_year: 24,
        vacation_days_used: 0,
        created_at: new Date().toISOString(),
      })

      if (profileError) {
        console.error("Profile creation error:", profileError)
        throw new Error(`Error al crear el perfil: ${profileError.message}`)
      }

      console.log("Profile created successfully")

      // Step 4: Increment invitation code usage
      await supabase
        .from("invitation_codes")
        .update({
          uses_count: invitationData.uses_count + 1,
        })
        .eq("id", invitationData.id)

      setSuccess(true)
    } catch (error: unknown) {
      console.error("Employee signup error:", error)
      setError(error instanceof Error ? error.message : "Error al unirse a la empresa")
    } finally {
      setIsLoading(false)
    }
  }

  if (success) {
    return (
      <div className="flex min-h-svh w-full items-center justify-center p-6 bg-gradient-to-br from-primary/5 via-background to-accent/5">
        <Card className="w-full max-w-sm">
          <CardHeader>
            <CardTitle className="text-xl text-center">
              {signupType === "company" ? "¡Empresa Creada!" : "¡Registro Exitoso!"}
            </CardTitle>
            <CardDescription className="text-center">
              {signupType === "company"
                ? "Tu empresa y cuenta han sido creadas exitosamente."
                : "Te has unido a la empresa exitosamente."}
              <br />
              Redirigiendo al inicio de sesión...
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    )
  }

  return (
    <div className="flex min-h-svh w-full items-center justify-center p-6 bg-gradient-to-br from-primary/5 via-background to-accent/5">
      <div className="w-full max-w-md">
        <div className="flex flex-col gap-6">
          <div className="flex flex-col items-center gap-2 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary">
              <Clock className="h-8 w-8 text-primary-foreground" />
            </div>
            <h1 className="text-2xl font-bold">Control de Horas</h1>
            <p className="text-sm text-muted-foreground">Crea tu cuenta para comenzar</p>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-xl">Crear Cuenta</CardTitle>
              <CardDescription>Elige cómo quieres registrarte</CardDescription>
            </CardHeader>
            <CardContent>
              <Tabs value={signupType} onValueChange={(v) => setSignupType(v as "company" | "employee")}>
                <TabsList className="grid w-full grid-cols-2">
                  <TabsTrigger value="company" className="gap-2">
                    <Building2 className="h-4 w-4" />
                    Nueva Empresa
                  </TabsTrigger>
                  <TabsTrigger value="employee" className="gap-2">
                    <Users className="h-4 w-4" />
                    Unirse a Empresa
                  </TabsTrigger>
                </TabsList>

                <TabsContent value="company" className="mt-4">
                  <form onSubmit={handleCompanySignUp}>
                    <div className="flex flex-col gap-4">
                      <div className="grid gap-2">
                        <Label htmlFor="companyName">Nombre de la Empresa</Label>
                        <Input
                          id="companyName"
                          type="text"
                          placeholder="Mi Empresa S.L."
                          required
                          value={companyName}
                          onChange={(e) => setCompanyName(e.target.value)}
                        />
                      </div>
                      <div className="grid gap-2">
                        <Label htmlFor="fullName">Tu Nombre Completo</Label>
                        <Input
                          id="fullName"
                          type="text"
                          placeholder="Juan Pérez"
                          required
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                        />
                      </div>
                      <div className="grid gap-2">
                        <Label htmlFor="phoneNumber">Número de Teléfono (opcional)</Label>
                        <Input
                          id="phoneNumber"
                          type="tel"
                          placeholder="612345678"
                          value={phoneNumber}
                          onChange={(e) => setPhoneNumber(e.target.value)}
                        />
                        <p className="text-xs text-muted-foreground">Podrás iniciar sesión con tu teléfono o email</p>
                      </div>
                      <div className="grid gap-2">
                        <Label htmlFor="email">Correo Electrónico</Label>
                        <Input
                          id="email"
                          type="email"
                          placeholder="tu@email.com"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                        />
                      </div>
                      <div className="grid gap-2">
                        <Label htmlFor="password">Contraseña</Label>
                        <Input
                          id="password"
                          type="password"
                          required
                          minLength={6}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                        />
                      </div>
                      <div className="rounded-lg bg-blue-50 p-3 text-sm text-blue-900">
                        Serás el administrador de tu empresa y podrás invitar empleados.
                      </div>
                      {error && (
                        <div className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{error}</div>
                      )}
                      <Button type="submit" className="w-full" disabled={isLoading}>
                        {isLoading ? "Creando empresa..." : "Crear Empresa"}
                      </Button>
                    </div>
                  </form>
                </TabsContent>

                <TabsContent value="employee" className="mt-4">
                  <form onSubmit={handleEmployeeSignUp}>
                    <div className="flex flex-col gap-4">
                      <div className="grid gap-2">
                        <Label htmlFor="invitationCode">Código de Invitación</Label>
                        <Input
                          id="invitationCode"
                          type="text"
                          placeholder="ABC12345"
                          required
                          value={invitationCode}
                          onChange={(e) => setInvitationCode(e.target.value.toUpperCase())}
                          maxLength={8}
                        />
                        <p className="text-xs text-muted-foreground">Solicita este código a tu administrador</p>
                      </div>
                      <div className="grid gap-2">
                        <Label htmlFor="fullName2">Tu Nombre Completo</Label>
                        <Input
                          id="fullName2"
                          type="text"
                          placeholder="Juan Pérez"
                          required
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                        />
                      </div>
                      <div className="grid gap-2">
                        <Label htmlFor="phoneNumber2">Número de Teléfono (opcional)</Label>
                        <Input
                          id="phoneNumber2"
                          type="tel"
                          placeholder="612345678"
                          value={phoneNumber}
                          onChange={(e) => setPhoneNumber(e.target.value)}
                        />
                        <p className="text-xs text-muted-foreground">Podrás iniciar sesión con tu teléfono o email</p>
                      </div>
                      <div className="grid gap-2">
                        <Label htmlFor="email2">Correo Electrónico</Label>
                        <Input
                          id="email2"
                          type="email"
                          placeholder="tu@email.com"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                        />
                      </div>
                      <div className="grid gap-2">
                        <Label htmlFor="password2">Contraseña</Label>
                        <Input
                          id="password2"
                          type="password"
                          required
                          minLength={6}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                        />
                      </div>
                      {error && (
                        <div className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{error}</div>
                      )}
                      <Button type="submit" className="w-full" disabled={isLoading}>
                        {isLoading ? "Uniéndose..." : "Unirse a Empresa"}
                      </Button>
                    </div>
                  </form>
                </TabsContent>
              </Tabs>

              <div className="mt-4 text-center text-sm">
                ¿Ya tienes cuenta?{" "}
                <Link href="/login" className="font-medium text-primary underline-offset-4 hover:underline">
                  Inicia sesión
                </Link>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
