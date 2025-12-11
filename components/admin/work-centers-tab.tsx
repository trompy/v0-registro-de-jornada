"use client"

import type React from "react"
import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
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
import { MapPin, Plus, Trash2, Edit, Clock, Navigation, ArrowLeft, Map, List } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { useRouter } from "next/navigation"
import { Capacitor } from "@capacitor/core"
import { LocationMap } from "@/components/location-map"
import { LocationMapMaplibre } from "@/components/location-map-maplibre"
import { WorkCentersMap } from "@/components/admin/work-centers-map"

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
  const [activeTab, setActiveTab] = useState<"list" | "add" | "location">("list")
  const [localWorkCenters, setLocalWorkCenters] = useState<WorkCenter[]>(workCenters)
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false)
  const [editingCenter, setEditingCenter] = useState<WorkCenter | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isGeocodingAddress, setIsGeocodingAddress] = useState(false)
  const [viewMode, setViewMode] = useState<"list" | "map">("list")
  const locationMethod = "map" // This is now controlled by the activeTab state, so this is unused.
  const router = useRouter()

  useEffect(() => {
    setLocalWorkCenters(workCenters)
  }, [workCenters])

  const [formData, setFormData] = useState({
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
    is_active: true,
  })

  const resetForm = () => {
    setFormData({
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
      is_active: true,
    })
  }

  const toggleDay = (day: string) => {
    setFormData((prev) => ({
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
    if (!formData.address) {
      setError("Por favor, introduce una dirección")
      return
    }

    const result = await geocodeAddress(formData.address)
    if (result) {
      setFormData({
        ...formData,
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

          setFormData((prev) => ({
            ...prev,
            latitude,
            longitude,
            address,
          }))
        } catch {
          setFormData((prev) => ({
            ...prev,
            latitude,
            longitude,
            address: `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`,
          }))
        }
        setIsLoading(false)
      },
      (error) => {
        setError(`Error al obtener ubicación: ${error.message}`)
        setIsLoading(false)
      },
    )
  }

  const handleMapLocationSelect = async (lat: number, lng: number, address?: string) => {
    console.log("[v0] Ubicación seleccionada en mapa:", { lat, lng })

    if (address) {
      setFormData((prev) => ({
        ...prev,
        latitude: lat,
        longitude: lng,
        address,
      }))
      return
    }

    // Obtener dirección desde coordenadas (reverse geocoding)
    try {
      const response = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`)
      const data = await response.json()
      const fetchedAddress = data.display_name || `${lat.toFixed(6)}, ${lng.toFixed(6)}`

      setFormData((prev) => ({
        ...prev,
        latitude: lat,
        longitude: lng,
        address: fetchedAddress,
      }))
    } catch (err) {
      console.error("[v0] Error al obtener dirección:", err)
      setFormData((prev) => ({
        ...prev,
        latitude: lat,
        longitude: lng,
        address: `${lat.toFixed(6)}, ${lng.toFixed(6)}`,
      }))
    }
  }

  const handleEditMapLocationSelect = async (lat: number, lng: number, address?: string) => {
    if (!editingCenter) return
    console.log("[v0] Ubicación editada en mapa:", { lat, lng })

    if (address) {
      setEditingCenter((prev) =>
        prev
          ? {
              ...prev,
              latitude: lat,
              longitude: lng,
              address,
            }
          : null,
      )
      return
    }

    try {
      const response = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`)
      const data = await response.json()
      const fetchedAddress = data.display_name || `${lat.toFixed(6)}, ${lng.toFixed(6)}`

      setEditingCenter((prev) =>
        prev
          ? {
              ...prev,
              latitude: lat,
              longitude: lng,
              address: fetchedAddress,
            }
          : null,
      )
    } catch (err) {
      console.error("[v0] Error al obtener dirección (edit):", err)
      setEditingCenter((prev) =>
        prev
          ? {
              ...prev,
              latitude: lat,
              longitude: lng,
              address: `${lat.toFixed(6)}, ${lng.toFixed(6)}`,
            }
          : null,
      )
    }
  }

  const handleAddCenter = async (e: React.FormEvent) => {
    e.preventDefault()

    console.log("[v0] Iniciando creación de centro de trabajo", formData)

    if (!formData.name.trim()) {
      setError("Por favor, introduce un nombre para el centro de trabajo")
      return
    }

    if (formData.latitude === 0 && formData.longitude === 0) {
      setError("Por favor, establece una ubicación usando el mapa o la dirección")
      return
    }

    if (formData.working_days.length === 0) {
      setError("Por favor, selecciona al menos un día de trabajo")
      return
    }

    setIsLoading(true)
    setError(null)

    try {
      const supabase = createClient()

      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser()

      if (authError || !user) {
        console.error("[v0] Error de autenticación:", authError)
        throw new Error("Usuario no autenticado")
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("company_id, role")
        .eq("id", user.id)
        .single()

      if (profileError || !profile) {
        console.error("[v0] Error al obtener perfil:", profileError)
        throw new Error("No se pudo obtener el perfil del usuario")
      }

      if (!profile.company_id) {
        console.error("[v0] Perfil sin company_id:", profile)
        throw new Error("Tu perfil no está asociado a ninguna empresa. Contacta al administrador.")
      }

      if (profile.role !== "admin") {
        throw new Error("Solo los administradores pueden crear centros de trabajo")
      }

      console.log("[v0] Usuario autenticado:", { userId: user.id, companyId: profile.company_id, role: profile.role })

      const centerData: any = {
        name: formData.name.trim(),
        address: formData.address.trim() || `GPS: ${formData.latitude.toFixed(6)}, ${formData.longitude.toFixed(6)}`,
        latitude: formData.latitude,
        longitude: formData.longitude,
        working_days: formData.working_days,
        shift_type: formData.shift_type,
        morning_start: formData.morning_start,
        morning_end: formData.morning_end,
        max_distance_meters: formData.max_distance_meters,
        max_daily_hours: formData.max_daily_hours,
        is_active: true,
        company_id: profile.company_id,
        created_by: user.id,
      }

      // Solo agregar horarios de tarde si es turno partido
      if (formData.shift_type === "split") {
        centerData.afternoon_start = formData.afternoon_start
        centerData.afternoon_end = formData.afternoon_end
      } else {
        centerData.afternoon_start = null
        centerData.afternoon_end = null
      }

      console.log("[v0] Datos a insertar:", centerData)

      const { data, error: insertError } = await supabase.from("work_centers").insert(centerData).select().single()

      if (insertError) {
        console.error("[v0] Error detallado de Supabase:", {
          message: insertError.message,
          details: insertError.details,
          hint: insertError.hint,
          code: insertError.code,
        })

        // Mensajes de error más específicos
        if (insertError.code === "42501") {
          throw new Error("No tienes permisos para crear centros de trabajo. Verifica que eres administrador.")
        } else if (insertError.code === "23502") {
          throw new Error(`Falta un campo requerido: ${insertError.message}`)
        } else if (insertError.code === "23503") {
          throw new Error("Error de referencia: verifica que tu perfil está correctamente configurado")
        } else {
          throw new Error(`Error de base de datos: ${insertError.message}`)
        }
      }

      console.log("[v0] Centro creado exitosamente:", data)

      if (data) {
        setLocalWorkCenters((prev) => [...prev, data as WorkCenter])
      }

      // Reset form
      setActiveTab("list")
      resetForm()
      setError(null)
      router.refresh()

      alert("✅ Centro de trabajo creado exitosamente")
    } catch (err) {
      console.error("[v0] Error al crear centro:", err)
      const errorMessage = err instanceof Error ? err.message : "Error desconocido al crear centro de trabajo"
      setError(errorMessage)
      alert(`❌ ${errorMessage}`)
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
        .single() // Added .single() to get object instead of array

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

      if (data) {
        setLocalWorkCenters((prev) => prev.map((center) => (center.id === data.id ? (data as WorkCenter) : center)))
      }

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

      setLocalWorkCenters((prev) => prev.filter((center) => center.id !== centerId))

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
    cantidadCentros: localWorkCenters.length, // Log local state length
    centros: localWorkCenters.map((c) => ({ id: c.id, name: c.name, is_active: c.is_active })), // Log local state
  })

  return (
    <div className="space-y-4">
      {/* Header with actions */}
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Centros de Trabajo</h2>
          <p className="text-muted-foreground text-sm">Gestiona las ubicaciones donde los empleados pueden fichar</p>
        </div>
        {activeTab === "list" && (
          <div className="flex flex-wrap gap-2">
            <div className="flex gap-1 border rounded-lg p-1 bg-muted">
              <Button
                onClick={() => setViewMode("list")}
                variant={viewMode === "list" ? "default" : "ghost"}
                size="sm"
                className="gap-1 sm:gap-2"
              >
                <List className="h-4 w-4" />
                <span className="hidden sm:inline">Lista</span>
              </Button>
              <Button
                onClick={() => setViewMode("map")}
                variant={viewMode === "map" ? "default" : "ghost"}
                size="sm"
                className="gap-1 sm:gap-2"
              >
                <Map className="h-4 w-4" />
                <span className="hidden sm:inline">Mapa</span>
              </Button>
            </div>
            <Button
              onClick={() => {
                resetForm()
                setActiveTab("location")
              }}
              variant="outline"
              size="sm"
              className="gap-1 sm:gap-2"
            >
              <MapPin className="h-4 w-4" />
              <span className="hidden sm:inline">Por Ubicación</span>
              <span className="sm:hidden">Ubicación</span>
            </Button>
            <Button
              onClick={() => {
                resetForm()
                setActiveTab("add")
              }}
              size="sm"
              className="gap-1 sm:gap-2 bg-green-600 hover:bg-green-700"
            >
              <Plus className="h-4 w-4" />
              <span className="hidden sm:inline">Nuevo Centro</span>
              <span className="sm:hidden">Nuevo</span>
            </Button>
          </div>
        )}
      </div>

      {/* LIST/MAP VIEW */}
      {activeTab === "list" && (
        <>
          {viewMode === "map" ? (
            <div 
              className="h-[400px] w-full" 
              style={{ 
                minHeight: '400px',
                height: '400px',
                maxHeight: '400px',
                position: 'relative',
                overflow: 'hidden'
              }}
            >
              <WorkCentersMap
                key={`work-centers-map-${viewMode}-${localWorkCenters.length}`}
                workCenters={localWorkCenters}
                onCenterClick={(center) => {
                  setEditingCenter(center)
                  setIsEditDialogOpen(true)
                }}
              />
            </div>
          ) : (
            <Card>
              <CardContent className="p-6">
                <div className="space-y-3">
                  {localWorkCenters.length === 0 ? ( // Use localWorkCenters instead of workCenters
                <div className="rounded-lg border-2 border-dashed p-8 text-center">
                  <MapPin className="mx-auto h-12 w-12 text-muted-foreground" />
                  <h3 className="mt-4 font-semibold">No hay centros de trabajo</h3>
                  <p className="mt-2 text-sm text-muted-foreground">
                    Agrega tu primer centro de trabajo para que los empleados puedan fichar
                  </p>
                </div>
              ) : (
                localWorkCenters.map(
                  (
                    center, // Use localWorkCenters instead of workCenters
                  ) => (
                    <div
                      key={center.id}
                      className={`flex flex-col sm:flex-row items-start sm:justify-between gap-3 rounded-lg border p-3 sm:p-4 transition-colors ${
                        center.is_active ? "bg-card hover:bg-accent/50" : "bg-muted/50"
                      }`}
                    >
                      <div className="flex items-start gap-3 flex-1 min-w-0">
                        <div className="flex h-10 w-10 sm:h-12 sm:w-12 items-center justify-center rounded-xl bg-green-100 flex-shrink-0">
                          <MapPin className="h-5 w-5 sm:h-6 sm:w-6 text-green-600" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <div className="font-semibold text-sm sm:text-base">{center.name}</div>
                            {!center.is_active && (
                              <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium">Inactivo</span>
                            )}
                          </div>
                          <div className="mt-1 text-xs sm:text-sm text-muted-foreground line-clamp-2">{center.address}</div>
                          <div className="mt-2 flex flex-wrap gap-2 sm:gap-3 text-xs">
                            <div className="flex items-center gap-1">
                              <Clock className="h-3 w-3 text-orange-600 flex-shrink-0" />
                              <span className="text-muted-foreground truncate">{formatSchedule(center)}</span>
                            </div>
                            <div className="flex items-center gap-1">
                              <Navigation className="h-3 w-3 text-green-600 flex-shrink-0" />
                              <span className="text-muted-foreground">Radio: {center.max_distance_meters}m</span>
                            </div>
                          </div>
                          <div className="mt-1 text-xs text-muted-foreground line-clamp-1">{formatDays(center.working_days)}</div>
                        </div>
                      </div>
                      <div className="flex gap-2 w-full sm:w-auto justify-end sm:justify-start">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setEditingCenter(center)
                            setIsEditDialogOpen(true)
                          }}
                          className="gap-1 sm:gap-2 border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100 hover:text-blue-800 flex-1 sm:flex-initial"
                        >
                          <Edit className="h-4 w-4" />
                          <span className="text-xs sm:text-sm">Editar</span>
                        </Button>

                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button
                              variant="outline"
                              size="sm"
                              className="gap-1 sm:gap-2 text-destructive hover:bg-destructive/10 bg-transparent flex-1 sm:flex-initial"
                            >
                              <Trash2 className="h-4 w-4" />
                              <span className="hidden sm:inline text-xs sm:text-sm">Eliminar</span>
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
                  ),
                )
                  )}
                </div>
              </CardContent>
            </Card>
          )}
        </>
      )}

      {/* ADD FORM TAB */}
      {activeTab === "add" && (
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Button variant="ghost" size="icon" onClick={() => setActiveTab("list")}>
                <ArrowLeft className="h-4 w-4" />
              </Button>
              <CardTitle>Agregar Nuevo Centro</CardTitle>
            </div>
            <CardDescription>Completa los detalles del centro de trabajo</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleAddCenter} className="space-y-6">
              <div className="space-y-2">
                <Label htmlFor="name">Nombre del Centro</Label>
                <Input
                  id="name"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="Ej: Oficina Central, Almacén Norte..."
                  required
                />
              </div>

              {/* Location Summary in Add Form */}
              <div className="rounded-lg border p-4 space-y-3">
                <div className="flex justify-between items-start">
                  <div>
                    <Label>Ubicación</Label>
                    <p className="text-sm text-muted-foreground mt-1">{formData.address || "No seleccionada"}</p>
                  </div>
                  <Button type="button" variant="outline" size="sm" onClick={() => setActiveTab("location")}>
                    <MapPin className="h-4 w-4 mr-2" />
                    Cambiar
                  </Button>
                </div>
                {formData.latitude !== 0 && (
                  <div className="text-xs text-muted-foreground font-mono">
                    {formData.latitude.toFixed(6)}, {formData.longitude.toFixed(6)}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <Label>Días de Trabajo</Label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {DAYS_OF_WEEK.map((day) => (
                    <div key={day.value} className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        id={`day-${day.value}`}
                        checked={formData.working_days.includes(day.value)}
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
                  value={formData.shift_type}
                  onValueChange={(value: "single" | "split") => setFormData({ ...formData, shift_type: value })}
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
                      {formData.shift_type === "single" ? "Hora de Inicio" : "Mañana - Inicio"}
                    </Label>
                    <Input
                      id="morning_start"
                      type="time"
                      value={formData.morning_start}
                      onChange={(e) => setFormData({ ...formData, morning_start: e.target.value })}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="morning_end">
                      {formData.shift_type === "single" ? "Hora de Fin" : "Mañana - Fin"}
                    </Label>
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
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="afternoon_start">Tarde - Inicio</Label>
                      <Input
                        id="afternoon_start"
                        type="time"
                        value={formData.afternoon_start}
                        onChange={(e) => setFormData({ ...formData, afternoon_start: e.target.value })}
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="afternoon_end">Tarde - Fin</Label>
                      <Input
                        id="afternoon_end"
                        type="time"
                        value={formData.afternoon_end}
                        onChange={(e) => setFormData({ ...formData, afternoon_end: e.target.value })}
                        required
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="max_distance">Distancia Máxima (metros)</Label>
                  <Input
                    id="max_distance"
                    type="number"
                    min="10"
                    max="1000"
                    value={formData.max_distance_meters}
                    onChange={(e) => setFormData({ ...formData, max_distance_meters: Number.parseInt(e.target.value) })}
                    required
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="max_daily_hours">Horas Máximas/Día</Label>
                  <Input
                    id="max_daily_hours"
                    type="number"
                    min="1"
                    max="24"
                    step="0.5"
                    value={formData.max_daily_hours}
                    onChange={(e) => setFormData({ ...formData, max_daily_hours: Number.parseFloat(e.target.value) })}
                    required
                  />
                </div>
              </div>

              {error && <div className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{error}</div>}

              <div className="flex justify-end gap-2 pt-4">
                <Button type="button" variant="outline" onClick={() => setActiveTab("list")}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={isLoading} className="bg-green-600 hover:bg-green-700">
                  {isLoading ? "Creando..." : "Crear Centro"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* LOCATION MAP TAB */}
      {activeTab === "location" && (
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Button variant="ghost" size="icon" onClick={() => setActiveTab("list")}>
                <ArrowLeft className="h-4 w-4" />
              </Button>
              <CardTitle>Seleccionar Ubicación</CardTitle>
            </div>
            <CardDescription>
              Busca la dirección o mueve el marcador en el mapa para ubicar el centro de trabajo
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Mapa con contenedor de altura fija - Usando Google Maps para Android */}
            <div 
              className="h-[400px] w-full" 
              style={{ 
                minHeight: '400px',
                height: '400px',
                maxHeight: '400px',
                position: 'relative',
                overflow: 'hidden'
              }}
            >
              {Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android' ? (
                <LocationMapMaplibre
                  key={`location-map-maplibre-add-${activeTab}`}
                  onLocationSelect={handleMapLocationSelect}
                  initialLat={formData.latitude || undefined}
                  initialLng={formData.longitude || undefined}
                />
              ) : (
                <LocationMap
                  key={`location-map-add-${activeTab}`}
                  onLocationSelect={handleMapLocationSelect}
                  initialLat={formData.latitude || undefined}
                  initialLng={formData.longitude || undefined}
                />
              )}
            </div>

            {/* Información de ubicación seleccionada */}
            {formData.latitude !== 0 && formData.longitude !== 0 ? (
              <div className="p-4 bg-green-50 border-2 border-green-200 rounded-lg space-y-4">
                <div className="flex items-start gap-3">
                  <MapPin className="h-5 w-5 text-green-600 flex-shrink-0 mt-0.5" />
                  <div className="flex-1 min-w-0">
                    <Label className="text-base font-semibold text-green-900">Dirección Seleccionada</Label>
                    <p className="text-sm text-green-800 mt-1 font-medium">{formData.address || "Ubicación seleccionada"}</p>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4 pt-2 border-t border-green-200">
                  <div>
                    <Label className="text-xs text-green-700">Latitud</Label>
                    <p className="text-sm font-mono mt-1 text-green-900">{formData.latitude.toFixed(6)}</p>
                  </div>
                  <div>
                    <Label className="text-xs text-green-700">Longitud</Label>
                    <p className="text-sm font-mono mt-1 text-green-900">{formData.longitude.toFixed(6)}</p>
                  </div>
                </div>
                <Button 
                  className="w-full bg-green-600 hover:bg-green-700 text-white font-semibold py-6 text-lg" 
                  onClick={() => setActiveTab("add")}
                  size="lg"
                >
                  ✓ Continuar con esta ubicación
                </Button>
              </div>
            ) : (
              <div className="p-4 bg-muted rounded-lg text-center">
                <p className="text-sm text-muted-foreground">
                  Selecciona una ubicación en el mapa haciendo clic o arrastrando el marcador
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Edit Dialog moved outside the loop */}
      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Editar Centro de Trabajo</DialogTitle>
            <DialogDescription>Actualiza los datos y la ubicación del centro</DialogDescription>
          </DialogHeader>
          {editingCenter && (
            <form onSubmit={handleEditCenter} className="space-y-6">
              <div className="space-y-2">
                <Label htmlFor="edit-name">Nombre del Centro</Label>
                <Input
                  id="edit-name"
                  value={editingCenter.name}
                  onChange={(e) => setEditingCenter({ ...editingCenter, name: e.target.value })}
                  required
                />
              </div>

              {/* Location Map for Editing */}
              <div className="space-y-2">
                <Label>Ubicación</Label>
                <div 
                  className="rounded-lg border p-1" 
                  style={{ 
                    height: '400px',
                    minHeight: '400px',
                    maxHeight: '400px',
                    position: 'relative',
                    overflow: 'hidden'
                  }}
                >
                  {Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android' ? (
                    <LocationMapMaplibre
                      key={`edit-map-maplibre-${editingCenter.id}-${isEditDialogOpen}`}
                      initialLat={editingCenter.latitude}
                      initialLng={editingCenter.longitude}
                      onLocationSelect={handleEditMapLocationSelect}
                    />
                  ) : (
                    <LocationMap
                      key={`edit-map-${editingCenter.id}-${isEditDialogOpen}`}
                      initialLat={editingCenter.latitude}
                      initialLng={editingCenter.longitude}
                      onLocationSelect={handleEditMapLocationSelect}
                    />
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground mt-1">
                  <div>Lat: {editingCenter.latitude.toFixed(6)}</div>
                  <div>Lng: {editingCenter.longitude.toFixed(6)}</div>
                </div>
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
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {DAYS_OF_WEEK.map((day) => (
                    <div key={day.value} className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        id={`edit-day-${day.value}`}
                        checked={editingCenter.working_days.includes(day.value)}
                        onChange={() =>
                          setEditingCenter((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  working_days: prev.working_days.includes(day.value)
                                    ? prev.working_days.filter((d) => d !== day.value)
                                    : [...prev.working_days, day.value],
                                }
                              : null,
                          )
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
                      onChange={(e) => setEditingCenter({ ...editingCenter, morning_start: e.target.value })}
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
                      onChange={(e) => setEditingCenter({ ...editingCenter, morning_end: e.target.value })}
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
                        value={editingCenter.afternoon_start || ""}
                        onChange={(e) => setEditingCenter({ ...editingCenter, afternoon_start: e.target.value })}
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="edit-afternoon_end">Tarde - Fin</Label>
                      <Input
                        id="edit-afternoon_end"
                        type="time"
                        value={editingCenter.afternoon_end || ""}
                        onChange={(e) => setEditingCenter({ ...editingCenter, afternoon_end: e.target.value })}
                        required
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="edit-max_distance">Distancia Máxima (m)</Label>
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
                  <Label htmlFor="edit-max_daily_hours">Horas Máximas/Día</Label>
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

              {error && <div className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{error}</div>}

              <div className="flex justify-end gap-2 pt-4">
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
    </div>
  )
}
