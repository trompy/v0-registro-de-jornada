"use client"

import { useState, useEffect } from "react"
import { createClient } from "@/lib/supabase/client"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Badge } from "@/components/ui/badge"
import { ArrowLeft, Copy, Check, Plus, Users, Clock } from "lucide-react"
import Link from "next/link"

export default function GenerateCodePage() {
  const [generatedCode, setGeneratedCode] = useState("")
  const [activeCodes, setActiveCodes] = useState<any[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [copied, setCopied] = useState(false)
  const [formData, setFormData] = useState({
    role: "employee",
    max_uses: "1",
    expires_in_hours: "168", // 7 días
  })

  const fetchActiveCodes = async () => {
    const supabase = createClient()

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser()
      const { data: profile } = await supabase.from("profiles").select("company_id").eq("id", user.id).single()

      const { data: codes } = await supabase
        .from("invitation_codes")
        .select("*")
        .eq("company_id", profile.company_id)
        .eq("is_active", true)
        .order("created_at", { ascending: false })

      setActiveCodes(codes || [])
    } catch (error) {
      console.error("Error fetching codes:", error)
    }
  }

  const generateCode = async () => {
    const supabase = createClient()
    setIsLoading(true)

    try {
      console.log("[v0] 🔑 Iniciando generación de código...")

      // Obtener company_id del usuario actual
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser()

      if (userError) {
        console.error("[v0] ❌ Error obteniendo usuario:", userError)
        throw userError
      }

      if (!user) {
        console.error("[v0] ❌ No hay usuario autenticado")
        throw new Error("No hay usuario autenticado")
      }

      console.log("[v0] ✅ Usuario autenticado:", user.id)

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("company_id, role")
        .eq("id", user.id)
        .single()

      if (profileError) {
        console.error("[v0] ❌ Error obteniendo perfil:", profileError)
        throw profileError
      }

      if (!profile) {
        console.error("[v0] ❌ Perfil no encontrado")
        throw new Error("Perfil no encontrado")
      }

      console.log("[v0] ✅ Perfil obtenido:", profile)

      if (!profile.company_id) {
        console.error("[v0] ❌ Usuario no tiene company_id")
        throw new Error("Usuario no pertenece a ninguna empresa")
      }

      if (profile.role !== "admin") {
        console.error("[v0] ❌ Usuario no es admin:", profile.role)
        throw new Error("Solo los administradores pueden generar códigos")
      }

      // Generar código aleatorio de 8 caracteres
      const characters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"
      let newCode = ""
      for (let i = 0; i < 8; i++) {
        newCode += characters.charAt(Math.floor(Math.random() * characters.length))
      }

      // Calcular fecha de expiración
      const expiresAt = new Date()
      expiresAt.setHours(expiresAt.getHours() + Number.parseInt(formData.expires_in_hours))

      console.log("[v0] 🔄 Insertando código directamente:", {
        code: newCode,
        company_id: profile.company_id,
        role: formData.role,
        max_uses: Number.parseInt(formData.max_uses),
        expires_at: expiresAt.toISOString(),
      })

      // Insertar directamente en la tabla
      const { data: insertedCode, error } = await supabase
        .from("invitation_codes")
        .insert({
          code: newCode,
          company_id: profile.company_id,
          role: formData.role,
          max_uses: Number.parseInt(formData.max_uses),
          uses_count: 0,
          expires_at: expiresAt.toISOString(),
          is_active: true,
          created_by: user.id,
        })
        .select()
        .single()

      if (error) {
        console.error("[v0] ❌ Error en INSERT:", error)
        throw error
      }

      console.log("[v0] ✅ Código insertado:", insertedCode)

      setGeneratedCode(newCode)
      await fetchActiveCodes() // Actualizar lista de códigos
    } catch (error: any) {
      console.error("[v0] ❌ Error general:", error)
      alert(`Error al generar el código: ${error.message || "Error desconocido"}`)
    } finally {
      setIsLoading(false)
    }
  }

  const copyToClipboard = async () => {
    await navigator.clipboard.writeText(generatedCode)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const deactivateCode = async (codeId: string) => {
    if (!confirm("¿Estás seguro de que quieres desactivar este código?")) return

    const supabase = createClient()

    try {
      const { error } = await supabase.from("invitation_codes").update({ is_active: false }).eq("id", codeId)

      if (error) throw error

      await fetchActiveCodes()
      alert("Código desactivado exitosamente")
    } catch (error) {
      console.error("Error deactivating code:", error)
      alert("Error al desactivar el código")
    }
  }

  useEffect(() => {
    fetchActiveCodes()
  }, [])

  return (
    <div className="container mx-auto p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Button asChild variant="outline" size="sm">
          <Link href="/admin">
            <ArrowLeft className="h-4 w-4 mr-2" />
            Volver al Panel
          </Link>
        </Button>
        <div>
          <h1 className="text-3xl font-bold">Generar Códigos de Invitación</h1>
          <p className="text-gray-600">Crea códigos para que nuevos empleados se unan a tu empresa</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Formulario para generar código */}
        <Card>
          <CardHeader>
            <CardTitle>Configurar Código</CardTitle>
            <CardDescription>Personaliza los parámetros del código de invitación</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="role">Rol del empleado</Label>
              <Select
                value={formData.role}
                onValueChange={(value) => setFormData((prev) => ({ ...prev, role: value }))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="employee">Empleado</SelectItem>
                  <SelectItem value="manager">Manager</SelectItem>
                  <SelectItem value="admin">Administrador</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="maxUses">Número máximo de usos</Label>
              <Input
                id="maxUses"
                type="number"
                min="1"
                max="50"
                value={formData.max_uses}
                onChange={(e) => setFormData((prev) => ({ ...prev, max_uses: e.target.value }))}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="expiresIn">Expira en (horas)</Label>
              <Select
                value={formData.expires_in_hours}
                onValueChange={(value) => setFormData((prev) => ({ ...prev, expires_in_hours: value }))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="24">24 horas (1 día)</SelectItem>
                  <SelectItem value="72">72 horas (3 días)</SelectItem>
                  <SelectItem value="168">168 horas (7 días)</SelectItem>
                  <SelectItem value="720">720 horas (30 días)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <Button onClick={generateCode} disabled={isLoading} className="w-full">
              <Plus className="h-4 w-4 mr-2" />
              {isLoading ? "Generando..." : "Generar Código"}
            </Button>

            {generatedCode && (
              <div className="p-4 bg-green-50 border border-green-200 rounded-lg space-y-3">
                <p className="text-sm text-green-800 font-medium">¡Código generado!</p>
                <div className="flex items-center gap-2">
                  <code className="flex-1 text-lg font-bold text-green-900 bg-green-100 px-3 py-2 rounded">
                    {generatedCode}
                  </code>
                  <Button onClick={copyToClipboard} size="sm" variant="outline">
                    {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  </Button>
                </div>
                <p className="text-xs text-green-600">
                  Comparte este código con el nuevo empleado. Expira en{" "}
                  {Number.parseInt(formData.expires_in_hours) / 24} días.
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Códigos activos */}
        <Card>
          <CardHeader>
            <CardTitle>Códigos Activos</CardTitle>
            <CardDescription>{activeCodes.length} códigos disponibles</CardDescription>
          </CardHeader>
          <CardContent>
            {activeCodes.length === 0 ? (
              <div className="text-center py-8">
                <Users className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                <p className="text-gray-600">No hay códigos activos</p>
                <p className="text-sm text-gray-500 mt-2">Genera tu primer código para comenzar</p>
              </div>
            ) : (
              <div className="space-y-3">
                {activeCodes.map((code) => (
                  <div key={code.id} className="p-3 border rounded-lg space-y-2">
                    <div className="flex items-center justify-between">
                      <code className="font-mono font-bold text-lg">{code.code}</code>
                      <Badge
                        variant={
                          code.uses_count >= code.max_uses
                            ? "destructive"
                            : new Date(code.expires_at) < new Date()
                              ? "destructive"
                              : "default"
                        }
                      >
                        {code.uses_count}/{code.max_uses} usos
                      </Badge>
                    </div>

                    <div className="flex items-center gap-4 text-sm text-gray-600">
                      <div className="flex items-center gap-1">
                        <Users className="h-3 w-3" />
                        <span>Rol: {code.role}</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        <span>Expira: {new Date(code.expires_at).toLocaleDateString()}</span>
                      </div>
                    </div>

                    <div className="flex gap-2 pt-2">
                      <Button variant="outline" size="sm" onClick={() => deactivateCode(code.id)} className="flex-1">
                        Desactivar
                      </Button>
                      <Button
                        size="sm"
                        onClick={() => {
                          navigator.clipboard.writeText(code.code)
                          alert("Código copiado al portapapeles")
                        }}
                        className="flex-1"
                      >
                        <Copy className="h-3 w-3 mr-1" />
                        Copiar
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
