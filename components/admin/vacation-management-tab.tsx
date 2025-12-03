"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import { Calendar, CheckCircle, XCircle, Clock, User, Edit } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { useToast } from "@/hooks/use-toast"
import { VacationCalendar } from "../vacation-calendar"

interface VacationRequest {
  id: string
  user_id: string
  start_date: string
  end_date: string
  days_count: number
  reason: string
  status: "pending" | "approved" | "rejected"
  created_at: string
  reviewed_at: string | null
  admin_notes: string | null
  profiles?: {
    full_name: string
    email: string
    vacation_days_per_year: number
    vacation_days_used: number
  }
}

interface VacationManagementTabProps {
  adminId: string
  employees: any[]
  companyId?: string
}

export function VacationManagementTab({ adminId, employees, companyId }: VacationManagementTabProps) {
  const supabase = createClient()
  const { toast } = useToast()
  const [requests, setRequests] = useState<VacationRequest[]>([])
  const [loading, setLoading] = useState(true)
  const [tableNotFound, setTableNotFound] = useState(false)
  const [selectedRequest, setSelectedRequest] = useState<VacationRequest | null>(null)
  const [reviewDialog, setReviewDialog] = useState(false)
  const [adminNotes, setAdminNotes] = useState("")
  const [editingEmployee, setEditingEmployee] = useState<any>(null)
  const [editDialog, setEditDialog] = useState(false)
  const [vacationDays, setVacationDays] = useState(24)

  useEffect(() => {
    loadRequests()
  }, [])

  const loadRequests = async () => {
    try {
      const { data, error } = await supabase
        .from("vacation_requests")
        .select(
          `
          *,
          profiles!vacation_requests_user_id_fkey (
            full_name,
            email,
            vacation_days_per_year,
            vacation_days_used
          )
        `,
        )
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

  const handleReview = async (requestId: string, status: "approved" | "rejected") => {
    try {
      console.log("[v0] Revisando solicitud:", requestId, "Estado:", status)

      const updateData: any = {
        status,
        reviewed_at: new Date().toISOString(),
        reviewed_by: adminId,
        admin_notes: adminNotes || null,
      }

      const { error: updateError } = await supabase.from("vacation_requests").update(updateData).eq("id", requestId)

      if (updateError) throw updateError

      if (status === "approved" && selectedRequest) {
        console.log("[v0] Aprobando vacaciones - Restando días del balance")
        const currentUsed = selectedRequest.profiles?.vacation_days_used || 0
        const newUsed = currentUsed + selectedRequest.days_count

        console.log(
          "[v0] Días usados actuales:",
          currentUsed,
          "Días solicitados:",
          selectedRequest.days_count,
          "Nuevo total:",
          newUsed,
        )

        const { error: profileError } = await supabase
          .from("profiles")
          .update({
            vacation_days_used: newUsed,
          })
          .eq("id", selectedRequest.user_id)

        if (profileError) throw profileError
      } else if (status === "rejected") {
        console.log("[v0] Rechazando vacaciones - NO se restan días del balance")
      }

      toast({
        title: status === "approved" ? "Solicitud aprobada" : "Solicitud rechazada",
        description: `La solicitud ha sido ${status === "approved" ? "aprobada" : "rechazada"} correctamente`,
      })

      setReviewDialog(false)
      setSelectedRequest(null)
      setAdminNotes("")
      loadRequests()
    } catch (error) {
      console.error("Error reviewing vacation request:", error)
      toast({
        title: "Error",
        description: "No se pudo procesar la solicitud",
        variant: "destructive",
      })
    }
  }

  const handleUpdateVacationDays = async () => {
    if (!editingEmployee) return

    try {
      const { error } = await supabase
        .from("profiles")
        .update({ vacation_days_per_year: vacationDays })
        .eq("id", editingEmployee.id)

      if (error) throw error

      toast({
        title: "Días de vacaciones actualizados",
        description: `${editingEmployee.full_name} ahora tiene ${vacationDays} días de vacaciones al año`,
      })

      setEditDialog(false)
      setEditingEmployee(null)
      loadRequests()
    } catch (error) {
      console.error("Error updating vacation days:", error)
      toast({
        title: "Error",
        description: "No se pudieron actualizar los días de vacaciones",
        variant: "destructive",
      })
    }
  }

  const openReviewDialog = (request: VacationRequest) => {
    setSelectedRequest(request)
    setAdminNotes("")
    setReviewDialog(true)
  }

  const openEditDialog = (employee: any) => {
    setEditingEmployee(employee)
    setVacationDays(employee.vacation_days_per_year || 24)
    setEditDialog(true)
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

  const pendingRequests = requests.filter((r) => r.status === "pending")
  const reviewedRequests = requests.filter((r) => r.status !== "pending")

  if (loading) {
    return <div className="text-center py-8">Cargando...</div>
  }

  if (tableNotFound) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-orange-600">
            <Calendar className="h-5 w-5" />
            Sistema de Vacaciones - Configuración Requerida
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p>El sistema de vacaciones necesita ser configurado en la base de datos.</p>
          <div className="bg-muted p-4 rounded-lg space-y-3">
            <p className="font-medium">Pasos para activar el sistema de vacaciones:</p>
            <ol className="list-decimal list-inside space-y-2 text-sm">
              <li>
                Abre el SQL Editor de Supabase:{" "}
                <a
                  href="https://supabase.com/dashboard/project/hvprrajzvzsgmrfitmbb/sql/new"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-blue-600 underline"
                >
                  Abrir SQL Editor
                </a>
              </li>
              <li>
                Copia el contenido del archivo{" "}
                <code className="bg-background px-1 rounded">scripts/023_vacation_system.sql</code> del proyecto
              </li>
              <li>Pégalo en el SQL Editor y haz clic en "Run"</li>
              <li>Refresca esta página</li>
            </ol>
          </div>
          <p className="text-sm text-muted-foreground">
            Este script creará la tabla de solicitudes de vacaciones y agregará los campos necesarios a la tabla de
            perfiles.
          </p>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-6">
      <VacationCalendar vacationRequests={requests} readOnly={true} companyId={companyId} />

      {/* Configuración de días de vacaciones por empleado */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <User className="h-5 w-5 text-green-600" />
            Configuración de Vacaciones por Empleado
          </CardTitle>
          <CardDescription>Gestiona los días de vacaciones asignados a cada empleado</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            {employees
              .filter((e) => e.role === "employee")
              .map((employee) => (
                <div key={employee.id} className="flex items-center justify-between border rounded-lg p-3">
                  <div>
                    <p className="font-medium">{employee.full_name}</p>
                    <p className="text-sm text-muted-foreground">
                      {employee.vacation_days_per_year || 24} días/año •{" "}
                      {(employee.vacation_days_per_year || 24) - (employee.vacation_days_used || 0)} disponibles
                    </p>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => openEditDialog(employee)}>
                    <Edit className="h-4 w-4" />
                  </Button>
                </div>
              ))}
          </div>
        </CardContent>
      </Card>

      {/* Solicitudes pendientes */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Clock className="h-5 w-5 text-yellow-600" />
            Solicitudes Pendientes ({pendingRequests.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {pendingRequests.length === 0 ? (
            <p className="text-center py-8 text-muted-foreground">No hay solicitudes pendientes</p>
          ) : (
            <div className="space-y-4">
              {pendingRequests.map((request) => (
                <div key={request.id} className="border rounded-lg p-4 space-y-3">
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="font-medium">{request.profiles?.full_name}</p>
                      <p className="text-sm text-muted-foreground">{request.profiles?.email}</p>
                    </div>
                    {getStatusBadge(request.status)}
                  </div>

                  <div className="grid grid-cols-2 gap-4 text-sm">
                    <div>
                      <p className="font-medium">Fechas:</p>
                      <p className="text-muted-foreground">
                        {formatDate(request.start_date)} - {formatDate(request.end_date)}
                      </p>
                    </div>
                    <div>
                      <p className="font-medium">Días solicitados:</p>
                      <p className="text-muted-foreground">{request.days_count} días laborables</p>
                    </div>
                  </div>

                  {request.reason && (
                    <div className="text-sm">
                      <p className="font-medium">Motivo:</p>
                      <p className="text-muted-foreground">{request.reason}</p>
                    </div>
                  )}

                  <div className="text-sm">
                    <p className="font-medium">Balance del empleado:</p>
                    <p className="text-muted-foreground">
                      {request.profiles?.vacation_days_per_year || 24} días/año •{" "}
                      {(request.profiles?.vacation_days_per_year || 24) - (request.profiles?.vacation_days_used || 0)}{" "}
                      disponibles
                    </p>
                  </div>

                  <div className="flex gap-2 pt-2">
                    <Button
                      variant="default"
                      size="sm"
                      className="flex-1 bg-green-600 hover:bg-green-700"
                      onClick={() => openReviewDialog(request)}
                    >
                      <CheckCircle className="mr-2 h-4 w-4" />
                      Aprobar
                    </Button>
                    <Button
                      variant="destructive"
                      size="sm"
                      className="flex-1"
                      onClick={() => {
                        setSelectedRequest(request)
                        setAdminNotes("")
                        setReviewDialog(true)
                      }}
                    >
                      <XCircle className="mr-2 h-4 w-4" />
                      Rechazar
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Historial de solicitudes */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Calendar className="h-5 w-5 text-blue-600" />
            Historial de Solicitudes
          </CardTitle>
        </CardHeader>
        <CardContent>
          {reviewedRequests.length === 0 ? (
            <p className="text-center py-8 text-muted-foreground">No hay solicitudes revisadas</p>
          ) : (
            <div className="space-y-4">
              {reviewedRequests.map((request) => (
                <div key={request.id} className="border rounded-lg p-4 space-y-2">
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="font-medium">{request.profiles?.full_name}</p>
                      <p className="text-sm text-muted-foreground">
                        {formatDate(request.start_date)} - {formatDate(request.end_date)} • {request.days_count} días
                      </p>
                    </div>
                    {getStatusBadge(request.status)}
                  </div>

                  {request.admin_notes && (
                    <div className="text-sm bg-muted p-2 rounded">
                      <p className="font-medium">Notas:</p>
                      <p className="text-muted-foreground">{request.admin_notes}</p>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Dialog de revisión */}
      <Dialog open={reviewDialog} onOpenChange={setReviewDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Revisar Solicitud de Vacaciones</DialogTitle>
            <DialogDescription>
              {selectedRequest?.profiles?.full_name} - {selectedRequest?.days_count} días
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div>
              <Label htmlFor="admin_notes">Notas (opcional)</Label>
              <Textarea
                id="admin_notes"
                placeholder="Agrega notas sobre esta decisión..."
                value={adminNotes}
                onChange={(e) => setAdminNotes(e.target.value)}
                rows={3}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setReviewDialog(false)}>
              Cancelar
            </Button>
            <Button
              variant="destructive"
              onClick={() => selectedRequest && handleReview(selectedRequest.id, "rejected")}
            >
              <XCircle className="mr-2 h-4 w-4" />
              Rechazar
            </Button>
            <Button
              className="bg-green-600 hover:bg-green-700"
              onClick={() => selectedRequest && handleReview(selectedRequest.id, "approved")}
            >
              <CheckCircle className="mr-2 h-4 w-4" />
              Aprobar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog de edición de días de vacaciones */}
      <Dialog open={editDialog} onOpenChange={setEditDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Configurar Días de Vacaciones</DialogTitle>
            <DialogDescription>{editingEmployee?.full_name}</DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div>
              <Label htmlFor="vacation_days">Días de vacaciones al año</Label>
              <Input
                id="vacation_days"
                type="number"
                min="0"
                max="365"
                value={vacationDays}
                onChange={(e) => setVacationDays(Number.parseInt(e.target.value) || 0)}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setEditDialog(false)}>
              Cancelar
            </Button>
            <Button onClick={handleUpdateVacationDays}>Guardar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
