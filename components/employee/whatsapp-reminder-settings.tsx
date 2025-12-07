"use client"

import { useState, useEffect } from "react"
import { createClient } from "@/lib/supabase/client"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { MessageSquare, AlertCircle, CheckCircle2, Phone } from "lucide-react"
import { validatePhoneNumber, formatPhoneNumber } from "@/lib/whatsapp-utils"
import { Alert, AlertDescription } from "@/components/ui/alert"

interface WhatsAppReminderSettingsProps {
  userId: string
}

export function WhatsAppReminderSettings({ userId }: WhatsAppReminderSettingsProps) {
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [phoneNumber, setPhoneNumber] = useState("")
  const [enabled, setEnabled] = useState(false)
  const [reminderMinutes, setReminderMinutes] = useState(15)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)
  const supabase = createClient()

  useEffect(() => {
    loadSettings()
  }, [userId])

  const loadSettings = async () => {
    try {
      const { data, error } = await supabase
        .from("profiles")
        .select("phone_number, whatsapp_reminders_enabled, reminder_time_minutes")
        .eq("id", userId)
        .single()

      if (error) throw error

      setPhoneNumber(data.phone_number || "")
      setEnabled(data.whatsapp_reminders_enabled || false)
      setReminderMinutes(data.reminder_time_minutes || 15)
    } catch (err) {
      console.error("[v0] Error cargando configuración WhatsApp:", err)
      setError("Error al cargar la configuración")
    } finally {
      setLoading(false)
    }
  }

  const handleSave = async () => {
    setError(null)
    setSuccess(false)

    if (enabled && !phoneNumber) {
      setError("Debes proporcionar un número de teléfono para habilitar los recordatorios")
      return
    }

    if (phoneNumber && !validatePhoneNumber(phoneNumber)) {
      setError("El número debe estar en formato internacional (ej: +34612345678)")
      return
    }

    setSaving(true)
    try {
      const { error } = await supabase
        .from("profiles")
        .update({
          phone_number: phoneNumber ? formatPhoneNumber(phoneNumber) : null,
          whatsapp_reminders_enabled: enabled,
          reminder_time_minutes: reminderMinutes,
        })
        .eq("id", userId)

      if (error) throw error

      setSuccess(true)
      setTimeout(() => setSuccess(false), 3000)
    } catch (err) {
      console.error("[v0] Error guardando configuración WhatsApp:", err)
      setError("Error al guardar la configuración")
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Phone className="h-5 w-5 text-blue-600" />
            Número de teléfono
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">Cargando...</p>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Phone className="h-5 w-5 text-blue-600" />
          Número de teléfono
        </CardTitle>
        <CardDescription>
          Asocia tu número de teléfono para iniciar sesión y recibir recordatorios por WhatsApp
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <Alert>
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            <strong>Usos del número de teléfono:</strong>
            <ul className="mt-2 ml-4 list-disc text-sm space-y-1">
              <li>Iniciar sesión con tu número en lugar del email</li>
              <li>Recibir recordatorios de fichaje por WhatsApp (opcional)</li>
            </ul>
          </AlertDescription>
        </Alert>

        <div className="space-y-2">
          <Label htmlFor="phone" className="text-base font-semibold">
            Tu número de teléfono
          </Label>
          <div className="flex items-center gap-2">
            <Phone className="h-4 w-4 text-muted-foreground" />
            <Input
              id="phone"
              type="tel"
              placeholder="+34612345678"
              value={phoneNumber}
              onChange={(e) => setPhoneNumber(e.target.value)}
              disabled={saving}
            />
          </div>
          <p className="text-xs text-muted-foreground">
            Incluye el código de país (ej: +34 para España, +52 para México)
          </p>
          {phoneNumber && <p className="text-xs text-green-600 font-medium">✓ Podrás iniciar sesión con este número</p>}
        </div>

        <div className="border-t pt-4">
          <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
            <MessageSquare className="h-4 w-4 text-green-600" />
            Recordatorios WhatsApp (opcional)
          </h3>

          <div className="flex items-center justify-between rounded-lg border p-4">
            <div className="space-y-0.5">
              <Label htmlFor="enabled">Habilitar recordatorios</Label>
              <p className="text-xs text-muted-foreground">
                Recibirás un mensaje si no has fichado después del inicio de tu turno
              </p>
            </div>
            <Switch id="enabled" checked={enabled} onCheckedChange={setEnabled} disabled={saving || !phoneNumber} />
          </div>

          {enabled && (
            <div className="space-y-2 mt-4">
              <Label htmlFor="minutes">Tiempo de espera antes del recordatorio (minutos)</Label>
              <Input
                id="minutes"
                type="number"
                min="5"
                max="60"
                value={reminderMinutes}
                onChange={(e) => setReminderMinutes(Number.parseInt(e.target.value))}
                disabled={saving}
              />
              <p className="text-xs text-muted-foreground">
                Recibirás el recordatorio {reminderMinutes} minutos después del inicio de tu turno si no has fichado
              </p>
              <Alert>
                <AlertCircle className="h-4 w-4" />
                <AlertDescription className="text-xs">
                  Los recordatorios solo se envían en días laborales, excluyendo festivos y vacaciones. Debes tener
                  WhatsApp instalado.
                </AlertDescription>
              </Alert>
            </div>
          )}
        </div>

        {error && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {success && (
          <Alert className="border-green-600 bg-green-50">
            <CheckCircle2 className="h-4 w-4 text-green-600" />
            <AlertDescription className="text-green-600">Configuración guardada correctamente</AlertDescription>
          </Alert>
        )}

        <Button onClick={handleSave} disabled={saving} className="w-full">
          {saving ? "Guardando..." : "Guardar configuración"}
        </Button>
      </CardContent>
    </Card>
  )
}
