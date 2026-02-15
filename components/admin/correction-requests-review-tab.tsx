"use client"

import { useEffect, useState } from "react"
import { createClient } from "@/lib/supabase/client"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { AlertCircle, Check, CheckCircle, Clock, FileEdit, Loader2, MapPin, User, X, XCircle } from "lucide-react"
import { formatInTimeZone } from "date-fns-tz"
import { es } from "date-fns/locale"
import { Alert, AlertDescription } from "@/components/ui/alert"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

interface CorrectionRequestsReviewTabProps {
  companyId: string
  adminId: string
}

export function CorrectionRequestsReviewTab({ companyId, adminId }: CorrectionRequestsReviewTabProps) {
  const supabase = createClient()
  const [loading, setLoading] = useState(true)
  const [requests, setRequests] = useState<any[]>([])
  const [selectedRequest, setSelectedRequest] = useState<any>(null)
  const [showDialog, setShowDialog] = useState(false)
  const [dialogAction, setDialogAction] = useState<"approve" | "reject">("approve")
  const [adminNotes, setAdminNotes] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [filter, setFilter] = useState<"pending" | "all">("pending")

  const loadRequests = async () => {
    try {
      setLoading(true)

      let query = supabase
        .from("time_record_correction_requests")
        .select("*")
        .eq("company_id", companyId)
        .order("created_at", { ascending: false })

      if (filter === "pending") {
        query = query.eq("status", "pending")
      }

      const { data: requestsData, error } = await query

      if (error) throw error

      // Fetch employee and reviewer profiles separately
      const userIds = new Set<string>()
      requestsData?.forEach((req) => {
        if (req.user_id) userIds.add(req.user_id)
        if (req.reviewed_by) userIds.add(req.reviewed_by)
      })

      const { data: profilesData } = await supabase
        .from("profiles")
        .select("id, full_name, email")
        .in("id", Array.from(userIds))

      const profilesMap = new Map(profilesData?.map((p) => [p.id, p]) || [])

      // Fetch work centers
      const workCenterIds = requestsData?.map((r) => r.requested_work_center_id).filter(Boolean)
      const { data: workCentersData } = await supabase
        .from("work_centers")
        .select("id, name")
        .in("id", workCenterIds || [])

      const workCentersMap = new Map(workCentersData?.map((wc) => [wc.id, wc]) || [])

      // Fetch original time records
      const timeRecordIds = requestsData?.map((r) => r.original_time_record_id).filter(Boolean)
      const { data: timeRecordsData } = await supabase
        .from("time_records")
        .select("id, clock_in_time, created_at")
        .in("id", timeRecordIds || [])

      const timeRecordsMap = new Map(timeRecordsData?.map((tr) => [tr.id, tr]) || [])

      // Merge data
      const enrichedRequests = requestsData?.map((request) => ({
        ...request,
        employee: profilesMap.get(request.user_id),
        reviewer: request.reviewed_by ? profilesMap.get(request.reviewed_by) : null,
        work_center: request.requested_work_center_id ? workCentersMap.get(request.requested_work_center_id) : null,
        time_records: request.original_time_record_id ? timeRecordsMap.get(request.original_time_record_id) : null,
      }))

      setRequests(enrichedRequests || [])
    } catch (err) {
      console.error("[v0] Error cargando solicitudes:", err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadRequests()
  }, [companyId, filter])

  const handleOpenDialog = (request: any, action: "approve" | "reject") => {
    setSelectedRequest(request)
    setDialogAction(action)
    setAdminNotes("")
    setError(null)
    setShowDialog(true)
  }

  const handleSubmitDecision = async () => {
    if (!selectedRequest) return

    setSubmitting(true)
    setError(null)

    try {
      if (dialogAction === "approve") {
        let originalRecord = null
        if (selectedRequest.time_record_id) {
          const { data } = await supabase
            .from("time_records")
            .select("*")
            .eq("id", selectedRequest.time_record_id)
            .single()
          originalRecord = data
        }

        const finalClockIn = selectedRequest.requested_clock_in_time || originalRecord?.clock_in_time || null
        const finalClockOut = selectedRequest.requested_clock_out_time || originalRecord?.clock_out_time || null
        const finalAfternoonIn =
          selectedRequest.requested_afternoon_in_time || originalRecord?.afternoon_clock_in_time || null
        const finalAfternoonOut =
          selectedRequest.requested_afternoon_out_time || originalRecord?.afternoon_clock_out_time || null

        if (!originalRecord && !finalClockIn) {
          throw new Error("La hora de entrada es obligatoria para crear un nuevo registro")
        }

        let calculatedHours = 0
        let totalHours = 0
        let breakMinutes = selectedRequest.requested_break_minutes || originalRecord?.break_minutes || 0

        // Calcular horas de mañana
        if (finalClockIn && finalClockOut) {
          const clockIn = new Date(finalClockIn)
          const clockOut = new Date(finalClockOut)
          const diffMs = clockOut.getTime() - clockIn.getTime()
          const morningMinutes = Math.floor(diffMs / 60000)
          calculatedHours = morningMinutes / 60
        }

        // Calcular horas de tarde si es turno partido
        if (finalAfternoonIn && finalAfternoonOut) {
          const afternoonIn = new Date(finalAfternoonIn)
          const afternoonOut = new Date(finalAfternoonOut)
          const diffMs = afternoonOut.getTime() - afternoonIn.getTime()
          const afternoonMinutes = Math.floor(diffMs / 60000)
          calculatedHours += afternoonMinutes / 60

          // Calcular break automáticamente si no está especificado
          if (!breakMinutes && finalClockOut && finalAfternoonIn) {
            const morningOut = new Date(finalClockOut)
            const afternoonInDate = new Date(finalAfternoonIn)
            breakMinutes = Math.floor((afternoonInDate.getTime() - morningOut.getTime()) / 60000)
          }
        }

        // Restar pausa del total
        totalHours = Math.max(0, calculatedHours - breakMinutes / 60)

        if (originalRecord) {
          const { error: updateError } = await supabase
            .from("time_records")
            .update({
              clock_in_time: finalClockIn,
              clock_out_time: finalClockOut,
              afternoon_clock_in_time: finalAfternoonIn,
              afternoon_clock_out_time: finalAfternoonOut,
              work_center_id: selectedRequest.requested_work_center_id || originalRecord.work_center_id,
              work_modality: selectedRequest.requested_work_modality || originalRecord.work_modality,
              break_minutes: breakMinutes,
              calculated_hours: totalHours,
              total_hours: totalHours,
              notes: originalRecord.notes
                ? `${originalRecord.notes}\n\nCorrección: ${selectedRequest.reason}`
                : `Corrección aprobada: ${selectedRequest.reason}`,
            })
            .eq("id", originalRecord.id)

          if (updateError) throw updateError
        } else {
          const { error: insertError } = await supabase.from("time_records").insert({
            user_id: selectedRequest.user_id,
            company_id: selectedRequest.company_id,
            work_center_id: selectedRequest.requested_work_center_id,
            clock_in_time: finalClockIn, // Ya validado que no es null
            clock_out_time: finalClockOut,
            afternoon_clock_in_time: finalAfternoonIn,
            afternoon_clock_out_time: finalAfternoonOut,
            afternoon_clock_in_latitude: finalAfternoonIn ? 0 : null,
            afternoon_clock_in_longitude: finalAfternoonIn ? 0 : null,
            afternoon_clock_out_latitude: finalAfternoonOut ? 0 : null,
            afternoon_clock_out_longitude: finalAfternoonOut ? 0 : null,
            work_modality: selectedRequest.requested_work_modality,
            break_minutes: breakMinutes,
            hours_type: "ordinarias",
            notes: `Corrección aprobada: ${selectedRequest.reason}`,
            calculated_hours: totalHours,
            total_hours: totalHours,
            clock_in_latitude: 0,
            clock_in_longitude: 0,
            clock_out_latitude: finalClockOut ? 0 : null,
            clock_out_longitude: finalClockOut ? 0 : null,
            geolocation_consent_given: false,
            geolocation_consent_version: "MANUAL_CORRECTION",
          })

          if (insertError) throw insertError
        }
      }

      // Actualizar estado de la solicitud
      const { error: updateError } = await supabase
        .from("time_record_correction_requests")
        .update({
          status: dialogAction === "approve" ? "approved" : "rejected",
          reviewed_by: adminId,
          reviewed_at: new Date().toISOString(),
          admin_notes: adminNotes.trim() || null,
        })
        .eq("id", selectedRequest.id)

      if (updateError) throw updateError

      // Recargar solicitudes
      await loadRequests()
      setShowDialog(false)
      setSelectedRequest(null)
      setAdminNotes("")
    } catch (err: any) {
      console.error("[v0] Error procesando solicitud:", err)
      setError(err.message || "Error al procesar la solicitud")
    } finally {
      setSubmitting(false)
    }
  }

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "pending":
        return (
          <Badge variant="outline" className="bg-yellow-50 text-yellow-700 border-yellow-200">
            <Clock className="h-3 w-3 mr-1" />
            Pendiente
          </Badge>
        )
      case "approved":
        return (
          <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200">
            <CheckCircle className="h-3 w-3 mr-1" />
            Aprobada
          </Badge>
        )
      case "rejected":
        return (
          <Badge variant="outline" className="bg-red-50 text-red-700 border-red-200">
            <XCircle className="h-3 w-3 mr-1" />
            Rechazada
          </Badge>
        )
      case "cancelled":
        return (
          <Badge variant="outline" className="bg-gray-50 text-gray-700 border-gray-200">
            Cancelada
          </Badge>
        )
      default:
        return null
    }
  }

  const getCorrectionTypeLabel = (type: string) => {
    switch (type) {
      case "missing_clock_in":
        return "Falta entrada"
      case "missing_clock_out":
        return "Falta salida"
      case "wrong_time":
        return "Hora incorrecta"
      case "missing_entire_record":
        return "Falta registro completo"
      default:
        return type
    }
  }

  if (loading) {
    return (
      <Card className="p-6">
        <div className="flex items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      </Card>
    )
  }

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileEdit className="h-5 w-5 text-orange-600" />
            <h3 className="text-lg font-semibold">Solicitudes de Corrección</h3>
          </div>
          <div className="flex gap-2">
            <Button
              variant={filter === "pending" ? "default" : "outline"}
              size="sm"
              onClick={() => setFilter("pending")}
            >
              Pendientes
            </Button>
            <Button variant={filter === "all" ? "default" : "outline"} size="sm" onClick={() => setFilter("all")}>
              Todas
            </Button>
          </div>
        </div>
      </Card>

      {requests.length === 0 ? (
        <Card className="p-8">
          <div className="text-center text-muted-foreground">
            <FileEdit className="mx-auto h-12 w-12 mb-3 opacity-50" />
            <p>
              {filter === "pending" ? "No hay solicitudes pendientes de revisión" : "No hay solicitudes de corrección"}
            </p>
          </div>
        </Card>
      ) : (
        <div className="space-y-3">
          {requests.map((request) => (
            <Card key={request.id} className="p-4">
              <div className="flex items-start justify-between mb-4">
                <div className="flex items-start gap-3">
                  <div className="flex items-center justify-center h-10 w-10 rounded-full bg-orange-100">
                    <User className="h-5 w-5 text-orange-600" />
                  </div>
                  <div>
                    <p className="font-semibold">{request.employee?.full_name}</p>
                    <p className="text-sm text-muted-foreground">{request.employee?.email}</p>
                    <div className="flex items-center gap-2 mt-1">
                      <Badge variant="secondary" className="text-xs">
                        {getCorrectionTypeLabel(request.correction_type)}
                      </Badge>
                      {getStatusBadge(request.status)}
                    </div>
                  </div>
                </div>
                <div className="text-right text-sm text-muted-foreground">
                  <p>{formatInTimeZone(new Date(request.created_at), "Europe/Madrid", "d MMM yyyy", { locale: es })}</p>
                  <p>{formatInTimeZone(new Date(request.created_at), "Europe/Madrid", "HH:mm")}</p>
                </div>
              </div>

              <div className="space-y-3 text-sm">
                <div className="bg-gray-50 p-3 rounded-lg">
                  <p className="text-xs font-medium text-muted-foreground mb-1">Fecha del turno a corregir:</p>
                  <p className="font-medium">
                    {request.time_record_id && request.time_records
                      ? // Si existe un registro original, mostrar su fecha
                        formatInTimeZone(
                          new Date(request.time_records.clock_in_time || request.time_records.created_at),
                          "Europe/Madrid",
                          "d 'de' MMMM, yyyy",
                          { locale: es },
                        )
                      : request.requested_clock_in_time
                        ? // Si no existe registro original pero sí fecha solicitada, usar esa
                          formatInTimeZone(
                            new Date(request.requested_clock_in_time),
                            "Europe/Madrid",
                            "d 'de' MMMM, yyyy",
                            { locale: es },
                          )
                        : // Si no hay ninguna fecha disponible, mostrar la fecha de solicitud
                          formatInTimeZone(new Date(request.created_at), "Europe/Madrid", "d 'de' MMMM, yyyy", {
                            locale: es,
                          })}
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Solicitud creada el{" "}
                    {formatInTimeZone(new Date(request.created_at), "Europe/Madrid", "d 'de' MMMM 'a las' HH:mm", {
                      locale: es,
                    })}
                  </p>
                </div>

                {request.requested_clock_in_time && (
                  <div className="flex items-center gap-2">
                    <Clock className="h-4 w-4 text-muted-foreground" />
                    <span className="text-muted-foreground">Entrada (1ª parte):</span>
                    <span className="font-medium">
                      {formatInTimeZone(new Date(request.requested_clock_in_time), "Europe/Madrid", "HH:mm")}
                    </span>
                  </div>
                )}

                {request.requested_clock_out_time && (
                  <div className="flex items-center gap-2">
                    <Clock className="h-4 w-4 text-muted-foreground" />
                    <span className="text-muted-foreground">Salida (1ª parte):</span>
                    <span className="font-medium">
                      {formatInTimeZone(new Date(request.requested_clock_out_time), "Europe/Madrid", "HH:mm")}
                    </span>
                  </div>
                )}

                {request.requested_afternoon_in_time && (
                  <div className="flex items-center gap-2">
                    <Clock className="h-4 w-4 text-muted-foreground" />
                    <span className="text-muted-foreground">Entrada (2ª parte):</span>
                    <span className="font-medium">
                      {formatInTimeZone(new Date(request.requested_afternoon_in_time), "Europe/Madrid", "HH:mm")}
                    </span>
                  </div>
                )}

                {request.requested_afternoon_out_time && (
                  <div className="flex items-center gap-2">
                    <Clock className="h-4 w-4 text-muted-foreground" />
                    <span className="text-muted-foreground">Salida (2ª parte):</span>
                    <span className="font-medium">
                      {formatInTimeZone(new Date(request.requested_afternoon_out_time), "Europe/Madrid", "HH:mm")}
                    </span>
                  </div>
                )}

                {request.work_center?.name && (
                  <div className="flex items-center gap-2">
                    <MapPin className="h-4 w-4 text-muted-foreground" />
                    <span className="text-muted-foreground">Centro:</span>
                    <span className="font-medium">{request.work_center.name}</span>
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <Badge variant="outline">{request.requested_work_modality}</Badge>
                  {request.requested_break_minutes > 0 && (
                    <Badge variant="outline">{request.requested_break_minutes} min pausa</Badge>
                  )}
                </div>

                <div className="pt-3 border-t">
                  <p className="text-xs font-medium text-muted-foreground mb-1">Motivo:</p>
                  <p className="text-sm">{request.reason}</p>
                  {request.employee_notes && (
                    <p className="text-sm text-muted-foreground mt-2 italic">{request.employee_notes}</p>
                  )}
                </div>

                {request.status === "pending" && (
                  <div className="flex gap-2 pt-3 border-t">
                    <Button
                      className="flex-1 bg-green-600 hover:bg-green-700"
                      onClick={() => handleOpenDialog(request, "approve")}
                    >
                      <Check className="h-4 w-4 mr-2" />
                      Aprobar
                    </Button>
                    <Button
                      variant="outline"
                      className="flex-1 bg-transparent"
                      onClick={() => handleOpenDialog(request, "reject")}
                    >
                      <X className="h-4 w-4 mr-2" />
                      Rechazar
                    </Button>
                  </div>
                )}

                {request.admin_notes && (
                  <div className="pt-3 border-t bg-blue-50 -mx-4 -mb-4 p-4 rounded-b-lg">
                    <p className="text-xs font-medium text-blue-600 mb-1">Respuesta del administrador:</p>
                    <p className="text-sm text-blue-900">{request.admin_notes}</p>
                    {request.reviewer?.full_name && (
                      <p className="text-xs text-blue-600 mt-2">Por: {request.reviewer.full_name}</p>
                    )}
                    <p className="text-xs text-blue-600">
                      {formatInTimeZone(new Date(request.reviewed_at), "Europe/Madrid", "d MMM yyyy 'a las' HH:mm", {
                        locale: es,
                      })}
                    </p>
                  </div>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Dialog de confirmación */}
      <Dialog open={showDialog} onOpenChange={setShowDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{dialogAction === "approve" ? "Aprobar Corrección" : "Rechazar Corrección"}</DialogTitle>
            <DialogDescription>
              {dialogAction === "approve"
                ? "Se creará un nuevo registro de tiempo con los datos solicitados."
                : "La solicitud será rechazada y no se realizarán cambios."}
            </DialogDescription>
          </DialogHeader>

          {error && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          {selectedRequest && (
            <div className="space-y-3 py-4">
              <div className="text-sm">
                <p className="font-medium mb-2">Resumen de la solicitud:</p>
                <ul className="space-y-1 text-muted-foreground">
                  <li>Empleado: {selectedRequest.employee?.full_name}</li>
                  <li>Tipo: {getCorrectionTypeLabel(selectedRequest.correction_type)}</li>
                  {selectedRequest.requested_clock_in_time && (
                    <li>
                      Entrada mañana:{" "}
                      {formatInTimeZone(new Date(selectedRequest.requested_clock_in_time), "Europe/Madrid", "HH:mm")}
                    </li>
                  )}
                  {selectedRequest.requested_clock_out_time && (
                    <li>
                      Salida mañana:{" "}
                      {formatInTimeZone(new Date(selectedRequest.requested_clock_out_time), "Europe/Madrid", "HH:mm")}
                    </li>
                  )}
                  {selectedRequest.requested_afternoon_in_time && (
                    <li>
                      Entrada tarde:{" "}
                      {formatInTimeZone(
                        new Date(selectedRequest.requested_afternoon_in_time),
                        "Europe/Madrid",
                        "HH:mm",
                      )}
                    </li>
                  )}
                  {selectedRequest.requested_afternoon_out_time && (
                    <li>
                      Salida tarde:{" "}
                      {formatInTimeZone(
                        new Date(selectedRequest.requested_afternoon_out_time),
                        "Europe/Madrid",
                        "HH:mm",
                      )}
                    </li>
                  )}
                </ul>
              </div>

              <div>
                <Label>Notas del administrador (opcional)</Label>
                <Textarea
                  value={adminNotes}
                  onChange={(e) => setAdminNotes(e.target.value)}
                  placeholder="Agrega comentarios sobre tu decisión..."
                  rows={3}
                />
              </div>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setShowDialog(false)} disabled={submitting}>
              Cancelar
            </Button>
            <Button
              onClick={handleSubmitDecision}
              disabled={submitting}
              className={dialogAction === "approve" ? "bg-green-600 hover:bg-green-700" : ""}
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Procesando...
                </>
              ) : dialogAction === "approve" ? (
                <>
                  <Check className="h-4 w-4 mr-2" />
                  Aprobar
                </>
              ) : (
                <>
                  <X className="h-4 w-4 mr-2" />
                  Rechazar
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
