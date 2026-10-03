"use client"

import type React from "react"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Badge } from "@/components/ui/badge"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { createClient } from "@/lib/supabase/client"
import { Clock, Users, Plus, Edit, Trash2, Building2 } from "lucide-react"
import { Alert, AlertDescription } from "@/components/ui/alert"

interface EmployeeSchedule {
  id: string
  user_id: string
  work_center_id: string
  schedule_name: string
  shift_type: "single" | "split"
  morning_start: string
  morning_end: string
  afternoon_start?: string
  afternoon_end?: string
  working_days: string[]
  valid_from?: string
  valid_until?: string
  is_active: boolean
  employee_name?: string
  work_center_name?: string
}

export function EmployeeSchedulesTab() {
  const supabase = createClient()
  const [schedules, setSchedules] = useState<EmployeeSchedule[]>([])
  const [employees, setEmployees] = useState<any[]>([])
  const [workCenters, setWorkCenters] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [showDialog, setShowDialog] = useState(false)
  const [editingSchedule, setEditingSchedule] = useState<EmployeeSchedule | null>(null)
  const [selectedWorkCenter, setSelectedWorkCenter] = useState<string>("all") // Updated default value

  const [formData, setFormData] = useState({
    user_id: "",
    work_center_id: "",
    schedule_name: "",
    shift_type: "split" as "single" | "split",
    morning_start: "",
    morning_end: "",
    afternoon_start: "",
    afternoon_end: "",
    working_days: ["monday", "tuesday", "wednesday", "thursday", "friday"],
    valid_from: "",
    valid_until: "",
  })

  useEffect(() => {
    loadData()
  }, [selectedWorkCenter])

  const loadData = async () => {
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) return

      const { data: profile } = await supabase.from("profiles").select("company_id").eq("id", user.id).single()

      if (!profile) return

      // Cargar centros de trabajo
      const { data: centers } = await supabase
        .from("work_centers")
        .select("*")
        .eq("company_id", profile.company_id)
        .eq("is_active", true)
        .order("name")

      setWorkCenters(centers || [])

      // Cargar empleados
      const { data: employeesData } = await supabase
        .from("profiles")
        .select("id, full_name, email")
        .eq("company_id", profile.company_id)
        .eq("role", "employee")
        .order("full_name")

      setEmployees(employeesData || [])

      // Cargar horarios personalizados
      let query = supabase
        .from("employee_schedules")
        .select("*")
        .eq("company_id", profile.company_id)
        .order("created_at", { ascending: false })

      if (selectedWorkCenter !== "all") {
        query = query.eq("work_center_id", selectedWorkCenter)
      }

      const { data: schedulesData } = await query

      // Enriquecer con nombres
      const enrichedSchedules = (schedulesData || []).map((schedule) => {
        const employee = employeesData?.find((e) => e.id === schedule.user_id)
        const center = centers?.find((c) => c.id === schedule.work_center_id)
        return {
          ...schedule,
          employee_name: employee?.full_name || "Desconocido",
          work_center_name: center?.name || "Desconocido",
        }
      })

      setSchedules(enrichedSchedules)
    } catch (error) {
      console.error("[v0] Error cargando horarios:", error)
    } finally {
      setLoading(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) return

      const { data: profile } = await supabase.from("profiles").select("company_id").eq("id", user.id).single()

      if (!profile) return

      const scheduleData = {
        ...formData,
        company_id: profile.company_id,
        created_by: user.id,
        is_active: true,
        valid_from: formData.valid_from || null,
        valid_until: formData.valid_until || null,
      }

      if (editingSchedule) {
        const { error } = await supabase.from("employee_schedules").update(scheduleData).eq("id", editingSchedule.id)

        if (error) throw error
      } else {
        const { error } = await supabase.from("employee_schedules").insert([scheduleData])

        if (error) throw error
      }

      setShowDialog(false)
      setEditingSchedule(null)
      resetForm()
      loadData()
    } catch (error: any) {
      console.error("[v0] Error guardando horario:", error)
      alert("Error al guardar el horario: " + error.message)
    }
  }

  const handleEdit = (schedule: EmployeeSchedule) => {
    setEditingSchedule(schedule)
    setFormData({
      user_id: schedule.user_id,
      work_center_id: schedule.work_center_id,
      schedule_name: schedule.schedule_name,
      shift_type: schedule.shift_type,
      morning_start: schedule.morning_start,
      morning_end: schedule.morning_end,
      afternoon_start: schedule.afternoon_start || "",
      afternoon_end: schedule.afternoon_end || "",
      working_days: schedule.working_days,
      valid_from: schedule.valid_from || "",
      valid_until: schedule.valid_until || "",
    })
    setShowDialog(true)
  }

  const handleDelete = async (id: string) => {
    if (!confirm("¿Estás seguro de eliminar este horario personalizado?")) return

    try {
      const { error } = await supabase.from("employee_schedules").delete().eq("id", id)

      if (error) throw error
      loadData()
    } catch (error) {
      console.error("[v0] Error eliminando horario:", error)
    }
  }

  const resetForm = () => {
    setFormData({
      user_id: "",
      work_center_id: "",
      schedule_name: "",
      shift_type: "split",
      morning_start: "",
      morning_end: "",
      afternoon_start: "",
      afternoon_end: "",
      working_days: ["monday", "tuesday", "wednesday", "thursday", "friday"],
      valid_from: "",
      valid_until: "",
    })
  }

  const dayLabels: Record<string, string> = {
    monday: "Lunes",
    tuesday: "Martes",
    wednesday: "Miércoles",
    thursday: "Jueves",
    friday: "Viernes",
    saturday: "Sábado",
    sunday: "Domingo",
  }

  if (loading) {
    return <div className="p-6">Cargando horarios...</div>
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Horarios Personalizados</h2>
          <p className="text-muted-foreground">Asigna horarios específicos a cada empleado según su turno</p>
        </div>
        <Button
          onClick={() => {
            setEditingSchedule(null)
            resetForm()
            setShowDialog(true)
          }}
        >
          <Plus className="w-4 h-4 mr-2" />
          Nuevo Horario
        </Button>
      </div>

      <Alert>
        <Clock className="h-4 w-4" />
        <AlertDescription>
          Los horarios personalizados sobrescriben el horario general del centro de trabajo. Si un empleado no tiene
          horario personalizado, usará el horario del centro.
        </AlertDescription>
      </Alert>

      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium">Total Horarios</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{schedules.length}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium">Horarios Activos</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{schedules.filter((s) => s.is_active).length}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium">Empleados con Horario</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{new Set(schedules.map((s) => s.user_id)).size}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium">Filtrar por Centro</CardTitle>
          </CardHeader>
          <CardContent>
            <Select value={selectedWorkCenter} onValueChange={setSelectedWorkCenter}>
              <SelectTrigger>
                <SelectValue placeholder="Todos" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos los centros</SelectItem>
                {workCenters.map((center) => (
                  <SelectItem key={center.id} value={center.id}>
                    {center.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4">
        {schedules.map((schedule) => (
          <Card key={schedule.id}>
            <CardHeader>
              <div className="flex items-start justify-between">
                <div className="space-y-1">
                  <CardTitle className="flex items-center gap-2">
                    <Users className="w-4 h-4" />
                    {schedule.employee_name}
                    {schedule.schedule_name && <Badge variant="outline">{schedule.schedule_name}</Badge>}
                  </CardTitle>
                  <CardDescription className="flex items-center gap-2">
                    <Building2 className="w-3 h-3" />
                    {schedule.work_center_name}
                  </CardDescription>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" onClick={() => handleEdit(schedule)}>
                    <Edit className="w-4 h-4" />
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => handleDelete(schedule.id)}>
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <div className="text-sm font-medium">Horario Mañana</div>
                  <div className="text-sm text-muted-foreground">
                    {schedule.morning_start} - {schedule.morning_end}
                  </div>
                </div>
                {schedule.shift_type === "split" && schedule.afternoon_start && (
                  <div className="space-y-2">
                    <div className="text-sm font-medium">Horario Tarde</div>
                    <div className="text-sm text-muted-foreground">
                      {schedule.afternoon_start} - {schedule.afternoon_end}
                    </div>
                  </div>
                )}
                <div className="space-y-2">
                  <div className="text-sm font-medium">Días Laborables</div>
                  <div className="flex flex-wrap gap-1">
                    {schedule.working_days.map((day) => (
                      <Badge key={day} variant="secondary" className="text-xs">
                        {dayLabels[day]}
                      </Badge>
                    ))}
                  </div>
                </div>
                {(schedule.valid_from || schedule.valid_until) && (
                  <div className="space-y-2">
                    <div className="text-sm font-medium">Validez</div>
                    <div className="text-sm text-muted-foreground">
                      {schedule.valid_from && `Desde ${schedule.valid_from}`}
                      {schedule.valid_from && schedule.valid_until && " • "}
                      {schedule.valid_until && `Hasta ${schedule.valid_until}`}
                    </div>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Dialog open={showDialog} onOpenChange={setShowDialog}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingSchedule ? "Editar Horario" : "Nuevo Horario Personalizado"}</DialogTitle>
            <DialogDescription>
              Configura un horario específico para un empleado en un centro de trabajo
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="user_id">Empleado *</Label>
                <Select
                  value={formData.user_id}
                  onValueChange={(value) => setFormData({ ...formData, user_id: value })}
                  required
                >
                  <SelectTrigger id="user_id">
                    <SelectValue placeholder="Seleccionar empleado" />
                  </SelectTrigger>
                  <SelectContent>
                    {employees.map((emp) => (
                      <SelectItem key={emp.id} value={emp.id}>
                        {emp.full_name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="work_center_id">Centro de Trabajo *</Label>
                <Select
                  value={formData.work_center_id}
                  onValueChange={(value) => setFormData({ ...formData, work_center_id: value })}
                  required
                >
                  <SelectTrigger id="work_center_id">
                    <SelectValue placeholder="Seleccionar centro" />
                  </SelectTrigger>
                  <SelectContent>
                    {workCenters.map((center) => (
                      <SelectItem key={center.id} value={center.id}>
                        {center.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="schedule_name">Nombre del Horario</Label>
              <Input
                id="schedule_name"
                value={formData.schedule_name}
                onChange={(e) => setFormData({ ...formData, schedule_name: e.target.value })}
                placeholder="Ej: Turno Apertura, Turno Cierre"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="shift_type">Tipo de Jornada *</Label>
              <Select
                value={formData.shift_type}
                onValueChange={(value: "single" | "split") => setFormData({ ...formData, shift_type: value })}
              >
                <SelectTrigger id="shift_type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="single">Jornada Continua</SelectItem>
                  <SelectItem value="split">Jornada Partida</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="morning_start">Hora Inicio Mañana *</Label>
                <Input
                  id="morning_start"
                  type="time"
                  value={formData.morning_start}
                  onChange={(e) => setFormData({ ...formData, morning_start: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="morning_end">Hora Fin Mañana *</Label>
                <Input
                  id="morning_end"
                  type="time"
                  value={formData.morning_end}
                  onChange={(e) => setFormData({ ...formData, morning_end: e.target.value })}
                  required
                />
              </div>
            </div>

            {formData.shift_type === "split" && (
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="afternoon_start">Hora Inicio Tarde</Label>
                  <Input
                    id="afternoon_start"
                    type="time"
                    value={formData.afternoon_start}
                    onChange={(e) => setFormData({ ...formData, afternoon_start: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="afternoon_end">Hora Fin Tarde</Label>
                  <Input
                    id="afternoon_end"
                    type="time"
                    value={formData.afternoon_end}
                    onChange={(e) => setFormData({ ...formData, afternoon_end: e.target.value })}
                  />
                </div>
              </div>
            )}

            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="valid_from">Válido Desde (Opcional)</Label>
                <Input
                  id="valid_from"
                  type="date"
                  value={formData.valid_from}
                  onChange={(e) => setFormData({ ...formData, valid_from: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="valid_until">Válido Hasta (Opcional)</Label>
                <Input
                  id="valid_until"
                  type="date"
                  value={formData.valid_until}
                  onChange={(e) => setFormData({ ...formData, valid_until: e.target.value })}
                />
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setShowDialog(false)}>
                Cancelar
              </Button>
              <Button type="submit">{editingSchedule ? "Actualizar" : "Crear"} Horario</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
