"use client"

import type React from "react"
import { useState } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { MapPin, Plus, Trash2, Edit, Clock, Navigation, Map } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { useRouter } from "next/navigation"
import { LocationMap } from "./location-map"

interface WorkCenter {
  id: string
  name: string
  address: string
  latitude: number
  longitude: number
  working_days: string[]
  shift_type: "single" | "split"
  morning_start: string
  morning_end: string
  afternoon_start: string | null
  afternoon_end: string | null
  max_distance_meters: number
  is_active: boolean
  created_at: string
  max_daily_hours: number
  company_id: string
}

interface WorkCentersTabProps {
  workCenters: WorkCenter[]
  userId: string
}

const DAYS_OF_WEEK = [
  { value: "monday", label: "Lunes" },
  { value: "tuesday", label: "Martes" },
  { value: "wednesday", label: "Miércoles" },
  { value: "thursday", label: "Jueves" },
  { value: "friday", label: "Viernes" },
  { value: "saturday", label: "Sábado" },
  { value: "sunday", label: "Domingo" },
]

export function WorkCentersTab({ workCenters, userId }: WorkCentersTabProps) {
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false)
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false)
  const [editingCenter, setEditingCenter] = useState<WorkCenter | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isGeocodingAddress, setIsGeocodingAddress] = useState(false)
  const [locationMethod, setLocationMethod] = useState<"map" | "address">("map")
  const router = useRouter()

  const [newCenter, setNewCenter] = useState({
    name: "",
    address: "",
    latitude: 0,
    longitude: 0,
    working_days: ["monday", "tuesday", "wednesday", "thursday", "friday"],
    shift_type: "single" as "single" | "split",
    morning_start: "09:00",
    morning_end: "18:00",
    afternoon_start: "16:00",
    afternoon_end: "20:00",
    max_distance_meters: 100,
    max_daily_hours: 8,
  })

  const toggleDay = (day: string) => {
    setNewCenter((prev) => ({
      ...prev,
      working_days: prev.working_days.includes(day)
        ? prev.working_days.filter((d) => d !== day)
        : [...prev.working_days, day],
    }))
  }

  const geocodeAddress = async (address: string) => {
    setIsGeocodingAddress(true)
    setError(null)
    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(address)}&limit=1`,
      )
      const data = await response.json()

      if (data && data.length > 0) {
        const { lat, lon, display_name } = data[0]
        return {
          latitude: Number.parseFloat(lat),
          longitude: Number.parseFloat(lon),
          formattedAddress: display_name,
        }
      } else {
        throw new Error("No se encontró la dirección. Intenta con más detalles.")
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al buscar dirección")
      return null
    } finally {
      setIsGeocodingAddress(false)
    }
  }

  const handleGeocodeAddress = async () => {
    if (!newCenter.address) {
      setError("Por favor, introduce una dirección")
      return
    }

    const result = await geocodeAddress(newCenter.address)
    if (result) {
      setNewCenter({
        ...newCenter,
        latitude: result.latitude,
        longitude: result.longitude,
        address: result.formattedAddress,
      })
      setError(null)
    }
  }

  const handleGetCurrentLocation = () => {
    setIsLoading(true)
    setError(null)

    if (!navigator.geolocation) {
      setError("La geolocalización no está soportada en este navegador")
      setIsLoading(false)
      return
    }

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const latitude = position.coords.latitude
        const longitude = position.coords.longitude

        try {
          const response = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}`,
          )
          const data = await response.json()
          const address = data.display_name || `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`

          setNewCenter({
            ...newCenter,
            latitude,
            longitude,
            address,
          })
        } catch {
          setNewCenter({
            ...newCenter,
            latitude,
            longitude,
            address: `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`,
          })
        }
        setIsLoading(false)
      },
      (error) => {
        setError(`Error al obtener ubicación: ${error.message}`)
        setIsLoading(false)
      },
    )
  }

  const handleMapLocationSelect = async (lat: number, lng: number) => {
    console.log("[v0] Ubicación seleccionada en mapa:", { lat, lng })

    // Obtener dirección desde coordenadas (reverse geocoding)
    try {
      const response = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`)
      const data = await response.json()
      const address = data.display_name || `${lat.toFixed(6)}, ${lng.toFixed(6)}`

      setNewCenter({
        ...newCenter,
        latitude: lat,
        longitude: lng,
        address,
      })
    } catch (err) {
      console.error("[v0] Error al obtener dirección:", err)
      setNewCenter({
        ...newCenter,
        latitude: lat,
        longitude: lng,
        address: `${lat.toFixed(6)}, ${lng.toFixed(6)}`,
      })
    }
  }

  const handleAddCenter = async (e: React.FormEvent) => {
    e.preventDefault()

    console.log("[v0] Iniciando creación de centro de trabajo", newCenter)

    if (newCenter.latitude === 0 && newCenter.longitude === 0) {
      setError("Por favor, establece una ubicación usando el mapa o la dirección")
      return
    }

    if (newCenter.working_days.length === 0) {
      setError("Por favor, selecciona al menos un día de trabajo")
      return
    }

    setIsLoading(true)
    setError(null)

    try {
      const supabase = createClient()

      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) throw new Error("Usuario no autenticado")

      const { data: profile } = await supabase.from("profiles").select("company_id").eq("id", user.id).single()

      if (!profile?.company_id) throw new Error("No se encontró la empresa del usuario")

      const centerData: any = {
        name: newCenter.name,
        address: newCenter.address,
        latitude: newCenter.latitude,
        longitude: newCenter.longitude,
        working_days: newCenter.working_days,
        shift_type: newCenter.shift_type,
        morning_start: newCenter.morning_start,
        morning_end: newCenter.morning_end,
        max_distance_meters: newCenter.max_distance_meters,
        max_daily_hours: newCenter.max_daily_hours,
        created_by: userId,
        company_id: profile.company_id, // Include company_id
      }

      // Solo agregar horarios de tarde si es turno partido
      if (newCenter.shift_type === "split") {
        centerData.afternoon_start = newCenter.afternoon_start
        centerData.afternoon_end = newCenter.afternoon_end
      }

      console.log("[v0] Datos a insertar:", centerData)

      const { data, error: insertError } = await supabase.from("work_centers").insert(centerData).select()

      console.log("[v0] Respuesta de inserción:", { data, error: insertError })

      if (insertError) {
        console.error("[v0] Error detallado de Supabase:", {
          message: insertError.message,
          details: insertError.details,
          hint: insertError.hint,
          code: insertError.code,
        })
        throw new Error(
          `Error de base de datos: ${insertError.message}${insertError.hint ? ` (${insertError.hint})` : ""}`,
        )
      }

      console.log("[v0] Centro creado exitosamente:", data)

      setIsAddDialogOpen(false)
      setNewCenter({
        name: "",
        address: "",
        latitude: 0,
        longitude: 0,
        working_days: ["monday", "tuesday", "wednesday", "thursday", "friday"],
        shift_type: "single",
        morning_start: "09:00",
        morning_end: "18:00",
        afternoon_start: "16:00",
        afternoon_end: "20:00",
        max_distance_meters: 100,
        max_daily_hours: 8,
      })
      setLocationMethod("map")
      router.refresh()
    } catch (err) {
      console.error("[v0] Error al crear centro:", err)
      setError(err instanceof Error ? err.message : "Error al crear centro de trabajo")
    } finally {
      setIsLoading(false)
    }
  }

  const handleEditCenter = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingCenter) return

    console.log("[v0] Iniciando actualización de centro de trabajo", editingCenter)

    setIsLoading(true)
    setError(null)

    try {
      const supabase = createClient()

      const updateData: any = {
        name: editingCenter.name,
        address: editingCenter.address,
        latitude: editingCenter.latitude,
        longitude: editingCenter.longitude,
        working_days: editingCenter.working_days,
        shift_type: editingCenter.shift_type,
        morning_start: editingCenter.morning_start,
        morning_end: editingCenter.morning_end,
        max_distance_meters: editingCenter.max_distance_meters,
        max_daily_hours: editingCenter.max_daily_hours,
        is_active: editingCenter.is_active,
      }

      // Solo incluir horarios de tarde si es turno partido
      if (editingCenter.shift_type === "split") {
        updateData.afternoon_start = editingCenter.afternoon_start
        updateData.afternoon_end = editingCenter.afternoon_end
      } else {
        // Si cambió de split a single, limpiar horarios de tarde
        updateData.afternoon_start = null
        updateData.afternoon_end = null
      }

      console.log("[v0] Datos a actualizar:", updateData)

      const { data, error: updateError } = await supabase
        .from("work_centers")
        .update(updateData)
        .eq("id", editingCenter.id)
        .select()

      console.log("[v0] Respuesta de actualización:", { data, error: updateError })

      if (updateError) {
        console.error("[v0] Error detallado de Supabase:", {
          message: updateError.message,
          details: updateError.details,
          hint: updateError.hint,
          code: updateError.code,
        })
        throw new Error(
          `Error de base de datos: ${updateError.message}${updateError.hint ? ` (${updateError.hint})` : ""}`,
        )
      }

      console.log("[v0] Centro actualizado exitosamente:", data)

      setIsEditDialogOpen(false)
      setEditingCenter(null)
      router.refresh()
    } catch (err) {
      console.error("[v0] Error al actualizar centro:", err)
      setError(err instanceof Error ? err.message : "Error al actualizar centro de trabajo")
    } finally {
      setIsLoading(false)
    }
  }

  const handleDeleteCenter = async (centerId: string) => {
    setIsLoading(true)
    setError(null)

    try {
      const supabase = createClient()

      const { data: records, error: checkError } = await supabase
        .from("time_records")
        .select("id")
        .eq("work_center_id", centerId)
        .limit(1)

      if (checkError) {
        console.error("[v0] Error al verificar registros:", checkError)
        throw new Error("Error al verificar registros asociados")
      }

      if (records && records.length > 0) {
        const errorMsg =
          "❌ No se puede eliminar este centro porque tiene registros de fichajes asociados.\n\n" +
          "💡 Solución: Edita el centro y desmarca 'Centro activo' para desactivarlo en lugar de eliminarlo."
        setError(errorMsg)
        setIsLoading(false)

        alert(errorMsg)
        return
      }

      const { error: deleteError } = await supabase.from("work_centers").delete().eq("id", centerId)

      if (deleteError) {
        console.error("[v0] Error al eliminar centro:", deleteError)
        throw new Error(`Error al eliminar el centro: ${deleteError.message}`)
      }

      console.log("[v0] Centro eliminado exitosamente")
      setError(null)
      router.refresh()
    } catch (err) {
      console.error("[v0] Error en handleDeleteCenter:", err)
      const errorMsg = err instanceof Error ? err.message : "Error al eliminar centro de trabajo"
      setError(errorMsg)
      alert(errorMsg)
    } finally {
      setIsLoading(false)
    }
  }

  const formatDays = (days: string[]) => {
    const dayLabels = days.map((day) => DAYS_OF_WEEK.find((d) => d.value === day)?.label || day)
    return dayLabels.join(", ")
  }

  const formatSchedule = (center: WorkCenter) => {
    if (center.shift_type === "single") {
      return `${center.morning_start} - ${center.morning_end}`
    } else {
      return `${center.morning_start}-${center.morning_end} y ${center.afternoon_start}-${center.afternoon_end}`
    }
  }

  console.log("[v0] WorkCentersTab renderizado con:", {
    cantidadCentros: workCenters.length,
    centros: workCenters.map((c) => ({ id: c.id, name: c.name, is_active: c.is_active })),
  })

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <MapPin className="h-5 w-5 text-green-600" />
              Centros de Trabajo
            </CardTitle>
            <CardDescription>Gestiona las ubicaciones donde los empleados pueden fichar</CardDescription>
          </div>
          <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
            <DialogTrigger asChild>
              <Button className="bg-green-600 hover:bg-green-700">
                <Plus className="mr-2 h-4 w-4" />
                Agregar Centro
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>Agregar Nuevo Centro de Trabajo</DialogTitle>
                <DialogDescription>Define la ubicación y horario del centro</DialogDescription>
              </DialogHeader>
              <form onSubmit={handleAddCenter} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="name">Nombre del Centro</Label>
                  <Input
                    id="name"
                    value={newCenter.name}
                    onChange={(e) => setNewCenter({ ...newCenter, name: e.target.value })}
                    placeholder="Ej: Oficina Central, Almacén Norte..."
                    required
                  />
                </div>

                <Tabs value={locationMethod} onValueChange={(v) => setLocationMethod(v as "map" | "address")}>
                  <TabsList className="grid w-full grid-cols-2">
                    <TabsTrigger value="map" className="flex items-center gap-2">
                      <Map className="h-4 w-4" />
                      Mapa
                    </TabsTrigger>
                    <TabsTrigger value="address" className="flex items-center gap-2">
                      <Navigation className="h-4 w-4" />
                      Dirección
                    </TabsTrigger>
                  </TabsList>

                  <TabsContent value="map" className="space-y-4">
                    <LocationMap
                      latitude={newCenter.latitude}
                      longitude={newCenter.longitude}
                      onLocationSelect={handleMapLocationSelect}
                    />
                    {newCenter.address && (
                      <div className="rounded-lg bg-green-50 p-3 text-sm">
                        <div className="font-medium text-green-900">Dirección detectada</div>
                        <div className="mt-1 text-green-700">{newCenter.address}</div>
                      </div>
                    )}
                  </TabsContent>

                  <TabsContent value="address" className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="address">Dirección</Label>
                      <div className="flex gap-2">
                        <Input
                          id="address"
                          value={newCenter.address}
                          onChange={(e) => setNewCenter({ ...newCenter, address: e.target.value })}
                          placeholder="Introduce la dirección completa"
                        />
                        <Button
                          type="button"
                          variant="outline"
                          onClick={handleGeocodeAddress}
                          disabled={isGeocodingAddress || !newCenter.address}
                        >
                          {isGeocodingAddress ? "Buscando..." : "Buscar"}
                        </Button>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Introduce la dirección y haz clic en "Buscar" para obtener las coordenadas
                      </p>
                    </div>

                    <Button
                      type="button"
                      variant="outline"
                      onClick={handleGetCurrentLocation}
                      disabled={isLoading}
                      className="w-full bg-transparent"
                    >
                      <Navigation className="mr-2 h-4 w-4" />
                      Usar Mi Ubicación Actual
                    </Button>

                    {(newCenter.latitude !== 0 || newCenter.longitude !== 0) && (
                      <div className="rounded-lg bg-green-50 p-3 text-sm">
                        <div className="font-medium text-green-900">Ubicación establecida</div>
                        <div className="mt-1 text-green-700">
                          Lat: {newCenter.latitude.toFixed(6)}, Lon: {newCenter.longitude.toFixed(6)}
                        </div>
                      </div>
                    )}
                  </TabsContent>
                </Tabs>

                <div className="space-y-2">
                  <Label>Días de Trabajo</Label>
                  <div className="grid grid-cols-2 gap-2">
                    {DAYS_OF_WEEK.map((day) => (
                      <div key={day.value} className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          id={`day-${day.value}`}
                          checked={newCenter.working_days.includes(day.value)}
                          onChange={() => toggleDay(day.value)}
                          className="h-4 w-4 rounded border-gray-300"
                        />
                        <Label htmlFor={`day-${day.value}`} className="cursor-pointer font-normal">
                          {day.label}
                        </Label>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>Tipo de Turno</Label>
                  <RadioGroup
                    value={newCenter.shift_type}
                    onValueChange={(value: "single" | "split") => setNewCenter({ ...newCenter, shift_type: value })}
                  >
                    <div className="flex items-center space-x-2">
                      <RadioGroupItem value="single" id="single" />
                      <Label htmlFor="single" className="cursor-pointer font-normal">
                        Turno Continuo (1 horario)
                      </Label>
                    </div>
                    <div className="flex items-center space-x-2">
                      <RadioGroupItem value="split" id="split" />
                      <Label htmlFor="split" className="cursor-pointer font-normal">
                        Turno Partido (2 horarios)
                      </Label>
                    </div>
                  </RadioGroup>
                </div>

                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="morning_start">
                        {newCenter.shift_type === "single" ? "Hora de Inicio" : "Mañana - Inicio"}
                      </Label>
                      <Input
                        id="morning_start"
                        type="time"
                        value={newCenter.morning_start}
                        onChange={(e) => setNewCenter({ ...newCenter, morning_start: e.target.value })}
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="morning_end">
                        {newCenter.shift_type === "single" ? "Hora de Fin" : "Mañana - Fin"}
                      </Label>
                      <Input
                        id="morning_end"
                        type="time"
                        value={newCenter.morning_end}
                        onChange={(e) => setNewCenter({ ...newCenter, morning_end: e.target.value })}
                        required
                      />
                    </div>
                  </div>

                  {newCenter.shift_type === "split" && (
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="afternoon_start">Tarde - Inicio</Label>
                        <Input
                          id="afternoon_start"
                          type="time"
                          value={newCenter.afternoon_start}
                          onChange={(e) => setNewCenter({ ...newCenter, afternoon_start: e.target.value })}
                          required
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="afternoon_end">Tarde - Fin</Label>
                        <Input
                          id="afternoon_end"
                          type="time"
                          value={newCenter.afternoon_end}
                          onChange={(e) => setNewCenter({ ...newCenter, afternoon_end: e.target.value })}
                          required
                        />
                      </div>
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="max_distance">Distancia Máxima Permitida (metros)</Label>
                  <Input
                    id="max_distance"
                    type="number"
                    min="10"
                    max="1000"
                    value={newCenter.max_distance_meters}
                    onChange={(e) =>
                      setNewCenter({ ...newCenter, max_distance_meters: Number.parseInt(e.target.value) })
                    }
                    required
                  />
                  <p className="text-xs text-muted-foreground">
                    Los empleados deben estar dentro de esta distancia para poder fichar
                  </p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="max_daily_hours">Horas Máximas por Día</Label>
                  <Input
                    id="max_daily_hours"
                    type="number"
                    min="1"
                    max="24"
                    step="0.5"
                    value={newCenter.max_daily_hours}
                    onChange={(e) => setNewCenter({ ...newCenter, max_daily_hours: Number.parseFloat(e.target.value) })}
                    required
                  />
                  <p className="text-xs text-muted-foreground">
                    Máximo de horas que un empleado puede fichar por día en este centro
                  </p>
                </div>

                {error && <div className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{error}</div>}

                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" onClick={() => setIsAddDialogOpen(false)}>
                    Cancelar
                  </Button>
                  <Button type="submit" disabled={isLoading} className="bg-green-600 hover:bg-green-700">
                    {isLoading ? "Creando..." : "Crear Centro"}
                  </Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          {workCenters.length === 0 ? (
            <div className="rounded-lg border-2 border-dashed p-8 text-center">
              <MapPin className="mx-auto h-12 w-12 text-muted-foreground" />
              <h3 className="mt-4 font-semibold">No hay centros de trabajo</h3>
              <p className="mt-2 text-sm text-muted-foreground">
                Agrega tu primer centro de trabajo para que los empleados puedan fichar
              </p>
            </div>
          ) : (
            workCenters.map((center) => {
              console.log("[v0] Renderizando centro:", center.name, "ID:", center.id)

              return (
                <div
                  key={center.id}
                  className={`flex items-start justify-between rounded-lg border p-4 transition-colors ${
                    center.is_active ? "bg-card hover:bg-accent/50" : "bg-muted/50"
                  }`}
                >
                  <div className="flex items-start gap-4">
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-green-100">
                      <MapPin className="h-6 w-6 text-green-600" />
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <div className="font-semibold">{center.name}</div>
                        {!center.is_active && (
                          <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium">Inactivo</span>
                        )}
                      </div>
                      <div className="mt-1 text-sm text-muted-foreground">{center.address}</div>
                      <div className="mt-2 flex flex-wrap gap-3 text-xs">
                        <div className="flex items-center gap-1">
                          <Clock className="h-3 w-3 text-orange-600" />
                          <span className="text-muted-foreground">{formatSchedule(center)}</span>
                        </div>
                        <div className="flex items-center gap-1">
                          <Navigation className="h-3 w-3 text-green-600" />
                          <span className="text-muted-foreground">Radio: {center.max_distance_meters}m</span>
                        </div>
                      </div>
                      <div className="mt-1 text-xs text-muted-foreground">{formatDays(center.working_days)}</div>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    {console.log("[v0] Renderizando botón de editar para:", center.name)}

                    <Dialog
                      open={isEditDialogOpen && editingCenter?.id === center.id}
                      onOpenChange={setIsEditDialogOpen}
                    >
                      <DialogTrigger asChild>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            console.log("[v0] Botón de editar clickeado para:", center.name)
                            setEditingCenter(center)
                            setIsEditDialogOpen(true)
                          }}
                          className="gap-2 border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100 hover:text-blue-800"
                        >
                          <Edit className="h-4 w-4" />
                          <span>Editar</span>
                        </Button>
                      </DialogTrigger>
                      <DialogContent className="max-w-2xl">
                        <DialogHeader>
                          <DialogTitle>Editar Centro de Trabajo</DialogTitle>
                          <DialogDescription>Actualiza los datos del centro</DialogDescription>
                        </DialogHeader>
                        {editingCenter && (
                          <form onSubmit={handleEditCenter} className="space-y-4">
                            <div className="space-y-2">
                              <Label htmlFor="edit-name">Nombre del Centro</Label>
                              <Input
                                id="edit-name"
                                value={editingCenter.name}
                                onChange={(e) => setEditingCenter({ ...editingCenter, name: e.target.value })}
                                required
                              />
                            </div>

                            <div className="space-y-2">
                              <Label htmlFor="edit-address">Dirección</Label>
                              <Input
                                id="edit-address"
                                value={editingCenter.address}
                                onChange={(e) => setEditingCenter({ ...editingCenter, address: e.target.value })}
                                required
                              />
                            </div>

                            <div className="space-y-2">
                              <Label>Días de Trabajo</Label>
                              <div className="grid grid-cols-2 gap-2">
                                {DAYS_OF_WEEK.map((day) => (
                                  <div key={day.value} className="flex items-center gap-2">
                                    <input
                                      type="checkbox"
                                      id={`edit-day-${day.value}`}
                                      checked={editingCenter.working_days.includes(day.value)}
                                      onChange={() =>
                                        setEditingCenter((prev) => ({
                                          ...prev,
                                          working_days: prev.working_days.includes(day.value)
                                            ? prev.working_days.filter((d) => d !== day.value)
                                            : [...prev.working_days, day.value],
                                        }))
                                      }
                                      className="h-4 w-4 rounded border-gray-300"
                                    />
                                    <Label htmlFor={`edit-day-${day.value}`} className="cursor-pointer font-normal">
                                      {day.label}
                                    </Label>
                                  </div>
                                ))}
                              </div>
                            </div>

                            <div className="space-y-2">
                              <Label>Tipo de Turno</Label>
                              <RadioGroup
                                value={editingCenter.shift_type}
                                onValueChange={(value: "single" | "split") =>
                                  setEditingCenter({ ...editingCenter, shift_type: value })
                                }
                              >
                                <div className="flex items-center space-x-2">
                                  <RadioGroupItem value="single" id="edit-single" />
                                  <Label htmlFor="edit-single" className="cursor-pointer font-normal">
                                    Turno Continuo (1 horario)
                                  </Label>
                                </div>
                                <div className="flex items-center space-x-2">
                                  <RadioGroupItem value="split" id="edit-split" />
                                  <Label htmlFor="edit-split" className="cursor-pointer font-normal">
                                    Turno Partido (2 horarios)
                                  </Label>
                                </div>
                              </RadioGroup>
                            </div>

                            <div className="space-y-3">
                              <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                  <Label htmlFor="edit-morning_start">
                                    {editingCenter.shift_type === "single" ? "Hora de Inicio" : "Mañana - Inicio"}
                                  </Label>
                                  <Input
                                    id="edit-morning_start"
                                    type="time"
                                    value={editingCenter.morning_start}
                                    onChange={(e) =>
                                      setEditingCenter({ ...editingCenter, morning_start: e.target.value })
                                    }
                                    required
                                  />
                                </div>
                                <div className="space-y-2">
                                  <Label htmlFor="edit-morning_end">
                                    {editingCenter.shift_type === "single" ? "Hora de Fin" : "Mañana - Fin"}
                                  </Label>
                                  <Input
                                    id="edit-morning_end"
                                    type="time"
                                    value={editingCenter.morning_end}
                                    onChange={(e) =>
                                      setEditingCenter({ ...editingCenter, morning_end: e.target.value })
                                    }
                                    required
                                  />
                                </div>
                              </div>

                              {editingCenter.shift_type === "split" && (
                                <div className="grid grid-cols-2 gap-4">
                                  <div className="space-y-2">
                                    <Label htmlFor="edit-afternoon_start">Tarde - Inicio</Label>
                                    <Input
                                      id="edit-afternoon_start"
                                      type="time"
                                      value={editingCenter.afternoon_start}
                                      onChange={(e) =>
                                        setEditingCenter({ ...editingCenter, afternoon_start: e.target.value })
                                      }
                                      required
                                    />
                                  </div>
                                  <div className="space-y-2">
                                    <Label htmlFor="edit-afternoon_end">Tarde - Fin</Label>
                                    <Input
                                      id="edit-afternoon_end"
                                      type="time"
                                      value={editingCenter.afternoon_end}
                                      onChange={(e) =>
                                        setEditingCenter({ ...editingCenter, afternoon_end: e.target.value })
                                      }
                                      required
                                    />
                                  </div>
                                </div>
                              )}
                            </div>

                            <div className="space-y-2">
                              <Label htmlFor="edit-max_distance">Distancia Máxima Permitida (metros)</Label>
                              <Input
                                id="edit-max_distance"
                                type="number"
                                min="10"
                                max="1000"
                                value={editingCenter.max_distance_meters}
                                onChange={(e) =>
                                  setEditingCenter({
                                    ...editingCenter,
                                    max_distance_meters: Number.parseInt(e.target.value),
                                  })
                                }
                                required
                              />
                            </div>

                            <div className="space-y-2">
                              <Label htmlFor="edit-max_daily_hours">Horas Máximas por Día</Label>
                              <Input
                                id="edit-max_daily_hours"
                                type="number"
                                min="1"
                                max="24"
                                step="0.5"
                                value={editingCenter.max_daily_hours}
                                onChange={(e) =>
                                  setEditingCenter({
                                    ...editingCenter,
                                    max_daily_hours: Number.parseFloat(e.target.value),
                                  })
                                }
                                required
                              />
                            </div>

                            <div className="flex items-center gap-2">
                              <input
                                type="checkbox"
                                id="edit-is_active"
                                checked={editingCenter.is_active}
                                onChange={(e) => setEditingCenter({ ...editingCenter, is_active: e.target.checked })}
                                className="h-4 w-4 rounded border-gray-300"
                              />
                              <Label htmlFor="edit-is_active" className="cursor-pointer">
                                Centro activo
                              </Label>
                            </div>

                            {error && (
                              <div className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{error}</div>
                            )}

                            <div className="flex justify-end gap-2">
                              <Button
                                type="button"
                                variant="outline"
                                onClick={() => {
                                  setIsEditDialogOpen(false)
                                  setEditingCenter(null)
                                }}
                              >
                                Cancelar
                              </Button>
                              <Button type="submit" disabled={isLoading} className="bg-green-600 hover:bg-green-700">
                                {isLoading ? "Guardando..." : "Guardar Cambios"}
                              </Button>
                            </div>
                          </form>
                        )}
                      </DialogContent>
                    </Dialog>
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button
                          variant="outline"
                          size="sm"
                          className="gap-2 text-destructive hover:bg-destructive/10 bg-transparent"
                        >
                          <Trash2 className="h-4 w-4" />
                          <span className="hidden sm:inline">Eliminar</span>
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>¿Eliminar centro de trabajo?</AlertDialogTitle>
                          <AlertDialogDescription>
                            Esta acción no se puede deshacer. Los registros existentes mantendrán la referencia al
                            centro eliminado.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Cancelar</AlertDialogCancel>
                          <AlertDialogAction
                            onClick={() => handleDeleteCenter(center.id)}
                            className="bg-destructive hover:bg-destructive/90"
                          >
                            Eliminar
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </div>
                </div>
              )
            })
          )}
        </div>
      </CardContent>
    </Card>
  )
}
