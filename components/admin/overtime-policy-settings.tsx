"use client"

import { useEffect, useState } from "react"
import { createClient } from "@/lib/supabase/client"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { Settings, Loader2, Save } from "lucide-react"
import { Alert, AlertDescription } from "@/components/ui/alert"

interface OvertimePolicySettingsProps {
  companyId: string
}

export function OvertimePolicySettings({ companyId }: OvertimePolicySettingsProps) {
  const supabase = createClient()
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [success, setSuccess] = useState(false)
  const [policy, setPolicy] = useState({
    max_daily_overtime: 2.0,
    max_weekly_overtime: 10.0,
    max_annual_overtime: 80.0,
    daytime_overtime_rate: 1.5,
    nighttime_overtime_rate: 1.75,
    weekend_overtime_rate: 2.0,
    holiday_overtime_rate: 2.5,
    requires_approval: true,
    auto_approve_under_hours: 1.0,
    allow_time_off_compensation: true,
    require_overtime_reason: true,
  })

  useEffect(() => {
    loadPolicy()
  }, [companyId])

  const loadPolicy = async () => {
    try {
      const { data, error } = await supabase.from("overtime_policies").select("*").eq("company_id", companyId).single()

      if (error) {
        if (error.code === "PGRST116") {
          console.log("[v0] No hay política de horas extras, usando valores por defecto")
        } else {
          throw error
        }
      } else if (data) {
        setPolicy({
          max_daily_overtime: data.max_daily_overtime || 2.0,
          max_weekly_overtime: data.max_weekly_overtime || 10.0,
          max_annual_overtime: data.max_annual_overtime || 80.0,
          daytime_overtime_rate: data.daytime_overtime_rate || 1.5,
          nighttime_overtime_rate: data.nighttime_overtime_rate || 1.75,
          weekend_overtime_rate: data.weekend_overtime_rate || 2.0,
          holiday_overtime_rate: data.holiday_overtime_rate || 2.5,
          requires_approval: data.requires_approval ?? true,
          auto_approve_under_hours: data.auto_approve_under_hours || 1.0,
          allow_time_off_compensation: data.allow_time_off_compensation ?? true,
          require_overtime_reason: data.require_overtime_reason ?? true,
        })
      }
    } catch (err) {
      console.error("[v0] Error cargando política:", err)
    } finally {
      setLoading(false)
    }
  }

  const handleSave = async () => {
    setSaving(true)
    setSuccess(false)

    try {
      const { error } = await supabase.from("overtime_policies").upsert(
        {
          company_id: companyId,
          ...policy,
        },
        {
          onConflict: "company_id",
        },
      )

      if (error) throw error

      setSuccess(true)
      setTimeout(() => setSuccess(false), 3000)
    } catch (err) {
      console.error("[v0] Error guardando política:", err)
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
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Settings className="h-5 w-5" />
          Política de Horas Extraordinarias
        </CardTitle>
        <CardDescription>Configura límites, tasas de compensación y aprobaciones</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="space-y-4 p-4 border rounded-lg">
          <h3 className="font-medium">Límites Legales</h3>

          <div className="grid grid-cols-3 gap-4">
            <div>
              <Label>Máximo Diario (horas)</Label>
              <Input
                type="number"
                step="0.5"
                min="0"
                max="4"
                value={policy.max_daily_overtime}
                onChange={(e) => setPolicy({ ...policy, max_daily_overtime: Number.parseFloat(e.target.value) })}
              />
            </div>

            <div>
              <Label>Máximo Semanal (horas)</Label>
              <Input
                type="number"
                step="0.5"
                min="0"
                max="20"
                value={policy.max_weekly_overtime}
                onChange={(e) => setPolicy({ ...policy, max_weekly_overtime: Number.parseFloat(e.target.value) })}
              />
            </div>

            <div>
              <Label>Máximo Anual (horas)</Label>
              <Input
                type="number"
                step="1"
                min="0"
                max="200"
                value={policy.max_annual_overtime}
                onChange={(e) => setPolicy({ ...policy, max_annual_overtime: Number.parseFloat(e.target.value) })}
              />
            </div>
          </div>
        </div>

        <div className="space-y-4 p-4 border rounded-lg bg-green-50/50">
          <h3 className="font-medium text-green-900">Tasas de Compensación</h3>
          <p className="text-sm text-muted-foreground">
            Factor multiplicador sobre la hora normal (1.5 = 50% extra, 2.0 = 100% extra)
          </p>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label>Horas Diurnas (multiplicador)</Label>
              <Input
                type="number"
                step="0.25"
                min="1"
                max="3"
                value={policy.daytime_overtime_rate}
                onChange={(e) => setPolicy({ ...policy, daytime_overtime_rate: Number.parseFloat(e.target.value) })}
              />
              <p className="text-xs text-muted-foreground mt-1">Ejemplo: 1.5 = +50%</p>
            </div>

            <div>
              <Label>Horas Nocturnas (multiplicador)</Label>
              <Input
                type="number"
                step="0.25"
                min="1"
                max="3"
                value={policy.nighttime_overtime_rate}
                onChange={(e) => setPolicy({ ...policy, nighttime_overtime_rate: Number.parseFloat(e.target.value) })}
              />
              <p className="text-xs text-muted-foreground mt-1">Ejemplo: 1.75 = +75%</p>
            </div>

            <div>
              <Label>Fines de Semana (multiplicador)</Label>
              <Input
                type="number"
                step="0.25"
                min="1"
                max="3"
                value={policy.weekend_overtime_rate}
                onChange={(e) => setPolicy({ ...policy, weekend_overtime_rate: Number.parseFloat(e.target.value) })}
              />
              <p className="text-xs text-muted-foreground mt-1">Ejemplo: 2.0 = +100%</p>
            </div>

            <div>
              <Label>Festivos (multiplicador)</Label>
              <Input
                type="number"
                step="0.25"
                min="1"
                max="3"
                value={policy.holiday_overtime_rate}
                onChange={(e) => setPolicy({ ...policy, holiday_overtime_rate: Number.parseFloat(e.target.value) })}
              />
              <p className="text-xs text-muted-foreground mt-1">Ejemplo: 2.5 = +150%</p>
            </div>
          </div>
        </div>

        <div className="space-y-4 p-4 border rounded-lg">
          <h3 className="font-medium">Configuración de Aprobaciones</h3>

          <div className="flex items-center justify-between">
            <div>
              <Label>Requiere aprobación del administrador</Label>
              <p className="text-sm text-muted-foreground">Las horas extras deben ser aprobadas manualmente</p>
            </div>
            <Switch
              checked={policy.requires_approval}
              onCheckedChange={(checked) => setPolicy({ ...policy, requires_approval: checked })}
            />
          </div>

          {policy.requires_approval && (
            <div>
              <Label>Auto-aprobar si es menos de (horas)</Label>
              <Input
                type="number"
                step="0.5"
                min="0"
                max="2"
                value={policy.auto_approve_under_hours}
                onChange={(e) => setPolicy({ ...policy, auto_approve_under_hours: Number.parseFloat(e.target.value) })}
              />
              <p className="text-xs text-muted-foreground mt-1">
                Horas extras por debajo de este valor se aprueban automáticamente
              </p>
            </div>
          )}

          <div className="flex items-center justify-between">
            <div>
              <Label>Permitir compensación con descanso</Label>
              <p className="text-sm text-muted-foreground">Los empleados pueden elegir días libres en lugar de pago</p>
            </div>
            <Switch
              checked={policy.allow_time_off_compensation}
              onCheckedChange={(checked) => setPolicy({ ...policy, allow_time_off_compensation: checked })}
            />
          </div>

          <div className="flex items-center justify-between">
            <div>
              <Label>Requerir motivo para horas extras</Label>
              <p className="text-sm text-muted-foreground">Los empleados deben justificar las horas extraordinarias</p>
            </div>
            <Switch
              checked={policy.require_overtime_reason}
              onCheckedChange={(checked) => setPolicy({ ...policy, require_overtime_reason: checked })}
            />
          </div>
        </div>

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
  )
}
