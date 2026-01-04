"use client"

import type React from "react"

import { useState, useEffect } from "react"
import { createClient } from "@/lib/supabase/client"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Input } from "@/components/ui/input"
import { AlertCircle, FileEdit, Loader2, Send } from "lucide-react"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

interface CorrectionRequestFormProps {
  userId: string
  companyId: string
  onSuccess?: () => void
}

export function CorrectionRequestForm({ userId, companyId, onSuccess }: CorrectionRequestFormProps) {
  const supabase = createClient()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)
  const [workCenters, setWorkCenters] = useState<any[]>([])
  const [isSplitShift, setIsSplitShift] = useState(false)

  const [formData, setFormData] = useState({
    correction_type: "missing_entire_record" as
      | "missing_clock_in"
      | "missing_clock_out"
      | "wrong_time"
      | "missing_entire_record",
    requested_date: new Date().toISOString().split("T")[0],
    requested_clock_in_time: "",
    requested_clock_out_time: "",
    requested_afternoon_in_time: "",
    requested_afternoon_out_time: "",
    requested_work_center_id: "",
    requested_work_modality: "presencial" as "presencial" | "remoto" | "hibrido",
    requested_break_minutes: "0",
    reason: "",
    employee_notes: "",
  })

  // Cargar centros de trabajo
  useEffect(() => {
    const loadWorkCenters = async () => {
      const { data } = await supabase
        .from("work_centers")
        .select("id, name, shift_type")
        .eq("company_id", companyId)
        .eq("is_active", true)
        .order("name")

      if (data) setWorkCenters(data)
    }
    loadWorkCenters()
  }, [companyId])

  useEffect(() => {
    if (formData.requested_work_center_id) {
      const selectedCenter = workCenters.find((c) => c.id === formData.requested_work_center_id)
      if (selectedCenter && selectedCenter.shift_type === "split") {
        setIsSplitShift(true)
      } else {
        setIsSplitShift(false)
        // Limpiar campos de tarde si no es turno partido
        setFormData((prev) => ({
          ...prev,
          requested_afternoon_in_time: "",
          requested_afternoon_out_time: "",
        }))
      }
    }
  }, [formData.requested_work_center_id, workCenters])

  useEffect(() => {
    if (
      isSplitShift &&
      formData.requested_clock_out_time &&
      formData.requested_afternoon_in_time &&
      formData.requested_date
    ) {
      const morningOut = new Date(`${formData.requested_date}T${formData.requested_clock_out_time}`)
      const afternoonIn = new Date(`${formData.requested_date}T${formData.requested_afternoon_in_time}`)

      if (!isNaN(morningOut.getTime()) && !isNaN(afternoonIn.getTime())) {
        const breakMins = Math.round((afternoonIn.getTime() - morningOut.getTime()) / (1000 * 60))
        if (breakMins > 0) {
          setFormData((prev) => ({
            ...prev,
            requested_break_minutes: breakMins.toString(),
          }))
        }
      }
    }
  }, [isSplitShift, formData.requested_clock_out_time, formData.requested_afternoon_in_time, formData.requested_date])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError(null)
    setSuccess(false)

    try {
      // Validaciones
      if (!formData.reason.trim()) {
        throw new Error("Debes proporcionar un motivo para la corrección")
      }

      const requested_clock_in_time = formData.requested_clock_in_time
        ? `${formData.requested_date}T${formData.requested_clock_in_time}:00+01:00`
        : null

      const requested_clock_out_time = formData.requested_clock_out_time
        ? `${formData.requested_date}T${formData.requested_clock_out_time}:00+01:00`
        : null

      const requested_afternoon_in_time =
        isSplitShift && formData.requested_afternoon_in_time
          ? `${formData.requested_date}T${formData.requested_afternoon_in_time}:00+01:00`
          : null

      const requested_afternoon_out_time =
        isSplitShift && formData.requested_afternoon_out_time
          ? `${formData.requested_date}T${formData.requested_afternoon_out_time}:00+01:00`
          : null

      const { error: insertError } = await supabase.from("time_record_correction_requests").insert({
        user_id: userId,
        company_id: companyId,
        correction_type: formData.correction_type,
        requested_clock_in_time,
        requested_clock_out_time,
        requested_afternoon_in_time,
        requested_afternoon_out_time,
        requested_work_center_id: formData.requested_work_center_id || null,
        requested_work_modality: formData.requested_work_modality,
        requested_break_minutes: Number.parseInt(formData.requested_break_minutes) || 0,
        reason: formData.reason.trim(),
        employee_notes: formData.employee_notes.trim() || null,
        status: "pending",
      })

      if (insertError) throw insertError

      setSuccess(true)

      // Resetear formulario
      setFormData({
        correction_type: "missing_entire_record",
        requested_date: new Date().toISOString().split("T")[0],
        requested_clock_in_time: "",
        requested_clock_out_time: "",
        requested_afternoon_in_time: "",
        requested_afternoon_out_time: "",
        requested_work_center_id: "",
        requested_work_modality: "presencial",
        requested_break_minutes: "0",
        reason: "",
        employee_notes: "",
      })

      if (onSuccess) onSuccess()
    } catch (err: any) {
      console.error("[v0] Error creando solicitud de corrección:", err)
      setError(err.message || "Error al enviar la solicitud")
    } finally {
      setLoading(false)
    }
  }

  return (
    <Card className="p-6">
      <div className="mb-4 flex items-center gap-2">
        <FileEdit className="h-5 w-5 text-orange-600" />
        <h3 className="text-lg font-semibold">Solicitar Corrección de Fichaje</h3>
      </div>

      {error && (
        <Alert variant="destructive" className="mb-4">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {success && (
        <Alert className="mb-4 border-green-200 bg-green-50">
          <AlertDescription className="text-green-800">
            Solicitud enviada correctamente. Será revisada por un administrador.
          </AlertDescription>
        </Alert>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <Label>Tipo de Corrección</Label>
          <Select
            value={formData.correction_type}
            onValueChange={(value: any) => setFormData({ ...formData, correction_type: value })}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="missing_clock_in">Olvidé fichar entrada</SelectItem>
              <SelectItem value="missing_clock_out">Olvidé fichar salida</SelectItem>
              <SelectItem value="wrong_time">Hora incorrecta</SelectItem>
              <SelectItem value="missing_entire_record">Falta registro completo</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div>
          <Label>Fecha</Label>
          <Input
            type="date"
            value={formData.requested_date}
            onChange={(e) => setFormData({ ...formData, requested_date: e.target.value })}
            max={new Date().toISOString().split("T")[0]}
            required
          />
        </div>

        <div>
          <Label>Centro de Trabajo</Label>
          <Select
            value={formData.requested_work_center_id}
            onValueChange={(value) => setFormData({ ...formData, requested_work_center_id: value })}
          >
            <SelectTrigger>
              <SelectValue placeholder="Seleccionar centro" />
            </SelectTrigger>
            <SelectContent>
              {workCenters.map((center) => (
                <SelectItem key={center.id} value={center.id}>
                  {center.name} {center.shift_type === "split" && "(Turno partido)"}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-3 rounded-lg border p-4 bg-blue-50/50">
          <h4 className="font-medium text-sm text-blue-900">
            {isSplitShift ? "Turno de Mañana" : "Horario de Trabajo"}
          </h4>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label>Hora de Entrada</Label>
              <Input
                type="time"
                value={formData.requested_clock_in_time}
                onChange={(e) => setFormData({ ...formData, requested_clock_in_time: e.target.value })}
                required={formData.correction_type !== "missing_clock_out"}
              />
            </div>
            <div>
              <Label>Hora de Salida</Label>
              <Input
                type="time"
                value={formData.requested_clock_out_time}
                onChange={(e) => setFormData({ ...formData, requested_clock_out_time: e.target.value })}
                required={formData.correction_type === "missing_entire_record" || isSplitShift}
              />
            </div>
          </div>
        </div>

        {isSplitShift && (
          <div className="space-y-3 rounded-lg border p-4 bg-orange-50/50">
            <h4 className="font-medium text-sm text-orange-900">Turno de Tarde</h4>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>Hora de Entrada (Tarde)</Label>
                <Input
                  type="time"
                  value={formData.requested_afternoon_in_time}
                  onChange={(e) => setFormData({ ...formData, requested_afternoon_in_time: e.target.value })}
                  required={isSplitShift}
                />
              </div>
              <div>
                <Label>Hora de Salida (Tarde)</Label>
                <Input
                  type="time"
                  value={formData.requested_afternoon_out_time}
                  onChange={(e) => setFormData({ ...formData, requested_afternoon_out_time: e.target.value })}
                  required={isSplitShift}
                />
              </div>
            </div>
          </div>
        )}

        <div>
          <Label>Modalidad de Trabajo</Label>
          <Select
            value={formData.requested_work_modality}
            onValueChange={(value: any) => setFormData({ ...formData, requested_work_modality: value })}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="presencial">Presencial</SelectItem>
              <SelectItem value="remoto">Remoto</SelectItem>
              <SelectItem value="hibrido">Híbrido</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div>
          <Label>Minutos de Pausa {isSplitShift && "(calculado automáticamente entre turnos)"}</Label>
          <Input
            type="number"
            min="0"
            max="480"
            value={formData.requested_break_minutes}
            onChange={(e) => setFormData({ ...formData, requested_break_minutes: e.target.value })}
            disabled={isSplitShift}
          />
          {isSplitShift && (
            <p className="text-xs text-muted-foreground mt-1">
              Se calcula automáticamente entre la salida de mañana y la entrada de tarde
            </p>
          )}
        </div>

        <div>
          <Label>Motivo de la Corrección *</Label>
          <Textarea
            value={formData.reason}
            onChange={(e) => setFormData({ ...formData, reason: e.target.value })}
            placeholder="Explica por qué necesitas esta corrección..."
            required
            rows={3}
          />
        </div>

        <div>
          <Label>Notas Adicionales (opcional)</Label>
          <Textarea
            value={formData.employee_notes}
            onChange={(e) => setFormData({ ...formData, employee_notes: e.target.value })}
            placeholder="Información adicional relevante..."
            rows={2}
          />
        </div>

        <Button type="submit" disabled={loading} className="w-full">
          {loading ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Enviando...
            </>
          ) : (
            <>
              <Send className="mr-2 h-4 w-4" />
              Enviar Solicitud
            </>
          )}
        </Button>
      </form>
    </Card>
  )
}
