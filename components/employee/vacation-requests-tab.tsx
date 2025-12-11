"use client"

import type React from "react"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { Calendar, Clock, CheckCircle, XCircle, AlertCircle } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { useToast } from "@/hooks/use-toast"
import { VacationCalendar } from "../vacation-calendar"

interface VacationRequest {
  id: string
  start_date: string
  end_date: string
  days_count: number
  reason: string
  status: "pending" | "approved" | "rejected"
  created_at: string
  reviewed_at: string | null
  admin_notes: string | null
}

interface VacationRequestsTabProps {
  userId: string
  profile: any
}

export function VacationRequestsTab({ userId, profile }: VacationRequestsTabProps) {
  const supabase = createClient()
  const { toast } = useToast()
  const [requests, setRequests] = useState<VacationRequest[]>([])
  const [loading, setLoading] = useState(true)
  const [tableNotFound, setTableNotFound] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [showForm, setShowForm] = useState(false)
  const [selectedDates, setSelectedDates] = useState<string[]>([])
  const [reason, setReason] = useState("")
  const [holidays, setHolidays] = useState<string[]>([])

  const vacationDaysPerYear = profile?.vacation_days_per_year || 24
  const vacationDaysUsed = profile?.vacation_days_used || 0
  const vacationDaysAvailable = vacationDaysPerYear - vacationDaysUsed
  const companyId = profile?.company_id

  useEffect(() => {
    loadRequests()
    if (companyId) {
      loadHolidays()
    }
  }, [userId, companyId])

  const loadHolidays = async () => {
    if (!companyId) return
    try {
      const { data, error } = await supabase
        .from("holidays")
        .select("date")
        .eq("company_id", companyId)

      if (error) {
        console.error("[v0] Error cargando festivos:", error)
        return
      }

      const holidayDates = (data || []).map((h) => h.date)
      setHolidays(holidayDates)
    } catch (error) {
      console.error("[v0] Error cargando festivos:", error)
    }
  }

  const loadRequests = async () => {
    try {
      const { data, error } = await supabase
        .from("vacation_requests")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })

      if (error) {
        if (error.message.includes("Could not find the table")) {
          setTableNotFound(true)
          setLoading(false)
          return
        }
        throw error
      }
      setRequests(data || [])
    } catch (error) {
      console.error("Error loading vacation requests:", error)
      toast({
        title: "Error",
        description: "No se pudieron cargar las solicitudes de vacaciones",
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)

    try {
      if (selectedDates.length === 0) {
        toast({
          title: "Error",
          description: "Por favor selecciona los días de vacaciones en el calendario",
          variant: "destructive",
        })
        return
      }

      const startDate = selectedDates[0]
      const endDate = selectedDates[selectedDates.length - 1]
      const daysCount = selectedDates.length

      if (daysCount > vacationDaysAvailable) {
        toast({
          title: "Error",
          description: `No tienes suficientes días de vacaciones disponibles. Disponibles: ${vacationDaysAvailable}, Solicitados: ${daysCount}`,
          variant: "destructive",
        })
        return
      }

      const { error } = await supabase.from("vacation_requests").insert({
        user_id: userId,
        start_date: startDate,
        end_date: endDate,
        days_count: daysCount,
        reason,
        status: "pending",
      })

      if (error) throw error

      toast({
        title: "Solicitud enviada",
        description: `Tu solicitud de ${daysCount} días de vacaciones ha sido enviada`,
      })

      setSelectedDates([])
      setReason("")
      setShowForm(false)
      loadRequests()
    } catch (error) {
      console.error("Error submitting vacation request:", error)
      toast({
        title: "Error",
        description: "No se pudo enviar la solicitud de vacaciones",
        variant: "destructive",
      })
    } finally {
      setSubmitting(false)
    }
  }

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "approved":
        return (
          <Badge className="bg-green-100 text-green-800">
            <CheckCircle className="mr-1 h-3 w-3" />
            Aprobada
          </Badge>
        )
      case "rejected":
        return (
          <Badge className="bg-red-100 text-red-800">
            <XCircle className="mr-1 h-3 w-3" />
            Rechazada
          </Badge>
        )
      default:
        return (
          <Badge className="bg-yellow-100 text-yellow-800">
            <Clock className="mr-1 h-3 w-3" />
            Pendiente
          </Badge>
        )
    }
  }

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString("es-ES", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    })
  }

  if (loading) {
    return <div className="text-center py-8">Cargando...</div>
  }

  if (tableNotFound) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-orange-600">
            <AlertCircle className="h-5 w-5" />
            Configuración Pendiente
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p>El sistema de vacaciones aún no está configurado en la base de datos.</p>
          <div className="bg-muted p-4 rounded-lg space-y-2">
            <p className="font-medium">Para activar esta función, el administrador debe:</p>
            <ol className="list-decimal list-inside space-y-1 text-sm">
              <li>Ir al SQL Editor de Supabase</li>
              <li>
                Ejecutar el script <code className="bg-background px-1 rounded">023_vacation_system.sql</code>
              </li>
              <li>Refrescar la aplicación</li>
            </ol>
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-6">
      {/* Resumen de vacaciones */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Calendar className="h-5 w-5 text-green-600" />
            Balance de Vacaciones
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-3 gap-4">
            <div className="text-center">
              <p className="text-2xl font-bold text-green-600">{vacationDaysPerYear}</p>
              <p className="text-sm text-muted-foreground">Días al año</p>
            </div>
            <div className="text-center">
              <p className="text-2xl font-bold text-orange-600">{vacationDaysUsed}</p>
              <p className="text-sm text-muted-foreground">Días usados</p>
            </div>
            <div className="text-center">
              <p className="text-2xl font-bold text-blue-600">{vacationDaysAvailable}</p>
              <p className="text-sm text-muted-foreground">Días disponibles</p>
            </div>
          </div>
        </CardContent>
      </Card>

      <VacationCalendar
        vacationRequests={requests}
        selectedDates={selectedDates}
        onDateSelect={setSelectedDates}
        readOnly={false}
        holidays={holidays}
        companyId={companyId}
      />

      {/* Formulario de nueva solicitud */}
      {selectedDates.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Solicitar Vacaciones</CardTitle>
            <CardDescription>Has seleccionado {selectedDates.length} días laborables</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="reason">Motivo (opcional)</Label>
                <Textarea
                  id="reason"
                  placeholder="Describe el motivo de tu solicitud..."
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  rows={3}
                />
              </div>

              <div className="flex gap-2">
                <Button type="submit" disabled={submitting} className="flex-1">
                  {submitting ? "Enviando..." : "Enviar Solicitud"}
                </Button>
                <Button type="button" variant="outline" onClick={() => setSelectedDates([])}>
                  Cancelar
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Lista de solicitudes */}
      <Card>
        <CardHeader>
          <CardTitle>Mis Solicitudes</CardTitle>
          <CardDescription>Historial de solicitudes de vacaciones</CardDescription>
        </CardHeader>
        <CardContent>
          {requests.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              <AlertCircle className="mx-auto h-12 w-12 mb-2 opacity-50" />
              <p>No tienes solicitudes de vacaciones</p>
            </div>
          ) : (
            <div className="space-y-4">
              {requests.map((request) => (
                <div key={request.id} className="border rounded-lg p-4 space-y-2">
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="font-medium">
                        {formatDate(request.start_date)} - {formatDate(request.end_date)}
                      </p>
                      <p className="text-sm text-muted-foreground">{request.days_count} días laborables</p>
                    </div>
                    {getStatusBadge(request.status)}
                  </div>

                  {request.reason && (
                    <div className="text-sm">
                      <p className="font-medium">Motivo:</p>
                      <p className="text-muted-foreground">{request.reason}</p>
                    </div>
                  )}

                  {request.admin_notes && (
                    <div className="text-sm bg-muted p-2 rounded">
                      <p className="font-medium">Notas del administrador:</p>
                      <p className="text-muted-foreground">{request.admin_notes}</p>
                    </div>
                  )}

                  <p className="text-xs text-muted-foreground">Solicitado el {formatDate(request.created_at)}</p>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
