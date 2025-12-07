"use client"

import { useState, useEffect } from "react"
import { createClient } from "@/lib/supabase/client"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { useToast } from "@/hooks/use-toast"
import { Loader2, Phone, Mail, User, Key } from "lucide-react"

interface ProfileTabProps {
  userId?: string
}

export function ProfileTab({ userId }: ProfileTabProps) {
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [profile, setProfile] = useState<any>(null)
  const [phoneNumber, setPhoneNumber] = useState("")
  const { toast } = useToast()
  const supabase = createClient()

  useEffect(() => {
    if (userId) {
      loadProfile()
    }
  }, [userId])

  async function loadProfile() {
    try {
      setLoading(true)
      const { data, error } = await supabase.from("profiles").select("*").eq("id", userId).single()

      if (error) throw error

      setProfile(data)
      setPhoneNumber(data.phone_number || "")
    } catch (error: any) {
      console.error("Error loading profile:", error)
      toast({
        title: "Error",
        description: "No se pudo cargar tu perfil",
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }

  async function handleSavePhone() {
    try {
      setSaving(true)

      // Validar formato de teléfono (opcional pero recomendado)
      if (phoneNumber && !/^\+?[1-9]\d{1,14}$/.test(phoneNumber.replace(/\s/g, ""))) {
        toast({
          title: "Formato inválido",
          description: "Por favor ingresa un número de teléfono válido (ej: +34612345678)",
          variant: "destructive",
        })
        return
      }

      const { error } = await supabase
        .from("profiles")
        .update({ phone_number: phoneNumber || null })
        .eq("id", userId)

      if (error) throw error

      toast({
        title: "Guardado",
        description: "Tu número de teléfono ha sido actualizado",
      })

      loadProfile()
    } catch (error: any) {
      console.error("Error saving phone:", error)
      toast({
        title: "Error",
        description: "No se pudo guardar el número de teléfono",
        variant: "destructive",
      })
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <User className="h-5 w-5" />
            Información del Perfil
          </CardTitle>
          <CardDescription>Consulta la información básica de tu cuenta</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label className="flex items-center gap-2">
              <User className="h-4 w-4" />
              Nombre completo
            </Label>
            <Input value={profile?.full_name || ""} disabled />
          </div>

          <div className="space-y-2">
            <Label className="flex items-center gap-2">
              <Mail className="h-4 w-4" />
              Correo electrónico
            </Label>
            <Input value={profile?.email || ""} disabled />
          </div>

          <div className="space-y-2">
            <Label className="flex items-center gap-2">
              <Key className="h-4 w-4" />
              Rol
            </Label>
            <Input value={profile?.role || ""} disabled className="capitalize" />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Phone className="h-5 w-5" />
            Número de Teléfono
          </CardTitle>
          <CardDescription>
            Asocia un número de teléfono a tu cuenta para poder iniciar sesión con él en lugar del correo
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="phone">Número de teléfono (opcional)</Label>
            <Input
              id="phone"
              type="tel"
              placeholder="+34612345678"
              value={phoneNumber}
              onChange={(e) => setPhoneNumber(e.target.value)}
            />
            <p className="text-sm text-muted-foreground">Formato: +34612345678 (incluye el código de país)</p>
          </div>

          <div className="bg-blue-50 dark:bg-blue-950 border border-blue-200 dark:border-blue-800 rounded-lg p-4">
            <h4 className="font-medium text-blue-900 dark:text-blue-100 mb-2">¿Para qué sirve?</h4>
            <ul className="space-y-1 text-sm text-blue-800 dark:text-blue-200">
              <li>• Iniciar sesión con tu número en lugar del email</li>
              <li>• Recuperar tu cuenta si olvidas tu contraseña</li>
              <li>• Recibir notificaciones importantes (opcional)</li>
            </ul>
          </div>

          <Button onClick={handleSavePhone} disabled={saving} className="w-full">
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Guardar número de teléfono
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}
