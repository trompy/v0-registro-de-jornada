"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Clock, MapPin, LogIn, LogOutIcon, Loader2, AlertCircle, CheckCircle2 } from 'lucide-react'
import { createClient } from "@/lib/supabase/client"
import { toast } from "sonner"
import { Capacitor } from "@capacitor/core"

interface ClockInOutCardProps {
  activeRecord: any
  userId: string
  onClockChange: () => void
}

export function ClockInOutCard({ activeRecord, userId, onClockChange }: ClockInOutCardProps) {
  const [loading, setLoading] = useState(false)
  const [currentTime, setCurrentTime] = useState(new Date())
  const [locationError, setLocationError] = useState<string | null>(null)
  const [validationStatus, setValidationStatus] = useState<{
    distance: boolean
    schedule: boolean
    message: string
  } | null>(null)
  const [workCenter, setWorkCenter] = useState<any>(null)

  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentTime(new Date())
    }, 1000)

    return () => clearInterval(interval)
  }, [])

  // Verificar horario y ubicación cuando se carga el componente
  useEffect(() => {
    if (!activeRecord && userId) {
      checkScheduleAndLocation()
    }
  }, [activeRecord, userId])

  const checkScheduleAndLocation = async () => {
    try {
      const supabase = createClient()
      
      const { data: profile } = await supabase
        .from("profiles")
        .select("work_center_id, company_id")
        .eq("id", userId)
        .single()

      if (!profile || !profile.work_center_id) {
        setValidationStatus({
          distance: false,
          schedule: false,
          message: "No tienes un centro de trabajo asignado"
        })
        return
      }

      const { data: center } = await supabase
        .from("work_centers")
        .select("*")
        .eq("id", profile.work_center_id)
        .single()

      if (!center) {
        setValidationStatus({
          distance: false,
          schedule: false,
          message: "No se encontró el centro de trabajo"
        })
        return
      }

      setWorkCenter(center)

      // Obtener ubicación actual
      let position
      try {
        position = await getCurrentPosition()
      } catch (error) {
        setValidationStatus({
          distance: false,
          schedule: false,
          message: "No se pudo obtener la ubicación"
        })
        return
      }

      // Calcular distancia (simplificado - asumiendo que el centro tiene lat/lon)
      // En producción, usarías la función get_nearest_work_center
      const distance = center.latitude && center.longitude 
        ? calculateDistance(position.latitude, position.longitude, center.latitude, center.longitude)
        : 0

      const isWithinDistance = distance <= (center.max_distance_meters || 1000)

      // Validación de horario
      const now = new Date()
      const currentHour = now.getHours().toString().padStart(2, "0")
      const currentMinute = now.getMinutes().toString().padStart(2, "0")
      const currentTimeStr = `${currentHour}:${currentMinute}`

      // Función auxiliar para convertir HH:MM a minutos desde medianoche
      const timeToMinutes = (timeStr: string): number => {
        const [hours, minutes] = timeStr.split(":").map(Number)
        return hours * 60 + minutes
      }

      const currentMinutes = timeToMinutes(currentTimeStr)
      let isWithinSchedule = false

      if (center.shift_type === "single") {
        const startMinutes = timeToMinutes(center.morning_start)
        const endMinutes = timeToMinutes(center.morning_end)
        isWithinSchedule = currentMinutes >= startMinutes && currentMinutes <= endMinutes
      } else {
        // Turno partido
        const morningStartMinutes = timeToMinutes(center.morning_start)
        const morningEndMinutes = timeToMinutes(center.morning_end)
        const inMorningShift = currentMinutes >= morningStartMinutes && currentMinutes <= morningEndMinutes

        let inAfternoonShift = false
        if (center.afternoon_start && center.afternoon_end) {
          const afternoonStartMinutes = timeToMinutes(center.afternoon_start)
          const afternoonEndMinutes = timeToMinutes(center.afternoon_end)
          inAfternoonShift = currentMinutes >= afternoonStartMinutes && currentMinutes <= afternoonEndMinutes
        }

        isWithinSchedule = inMorningShift || inAfternoonShift
      }

      // Validar día laborable
      const dayNames = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"]
      const currentDay = dayNames[now.getDay()]
      const isWorkingDay = center.working_days?.includes(currentDay) ?? true

      if (!isWorkingDay) {
        setValidationStatus({
          distance: isWithinDistance,
          schedule: false,
          message: `Hoy no es un día laborable. Días permitidos: ${center.working_days?.join(", ") || "Todos"}`
        })
      } else if (!isWithinDistance) {
        setValidationStatus({
          distance: false,
          schedule: isWithinSchedule,
          message: `Estás a ${Math.round(distance)}m del centro. Debes estar dentro de ${center.max_distance_meters || 1000}m`
        })
      } else if (!isWithinSchedule) {
        const scheduleMsg = center.shift_type === "single"
          ? `${center.morning_start} - ${center.morning_end}`
          : `${center.morning_start}-${center.morning_end} y ${center.afternoon_start}-${center.afternoon_end}`
        setValidationStatus({
          distance: true,
          schedule: false,
          message: `Fuera del horario permitido. Hora actual: ${currentTimeStr}. Horario: ${scheduleMsg}`
        })
      } else {
        setValidationStatus({
          distance: true,
          schedule: true,
          message: `Puedes fichar. Estás a ${Math.round(distance)}m del centro`
        })
      }
    } catch (error) {
      console.error("Error verificando horario y ubicación:", error)
      setValidationStatus({
        distance: false,
        schedule: false,
        message: "Error al verificar condiciones de fichaje"
      })
    }
  }

  // Función auxiliar para calcular distancia (fórmula de Haversine)
  const calculateDistance = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
    const R = 6371000 // Radio de la Tierra en metros
    const dLat = (lat2 - lat1) * Math.PI / 180
    const dLon = (lon2 - lon1) * Math.PI / 180
    const a = 
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2)
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
    return R * c
  }

  const getCurrentPosition = async (): Promise<{ latitude: number; longitude: number }> => {
    try {
      if (Capacitor.isNativePlatform()) {
        const { Geolocation } = await import("@capacitor/geolocation")
        const position = await Geolocation.getCurrentPosition({
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 0,
        })
        return {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        }
      }
    } catch (capacitorError) {
      console.log("[v0] Capacitor Geolocation no disponible, usando API del navegador")
    }

    // Fallback a la API del navegador
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error("Geolocalización no disponible"))
        return
      }

      navigator.geolocation.getCurrentPosition(
        (position) => {
          resolve({
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
          })
        },
        (error) => reject(error),
        {
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 0,
        },
      )
    })
  }

  const handleClockIn = async () => {
    try {
      setLoading(true)
      setLocationError(null)

      // VALIDACIÓN ESTRICTA: Verificar horario antes de fichar
      if (!validationStatus?.schedule || !validationStatus?.distance) {
        toast.error("No puedes fichar ahora", {
          description: validationStatus?.message || "Verifica tu ubicación y el horario"
        })
        setLoading(false)
        return
      }

      const position = await getCurrentPosition()
      const supabase = createClient()

      const { data: profile } = await supabase
        .from("profiles")
        .select("work_center_id, company_id")
        .eq("id", userId)
        .single()

      if (!profile || !profile.work_center_id) {
        toast.error("No tienes un centro de trabajo asignado")
        return
      }

      const { data: workCenterData } = await supabase
        .from("work_centers")
        .select("*")
        .eq("id", profile.work_center_id)
        .single()

      if (!workCenterData) {
        toast.error("No se encontró el centro de trabajo")
        return
      }

      const now = new Date()
      const currentHour = now.getHours().toString().padStart(2, "0")
      const currentMinute = now.getMinutes().toString().padStart(2, "0")
      const currentTimeStr = `${currentHour}:${currentMinute}`

      // Función auxiliar para convertir HH:MM a minutos
      const timeToMinutes = (timeStr: string): number => {
        const [hours, minutes] = timeStr.split(":").map(Number)
        return hours * 60 + minutes
      }

      // Validación estricta de horario
      const currentMinutes = timeToMinutes(currentTimeStr)
      let isWithinSchedule = false

      if (workCenterData.shift_type === "single") {
        const startMinutes = timeToMinutes(workCenterData.morning_start)
        const endMinutes = timeToMinutes(workCenterData.morning_end)
        isWithinSchedule = currentMinutes >= startMinutes && currentMinutes <= endMinutes
      } else {
        const morningStartMinutes = timeToMinutes(workCenterData.morning_start)
        const morningEndMinutes = timeToMinutes(workCenterData.morning_end)
        const inMorningShift = currentMinutes >= morningStartMinutes && currentMinutes <= morningEndMinutes

        let inAfternoonShift = false
        if (workCenterData.afternoon_start && workCenterData.afternoon_end) {
          const afternoonStartMinutes = timeToMinutes(workCenterData.afternoon_start)
          const afternoonEndMinutes = timeToMinutes(workCenterData.afternoon_end)
          inAfternoonShift = currentMinutes >= afternoonStartMinutes && currentMinutes <= afternoonEndMinutes
        }

        isWithinSchedule = inMorningShift || inAfternoonShift
      }

      // VALIDACIÓN ESTRICTA: Si está fuera del horario, BLOQUEAR el fichaje
      if (!isWithinSchedule) {
        const scheduleMsg = workCenterData.shift_type === "single"
          ? `${workCenterData.morning_start} - ${workCenterData.morning_end}`
          : `${workCenterData.morning_start}-${workCenterData.morning_end} y ${workCenterData.afternoon_start}-${workCenterData.afternoon_end}`
        toast.error("No puedes fichar fuera del horario laboral", {
          description: `Hora actual: ${currentTimeStr}. Horario permitido: ${scheduleMsg}`
        })
        setLoading(false)
        return
      }

      // Validar día laborable
      const dayNames = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"]
      const currentDay = dayNames[now.getDay()]
      if (workCenterData.working_days && !workCenterData.working_days.includes(currentDay)) {
        toast.error("Hoy no es un día laborable", {
          description: `Días permitidos: ${workCenterData.working_days.join(", ")}`
        })
        setLoading(false)
        return
      }

      const clockInHour = now.getHours()
      const isMorningShift = clockInHour < 14

      let scheduledShiftStart: string
      let scheduledShiftEnd: string
      let shiftType: string

      if (workCenterData.shift_type === "single") {
        scheduledShiftStart = workCenterData.morning_start
        scheduledShiftEnd = workCenterData.morning_end
        shiftType = "morning"
      } else {
        if (isMorningShift) {
          scheduledShiftStart = workCenterData.morning_start
          scheduledShiftEnd = workCenterData.morning_end
          shiftType = "morning"
        } else {
          scheduledShiftStart = workCenterData.afternoon_start || workCenterData.morning_start
          scheduledShiftEnd = workCenterData.afternoon_end || workCenterData.morning_end
          shiftType = "afternoon"
        }
      }

      const { error } = await supabase.from("time_records").insert({
        user_id: userId,
        company_id: profile.company_id,
        work_center_id: profile.work_center_id,
        clock_in_time: new Date().toISOString(),
        clock_in_latitude: position.latitude,
        clock_in_longitude: position.longitude,
        scheduled_shift_start: scheduledShiftStart,
        scheduled_shift_end: scheduledShiftEnd,
        shift_type: shiftType,
      })

      if (error) throw error

      toast.success("Entrada fichada correctamente")
      onClockChange()
    } catch (error: any) {
      console.error("Error al fichar entrada:", error)
      if (error.message?.includes("Geolocalización")) {
        setLocationError("No se pudo obtener la ubicación. Verifica los permisos de ubicación.")
        toast.error("Error de ubicación", {
          description: "No se pudo obtener tu ubicación. Verifica los permisos.",
        })
      } else {
        toast.error("Error al fichar entrada")
      }
    } finally {
      setLoading(false)
    }
  }

  const handleClockOut = async () => {
    try {
      setLoading(true)
      setLocationError(null)

      const position = await getCurrentPosition()
      const supabase = createClient()

      const clockOutTime = new Date().toISOString()

      const { data: calculatedData } = await supabase.rpc("calculate_worked_hours", {
        clock_in_time: activeRecord.clock_in_time,
        clock_out_time: clockOutTime,
        work_center_id: activeRecord.work_center_id,
      })

      const calculatedHours = calculatedData || null

      const { error } = await supabase
        .from("time_records")
        .update({
          clock_out_time: clockOutTime,
          clock_out_latitude: position.latitude,
          clock_out_longitude: position.longitude,
          calculated_hours: calculatedHours,
        })
        .eq("id", activeRecord.id)

      if (error) throw error

      toast.success("Salida fichada correctamente", {
        description: calculatedHours ? `Tiempo trabajado: ${calculatedHours.toFixed(2)}h` : undefined,
      })
      onClockChange()
    } catch (error: any) {
      console.error("Error al fichar salida:", error)
      if (error.message?.includes("Geolocalización")) {
        setLocationError("No se pudo obtener la ubicación. Verifica los permisos de ubicación.")
        toast.error("Error de ubicación", {
          description: "No se pudo obtener tu ubicación. Verifica los permisos.",
        })
      } else {
        toast.error("Error al fichar salida")
      }
    } finally {
      setLoading(false)
    }
  }

  const formatTime = (date: Date) => {
    return date.toLocaleTimeString("es-ES", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    })
  }

  const formatDate = (date: Date) => {
    return date.toLocaleDateString("es-ES", {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
    })
  }

  return (
    <Card className="shadow-lg">
      <CardHeader className="bg-gradient-to-r from-blue-600 to-cyan-500 text-white">
        <CardTitle className="flex items-center gap-2">
          <Clock className="h-5 w-5" />
          Fichar Entrada/Salida
        </CardTitle>
        <CardDescription className="text-white/90">
          {formatDate(currentTime)}
        </CardDescription>
      </CardHeader>
      <CardContent className="pt-6 space-y-4">
        {/* Reloj grande */}
        <div className="text-center">
          <div className="text-5xl font-bold text-blue-600 tabular-nums">
            {formatTime(currentTime)}
          </div>
        </div>

        {/* Estado de validación (solo cuando no hay registro activo) */}
        {!activeRecord && validationStatus && (
          <div
            className={`rounded-lg border-2 p-4 ${
              validationStatus.distance && validationStatus.schedule
                ? "border-green-200 bg-green-50"
                : "border-orange-200 bg-orange-50"
            }`}
          >
            <div className="flex items-start gap-3">
              {validationStatus.distance && validationStatus.schedule ? (
                <CheckCircle2 className="h-5 w-5 flex-shrink-0 text-green-600 mt-0.5" />
              ) : (
                <AlertCircle className="h-5 w-5 flex-shrink-0 text-orange-600 mt-0.5" />
              )}
              <div className="flex-1">
                <div className="font-semibold text-sm">
                  {validationStatus.distance && validationStatus.schedule
                    ? "Listo para fichar"
                    : "No puedes fichar ahora"}
                </div>
                <div
                  className={`mt-1 text-sm ${
                    validationStatus.distance && validationStatus.schedule ? "text-green-700" : "text-orange-700"
                  }`}
                >
                  {validationStatus.message}
                </div>
              </div>
            </div>
          </div>
        )}

        {locationError && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
            <div className="flex items-center gap-2">
              <MapPin className="h-4 w-4" />
              <span>{locationError}</span>
            </div>
          </div>
        )}

        {activeRecord ? (
          <div className="space-y-4">
            <div className="rounded-lg border bg-green-50 p-4">
              <div className="flex items-center gap-2 text-green-800 font-medium mb-2">
                <LogIn className="h-4 w-4" />
                Entrada fichada
              </div>
              <div className="text-sm text-green-700">
                {new Date(activeRecord.clock_in_time).toLocaleTimeString("es-ES", {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </div>
            </div>

            <Button
              onClick={handleClockOut}
              disabled={loading}
              className="w-full bg-gradient-to-r from-red-600 to-orange-500 hover:from-red-700 hover:to-orange-600"
              size="lg"
            >
              {loading ? (
                <>
                  <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                  Fichando salida...
                </>
              ) : (
                <>
                  <LogOutIcon className="mr-2 h-5 w-5" />
                  Fichar Salida
                </>
              )}
            </Button>
          </div>
        ) : (
          <Button
            onClick={handleClockIn}
            disabled={loading || !validationStatus?.schedule || !validationStatus?.distance}
            className="w-full bg-gradient-to-r from-green-600 to-emerald-500 hover:from-green-700 hover:to-emerald-600"
            size="lg"
          >
            {loading ? (
              <>
                <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                Fichando entrada...
              </>
            ) : (
              <>
                <LogIn className="mr-2 h-5 w-5" />
                Fichar Entrada
              </>
            )}
          </Button>
        )}
      </CardContent>
    </Card>
  )
}

export default ClockInOutCard

