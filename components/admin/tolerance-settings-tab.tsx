"use client"

import { useEffect, useState } from "react"
import { createClient } from "@/lib/supabase/client"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { Clock, Loader2, Save, Settings } from "lucide-react"
import { Alert, AlertDescription } from "@/components/ui/alert"

interface ToleranceSettingsTabProps {
  companyId: string
  adminId: string
}

export function ToleranceSettingsTab({ companyId, adminId }: ToleranceSettingsTabProps) {
  const supabase = createClient()
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [success, setSuccess] = useState(false)
  const [settings, setSettings] = useState({
    early_arrival_threshold: 15,
    late_arrival_tolerance: 10,
    early_departure_tolerance: 10,
    late_departure_threshold: 30,
    enabled: true,
    notify_on_late_arrival: false,
    notify_admin_on_repeated_late: true,
    repeated_late_threshold: 3,
  })

  const parseNumber = (value: string, fallback: number) => {
    const parsed = Number.parseInt(value, 10)
    return Number.isFinite(parsed) ? parsed : fallback
  }

  useEffect(() => {
    loadSettings()
  }, [companyId])

  const loadSettings = async () => {
    try {
      if (!companyId) {
        setLoading(false)
        return
      }
      const { data, error } = await supabase
        .from("schedule_tolerance_settings")
        .select("*")
        .eq("company_id", companyId)
        .is("work_center_id", null)
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle()

      if (error) {
        if (error.code === "PGRST116") {
          console.log("[v0] No hay configuración de tolerancia, usando valores por defecto")
        } else {
          throw error
        }
      } else if (data) {
        setSettings({
          early_arrival_threshold: data.early_arrival_threshold ?? 15,
          late_arrival_tolerance: data.late_arrival_tolerance ?? 10,
          early_departure_tolerance: data.early_departure_tolerance ?? 10,
          late_departure_threshold: data.late_departure_threshold ?? 30,
          enabled: data.enabled ?? true,
          notify_on_late_arrival: data.notify_on_late_arrival ?? false,
          notify_admin_on_repeated_late: data.notify_admin_on_repeated_late ?? true,
          repeated_late_threshold: data.repeated_late_threshold ?? 3,
        })
      }
    } catch (err) {
      console.error("[v0] Error cargando configuración:", err)
    } finally {
      setLoading(false)
    }
  }

  const handleSave = async () => {
    setSaving(true)
    setSuccess(false)

    try {
      const { error } = await supabase.from("schedule_tolerance_settings").upsert(
        {
          company_id: companyId,
          work_center_id: null,
          ...settings,
          created_by: adminId,
        },
        {
          onConflict: "company_id,work_center_id",
        },
      )

      if (error) throw error

      setSuccess(true)
      setTimeout(() => setSuccess(false), 3000)
    } catch (err) {
      console.error("[v0] Error guardando configuración:", err)
      alert("Error al guardar la configuración")
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <Card>
        <CardContent className="p-6 flex items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Settings className="h-5 w-5" />
            Configuración de Tolerancia Horaria
          </CardTitle>
          <CardDescription>
            Define los márgenes de flexibilidad para llegadas y salidas de los empleados
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="flex items-center justify-between p-4 border rounded-lg">
            <div>
              <Label className="text-base font-medium">Sistema de Tolerancia</Label>
              <p className="text-sm text-muted-foreground">Activar marcadores visuales de puntualidad</p>
            </div>
            <Switch
              checked={settings.enabled}
              onCheckedChange={(checked) => setSettings({ ...settings, enabled: checked })}
            />
          </div>

          {settings.enabled && (
            <>
              <div className="space-y-4 p-4 border rounded-lg bg-blue-50/50">
                <div className="flex items-center gap-2 text-blue-900">
                  <Clock className="h-4 w-4" />
                  <h3 className="font-medium">Tolerancia para Llegadas</h3>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>Llegada Temprana (minutos antes)</Label>
                    <Input
                      type="number"
                      min="0"
                      max="60"
                      value={settings.early_arrival_threshold}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          early_arrival_threshold: parseNumber(e.target.value, settings.early_arrival_threshold),
                        })
                      }
                    />
                    <p className="text-xs text-muted-foreground mt-1">Se marcará en verde</p>
                  </div>

                  <div>
                    <Label>Tolerancia de Retraso (minutos)</Label>
                    <Input
                      type="number"
                      min="0"
                      max="60"
                      value={settings.late_arrival_tolerance}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          late_arrival_tolerance: parseNumber(e.target.value, settings.late_arrival_tolerance),
                        })
                      }
                    />
                    <p className="text-xs text-muted-foreground mt-1">Se marcará en amarillo si supera</p>
                  </div>
                </div>
              </div>

              <div className="space-y-4 p-4 border rounded-lg bg-purple-50/50">
                <div className="flex items-center gap-2 text-purple-900">
                  <Clock className="h-4 w-4" />
                  <h3 className="font-medium">Tolerancia para Salidas</h3>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>Tolerancia Salida Temprana (minutos)</Label>
                    <Input
                      type="number"
                      min="0"
                      max="60"
                      value={settings.early_departure_tolerance}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          early_departure_tolerance: parseNumber(e.target.value, settings.early_departure_tolerance),
                        })
                      }
                    />
                    <p className="text-xs text-muted-foreground mt-1">Se marcará si sale antes</p>
                  </div>

                  <div>
                    <Label>Salida Tardía (minutos después)</Label>
                    <Input
                      type="number"
                      min="0"
                      max="120"
                      value={settings.late_departure_threshold}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          late_departure_threshold: parseNumber(e.target.value, settings.late_departure_threshold),
                        })
                      }
                    />
                    <p className="text-xs text-muted-foreground mt-1">Se marcará en verde</p>
                  </div>
                </div>
              </div>

              <div className="space-y-4 p-4 border rounded-lg">
                <h3 className="font-medium">Notificaciones</h3>

                <div className="flex items-center justify-between">
                  <div>
                    <Label>Notificar al empleado por retraso</Label>
                    <p className="text-sm text-muted-foreground">Enviar notificación cuando llegue tarde</p>
                  </div>
                  <Switch
                    checked={settings.notify_on_late_arrival}
                    onCheckedChange={(checked) => setSettings({ ...settings, notify_on_late_arrival: checked })}
                  />
                </div>

                <div className="flex items-center justify-between">
                  <div>
                    <Label>Notificar al admin por retrasos repetidos</Label>
                    <p className="text-sm text-muted-foreground">
                      Alertar al administrador cuando hay múltiples retrasos
                    </p>
                  </div>
                  <Switch
                    checked={settings.notify_admin_on_repeated_late}
                    onCheckedChange={(checked) => setSettings({ ...settings, notify_admin_on_repeated_late: checked })}
                  />
                </div>

                {settings.notify_admin_on_repeated_late && (
                  <div>
                    <Label>Número de retrasos para notificar</Label>
                    <Input
                      type="number"
                      min="1"
                      max="10"
                      value={settings.repeated_late_threshold}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          repeated_late_threshold: parseNumber(e.target.value, settings.repeated_late_threshold),
                        })
                      }
                    />
                  </div>
                )}
              </div>
            </>
          )}

          {success && (
            <Alert className="border-green-200 bg-green-50">
              <AlertDescription className="text-green-800">Configuración guardada correctamente</AlertDescription>
            </Alert>
          )}

          <Button onClick={handleSave} disabled={saving} className="w-full">
            {saving ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Guardando...
              </>
            ) : (
              <>
                <Save className="mr-2 h-4 w-4" />
                Guardar Configuración
              </>
            )}
          </Button>
        </CardContent>
      </Card>

      <Card className="bg-gradient-to-br from-blue-50 to-purple-50">
        <CardHeader>
          <CardTitle className="text-base">Leyenda de Marcadores</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-center gap-3">
            <div className="w-3 h-3 rounded-full bg-green-500"></div>
            <span className="text-sm">
              <strong>Verde:</strong> Llegada temprana o salida después de hora
            </span>
          </div>
          <div className="flex items-center gap-3">
            <div className="w-3 h-3 rounded-full bg-blue-500"></div>
            <span className="text-sm">
              <strong>Azul:</strong> Llegada a tiempo (dentro de tolerancia)
            </span>
          </div>
          <div className="flex items-center gap-3">
            <div className="w-3 h-3 rounded-full bg-yellow-500"></div>
            <span className="text-sm">
              <strong>Amarillo:</strong> Llegada con retraso leve (dentro de tolerancia)
            </span>
          </div>
          <div className="flex items-center gap-3">
            <div className="w-3 h-3 rounded-full bg-red-500"></div>
            <span className="text-sm">
              <strong>Rojo:</strong> Llegada tarde (fuera de tolerancia)
            </span>
          </div>
          <div className="flex items-center gap-3">
            <div className="w-3 h-3 rounded-full bg-orange-500"></div>
            <span className="text-sm">
              <strong>Naranja:</strong> Salida temprana
            </span>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
