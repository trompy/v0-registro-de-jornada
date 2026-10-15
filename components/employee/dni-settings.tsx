"use client"

import { useState, useEffect } from "react"
import { createClient } from "@/lib/supabase/client"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { useToast } from "@/hooks/use-toast"
import { Loader2, IdCard } from "lucide-react"

interface DniSettingsProps {
  userId: string
}

// Validación básica de DNI/NIE español:
//  - DNI: 8 dígitos + letra
//  - NIE: X/Y/Z + 7 dígitos + letra
const DNI_REGEX = /^(\d{8}[A-Z]|[XYZ]\d{7}[A-Z])$/

export function DniSettings({ userId }: DniSettingsProps) {
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [dni, setDni] = useState("")
  const { toast } = useToast()
  const supabase = createClient()

  useEffect(() => {
    if (userId) {
      loadDni()
    }
  }, [userId])

  async function loadDni() {
    try {
      setLoading(true)
      const { data, error } = await supabase
        .from("profiles")
        .select("dni_nie")
        .eq("id", userId)
        .single()

      if (error) throw error
      setDni(data?.dni_nie || "")
    } catch (error: any) {
      console.error("Error loading DNI:", error)
    } finally {
      setLoading(false)
    }
  }

  async function handleSave() {
    const normalized = dni.trim().toUpperCase()

    // Permitir vacío (borrar), pero si hay valor debe ser válido
    if (normalized && !DNI_REGEX.test(normalized)) {
      toast({
        title: "Formato inválido",
        description: "Introduce un DNI (8 dígitos + letra) o NIE (X/Y/Z + 7 dígitos + letra)",
        variant: "destructive",
      })
      return
    }

    try {
      setSaving(true)
      const { error } = await supabase
        .from("profiles")
        .update({ dni_nie: normalized || null })
        .eq("id", userId)

      if (error) throw error

      setDni(normalized)
      toast({
        title: "Guardado",
        description: "Tu DNI/NIE ha sido actualizado",
      })
    } catch (error: any) {
      console.error("Error saving DNI:", error)
      toast({
        title: "Error",
        description: "No se pudo guardar el DNI/NIE",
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
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <IdCard className="h-5 w-5" />
          DNI / NIE
        </CardTitle>
        <CardDescription>
          Tu DNI o NIE aparecerá en las hojas de registro de jornada que descargue la empresa
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="dni">DNI/NIE (opcional)</Label>
          <Input
            id="dni"
            type="text"
            placeholder="12345678Z"
            maxLength={9}
            autoCapitalize="characters"
            value={dni}
            onChange={(e) => setDni(e.target.value.toUpperCase())}
          />
          <p className="text-sm text-muted-foreground">
            DNI: 8 dígitos + letra. NIE: X, Y o Z + 7 dígitos + letra. Sin espacios.
          </p>
        </div>

        <Button onClick={handleSave} disabled={saving} className="w-full">
          {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          Guardar DNI/NIE
        </Button>
      </CardContent>
    </Card>
  )
}
