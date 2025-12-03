"use client"

import { useState } from "react"
import { createClient } from "@/lib/supabase/client"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { MapPin, Trash2, Clock, Calendar, Edit } from "lucide-react"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"

interface WorkCenterCardProps {
  center: any
  onUpdate: () => void
  onDelete: () => void
}

export function WorkCenterCard({ center, onUpdate, onDelete }: WorkCenterCardProps) {
  const [isLoading, setIsLoading] = useState(false)
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false)
  const [editForm, setEditForm] = useState({
    name: center.name || "",
    address: center.address || "",
    latitude: center.latitude || "",
    longitude: center.longitude || "",
    max_distance_meters: center.max_distance_meters || 100,
    max_daily_hours: center.max_daily_hours || 8,
    shift_type: center.shift_type || "single",
    morning_start: center.morning_start || "09:00",
    morning_end: center.morning_end || "14:00",
    afternoon_start: center.afternoon_start || "15:00",
    afternoon_end: center.afternoon_end || "18:00",
    working_days: center.working_days || [],
    is_active: center.is_active ?? true,
  })

  const handleOpenEdit = () => {
    setEditForm({
      name: center.name || "",
      address: center.address || "",
      latitude: center.latitude || "",
      longitude: center.longitude || "",
      max_distance_meters: center.max_distance_meters || 100,
      max_daily_hours: center.max_daily_hours || 8,
      shift_type: center.shift_type || "single",
      morning_start: center.morning_start || "09:00",
      morning_end: center.morning_end || "14:00",
      afternoon_start: center.afternoon_start || "15:00",
      afternoon_end: center.afternoon_end || "18:00",
      working_days: center.working_days || [],
      is_active: center.is_active ?? true,
    })
    setIsEditDialogOpen(true)
  }

  const handleSaveEdit = async () => {
    const supabase = createClient()
    setIsLoading(true)

    try {
      const { error } = await supabase
        .from("work_centers")
        .update({
          name: editForm.name,
          address: editForm.address,
          latitude: editForm.latitude,
          longitude: editForm.longitude,
          max_distance_meters: editForm.max_distance_meters,
          max_daily_hours: editForm.max_daily_hours,
          shift_type: editForm.shift_type,
          morning_start: editForm.morning_start,
          morning_end: editForm.morning_end,
          afternoon_start: editForm.afternoon_start,
          afternoon_end: editForm.afternoon_end,
          working_days: editForm.working_days,
          is_active: editForm.is_active,
        })
        .eq("id", center.id)

      if (error) throw error

      setIsEditDialogOpen(false)
      onUpdate()
      alert("Centro de trabajo actualizado exitosamente")
    } catch (error) {
      console.error("Error updating work center:", error)
      alert("Error al actualizar el centro de trabajo")
    } finally {
      setIsLoading(false)
    }
  }

  const toggleWorkingDay = (day: string) => {
    setEditForm((prev) => ({
      ...prev,
      working_days: prev.working_days.includes(day)
        ? prev.working_days.filter((d: string) => d !== day)
        : [...prev.working_days, day],
    }))
  }

  const handleDelete = async () => {
    if (!confirm(`¿Estás seguro de que quieres eliminar el centro "${center.name}"?`)) return

    const supabase = createClient()
    setIsLoading(true)

    try {
      const { error } = await supabase.from("work_centers").delete().eq("id", center.id)

      if (error) throw error

      onDelete()
      alert("Centro de trabajo eliminado exitosamente")
    } catch (error) {
      console.error("Error deleting work center:", error)
      alert("Error al eliminar el centro de trabajo")
    } finally {
      setIsLoading(false)
    }
  }

  const handleToggleActive = async () => {
    const supabase = createClient()
    setIsLoading(true)

    try {
      const { error } = await supabase.from("work_centers").update({ is_active: !center.is_active }).eq("id", center.id)

      if (error) throw error

      onUpdate()
      alert(`Centro ${!center.is_active ? "activado" : "desactivado"} exitosamente`)
    } catch (error) {
      console.error("Error updating work center:", error)
      alert("Error al actualizar el centro de trabajo")
    } finally {
      setIsLoading(false)
    }
  }

  const formatTime = (time: string) => {
    if (!time) return "--:--"
    const timeParts = time.toString().split(":")
    if (timeParts.length >= 2) {
      return `${timeParts[0].padStart(2, "0")}:${timeParts[1].padStart(2, "0")}`
    }
    return time
  }

  const dayLabels: { [key: string]: string } = {
    monday: "Lun",
    tuesday: "Mar",
    wednesday: "Mié",
    thursday: "Jue",
    friday: "Vie",
    saturday: "Sáb",
    sunday: "Dom",
  }

  const getWorkingDaysDisplay = () => {
    if (!center.working_days || center.working_days.length === 0) {
      return "No definidos"
    }

    const days = center.working_days.map((day: string) => dayLabels[day] || day)
    return days.join(", ")
  }

  const getScheduleDisplay = () => {
    if (center.shift_type === "single") {
      return `${formatTime(center.morning_start)} - ${formatTime(center.morning_end)}`
    } else {
      return `${formatTime(center.morning_start)}-${formatTime(center.morning_end)} / ${formatTime(center.afternoon_start)}-${formatTime(center.afternoon_end)}`
    }
  }

  return (
    <>
      <div
        className="border rounded-lg p-4 space-y-3 bg-white hover:shadow-sm transition-shadow"
        style={{
          WebkitUserSelect: "none",
          userSelect: "none",
        }}
      >
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3 flex-1">
            <div className="w-10 h-10 bg-green-100 rounded-full flex items-center justify-center flex-shrink-0">
              <MapPin className="h-5 w-5 text-green-600" />
            </div>
            <div className="flex-1 min-w-0">
              <h3 className="font-semibold text-lg truncate">{center.name}</h3>
              <p className="text-sm text-gray-600 truncate">{center.address}</p>
            </div>
          </div>
          <Badge variant={center.is_active ? "default" : "secondary"} className="flex-shrink-0 ml-2">
            {center.is_active ? "Activo" : "Inactivo"}
          </Badge>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-gray-500" />
              <div>
                <p className="font-medium">Horario</p>
                <p className="text-gray-600">{getScheduleDisplay()}</p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-gray-500" />
              <div>
                <p className="font-medium">Días laborables</p>
                <p className="text-gray-600">{getWorkingDaysDisplay()}</p>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <p className="font-medium">Distancia máxima</p>
              <p className="text-gray-600">{center.max_distance_meters}m</p>
            </div>

            <div>
              <p className="font-medium">Horas máx/día</p>
              <p className="text-gray-600">{center.max_daily_hours}h</p>
            </div>

            {center.latitude && center.longitude && (
              <div>
                <p className="font-medium">Coordenadas</p>
                <p className="text-gray-600 text-xs">
                  {Number.parseFloat(center.latitude).toFixed(6)}, {Number.parseFloat(center.longitude).toFixed(6)}
                </p>
              </div>
            )}
          </div>
        </div>

        <div className="flex justify-between pt-2 border-t">
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleOpenEdit}
              disabled={isLoading}
              className="border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100"
            >
              <Edit className="h-4 w-4 mr-1" />
              Editar
            </Button>
            <Button variant="outline" size="sm" onClick={handleToggleActive} disabled={isLoading}>
              {center.is_active ? "Desactivar" : "Activar"}
            </Button>
          </div>

          <Button variant="destructive" size="sm" onClick={handleDelete} disabled={isLoading}>
            <Trash2 className="h-4 w-4 mr-1" />
            Eliminar
          </Button>
        </div>

        {isLoading && (
          <div className="absolute inset-0 bg-white bg-opacity-50 rounded-lg flex items-center justify-center">
            <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600"></div>
          </div>
        )}
      </div>

      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Editar Centro de Trabajo</DialogTitle>
            <DialogDescription>Modifica los datos del centro de trabajo</DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="edit-name">Nombre del Centro</Label>
              <Input
                id="edit-name"
                value={editForm.name}
                onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                placeholder="Ej: Oficina Central"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit-address">Dirección</Label>
              <Input
                id="edit-address"
                value={editForm.address}
                onChange={(e) => setEditForm({ ...editForm, address: e.target.value })}
                placeholder="Ej: Calle Principal 123"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="edit-latitude">Latitud</Label>
                <Input
                  id="edit-latitude"
                  type="number"
                  step="any"
                  value={editForm.latitude}
                  onChange={(e) => setEditForm({ ...editForm, latitude: e.target.value })}
                  placeholder="40.416775"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-longitude">Longitud</Label>
                <Input
                  id="edit-longitude"
                  type="number"
                  step="any"
                  value={editForm.longitude}
                  onChange={(e) => setEditForm({ ...editForm, longitude: e.target.value })}
                  placeholder="-3.703790"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Días de Trabajo</Label>
              <div className="grid grid-cols-4 gap-2">
                {[
                  { value: "monday", label: "Lunes" },
                  { value: "tuesday", label: "Martes" },
                  { value: "wednesday", label: "Miércoles" },
                  { value: "thursday", label: "Jueves" },
                  { value: "friday", label: "Viernes" },
                  { value: "saturday", label: "Sábado" },
                  { value: "sunday", label: "Domingo" },
                ].map((day) => (
                  <div key={day.value} className="flex items-center space-x-2">
                    <Checkbox
                      id={`edit-${day.value}`}
                      checked={editForm.working_days.includes(day.value)}
                      onCheckedChange={() => toggleWorkingDay(day.value)}
                    />
                    <Label htmlFor={`edit-${day.value}`} className="text-sm cursor-pointer">
                      {day.label}
                    </Label>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <Label>Tipo de Turno</Label>
              <RadioGroup
                value={editForm.shift_type}
                onValueChange={(value) => setEditForm({ ...editForm, shift_type: value })}
              >
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="single" id="edit-single" />
                  <Label htmlFor="edit-single" className="cursor-pointer">
                    Turno Continuo
                  </Label>
                </div>
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="split" id="edit-split" />
                  <Label htmlFor="edit-split" className="cursor-pointer">
                    Turno Partido (Mañana y Tarde)
                  </Label>
                </div>
              </RadioGroup>
            </div>

            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="edit-morning-start">Hora Inicio Mañana</Label>
                  <Input
                    id="edit-morning-start"
                    type="time"
                    value={editForm.morning_start}
                    onChange={(e) => setEditForm({ ...editForm, morning_start: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="edit-morning-end">Hora Fin Mañana</Label>
                  <Input
                    id="edit-morning-end"
                    type="time"
                    value={editForm.morning_end}
                    onChange={(e) => setEditForm({ ...editForm, morning_end: e.target.value })}
                  />
                </div>
              </div>

              {editForm.shift_type === "split" && (
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="edit-afternoon-start">Hora Inicio Tarde</Label>
                    <Input
                      id="edit-afternoon-start"
                      type="time"
                      value={editForm.afternoon_start}
                      onChange={(e) => setEditForm({ ...editForm, afternoon_start: e.target.value })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="edit-afternoon-end">Hora Fin Tarde</Label>
                    <Input
                      id="edit-afternoon-end"
                      type="time"
                      value={editForm.afternoon_end}
                      onChange={(e) => setEditForm({ ...editForm, afternoon_end: e.target.value })}
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="edit-max-distance">Distancia Máxima (metros)</Label>
                <Input
                  id="edit-max-distance"
                  type="number"
                  value={editForm.max_distance_meters}
                  onChange={(e) => setEditForm({ ...editForm, max_distance_meters: Number.parseInt(e.target.value) })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-max-hours">Horas Máximas por Día</Label>
                <Input
                  id="edit-max-hours"
                  type="number"
                  value={editForm.max_daily_hours}
                  onChange={(e) => setEditForm({ ...editForm, max_daily_hours: Number.parseInt(e.target.value) })}
                />
              </div>
            </div>

            <div className="flex items-center space-x-2">
              <Checkbox
                id="edit-is-active"
                checked={editForm.is_active}
                onCheckedChange={(checked) => setEditForm({ ...editForm, is_active: checked as boolean })}
              />
              <Label htmlFor="edit-is-active" className="cursor-pointer">
                Centro activo
              </Label>
            </div>

            <div className="flex justify-end gap-2 pt-4">
              <Button variant="outline" onClick={() => setIsEditDialogOpen(false)} disabled={isLoading}>
                Cancelar
              </Button>
              <Button onClick={handleSaveEdit} disabled={isLoading}>
                {isLoading ? "Guardando..." : "Guardar Cambios"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
