"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { MapPin, Clock, Loader2, AlertCircle, CheckCircle2 } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { useRouter } from "next/navigation"
import { requestLocationPermission } from "@/lib/permissions"
import { formatLocalTime } from "@/lib/timezone-utils"
import { showClockNotification } from "@/lib/notification-utils"
import { checkEmployeeOnVacation } from "@/lib/vacation-utils"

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
  distance_meters: number
  max_daily_hours: number
}

interface ClockInOutCardProps {
  activeRecord: {
    id: string
    clock_in_time: string
    clock_in_latitude: number
    clock_in_longitude: number
    clock_in_address: string | null
    work_center_id: string | null
  } | null
  userId: string
  onClockChange?: () => void
}

export function ClockInOutCard({ activeRecord, userId, onClockChange }: ClockInOutCardProps) {
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [currentTime, setCurrentTime] = useState(new Date())
  const [elapsedTime, setElapsedTime] = useState("")
  const [nearestCenter, setNearestCenter] = useState<WorkCenter | null>(null)
  const [isCheckingLocation, setIsCheckingLocation] = useState(false)
  const [validationStatus, setValidationStatus] = useState<{
    distance: boolean
    schedule: boolean
    message: string
  } | null>(null)
  const [permissionGranted, setPermissionGranted] = useState(false)
  const router = useRouter()

  // Update current time every second
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date())
    }, 1000)
    return () => clearInterval(timer)
  }, [])

  // Calculate elapsed time if clocked in
  useEffect(() => {
    if (activeRecord) {
      const clockInTime = new Date(activeRecord.clock_in_time)

      // Verificar si hay scheduled_shift_end
      const supabase = createClient()
      supabase
        .from("time_records")
        .select("scheduled_shift_end")
        .eq("id", activeRecord.id)
        .single()
        .then(({ data }) => {
          if (data?.scheduled_shift_end) {
            const [endHour, endMinute] = data.scheduled_shift_end.split(":").map(Number)
            const scheduledEndTime = new Date(clockInTime)
            scheduledEndTime.setHours(endHour, endMinute, 0, 0)

            // Si la hora actual es mayor que la hora de fin programada, limitar el contador
            const maxTime = Math.min(currentTime.getTime(), scheduledEndTime.getTime())
            const diff = maxTime - clockInTime.getTime()

            const hours = Math.floor(diff / (1000 * 60 * 60))
            const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60))
            const seconds = Math.floor((diff % (1000 * 60)) / 1000)
            setElapsedTime(
              `${hours.toString().padStart(2, "0")}:${minutes.toString().padStart(2, "0")}:${seconds.toString().padStart(2, "0")}`,
            )
          } else {
            // Sin horario programado, usar el tiempo real
            const diff = currentTime.getTime() - clockInTime.getTime()
            const hours = Math.floor(diff / (1000 * 60 * 60))
            const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60))
            const seconds = Math.floor((diff % (1000 * 60)) / 1000)
            setElapsedTime(
              `${hours.toString().padStart(2, "0")}:${minutes.toString().padStart(2, "0")}:${seconds.toString().padStart(2, "0")}`,
            )
          }
        })
    }
  }, [currentTime, activeRecord])

  const getLocation = (): Promise<{ latitude: number; longitude: number; address: string }> => {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error("La geolocalización no está soportada en este navegador"))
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
            resolve({ latitude, longitude, address })
          } catch {
            resolve({ latitude, longitude, address: `${latitude.toFixed(6)}, ${longitude.toFixed(6)}` })
          }
        },
        (error) => {
          console.error("[v0] Error de geolocalización:", error)
          let errorMessage = "Error al obtener ubicación"

          if (error.code === error.PERMISSION_DENIED) {
            errorMessage =
              "Permisos de ubicación denegados. Ve a Configuración de la app y activa los permisos de ubicación."
          } else if (error.code === error.POSITION_UNAVAILABLE) {
            errorMessage = "Ubicación no disponible. Asegúrate de tener el GPS activado."
          } else if (error.code === error.TIMEOUT) {
            errorMessage = "Tiempo de espera agotado. Intenta de nuevo."
          }

          reject(new Error(errorMessage))
        },
        {
          enableHighAccuracy: true,
          timeout: 15000,
          maximumAge: 0,
        },
      )
    })
  }

  const checkNearestCenter = async () => {
    setIsCheckingLocation(true)
    setError(null)
    setValidationStatus(null)

    try {
      console.log("[v0] Obteniendo ubicación GPS...")
      const location = await getLocation()
      console.log("[v0] Ubicación obtenida:", location)

      const supabase = createClient()

      console.log("[v0] Llamando a get_nearest_work_center...")
      const { data, error: centerError } = await supabase.rpc("get_nearest_work_center", {
        user_lat: location.latitude,
        user_lon: location.longitude,
      })

      console.log("[v0] Respuesta de get_nearest_work_center:", { data, error: centerError })

      if (centerError) {
        console.error("[v0] Error al buscar centro:", centerError)
        throw centerError
      }

      if (!data || data.length === 0) {
        setError("No hay centros de trabajo disponibles. Contacta con tu administrador.")
        setNearestCenter(null)
        return
      }

      const center = data[0] as WorkCenter
      console.log("[v0] Centro más cercano:", center)
      setNearestCenter(center)

      const isWithinDistance = center.distance_meters <= center.max_distance_meters

      const now = new Date()
      const dayNames = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"]
      const currentDay = dayNames[now.getDay()]
      const isWorkingDay = center.working_days.includes(currentDay)

      // Obtener hora actual en formato HH:MM local
      const currentHour = now.getHours().toString().padStart(2, "0")
      const currentMinute = now.getMinutes().toString().padStart(2, "0")
      const currentTimeStr = `${currentHour}:${currentMinute}`

      console.log("[v0] Validación de horario:")
      console.log("[v0] - Día actual:", currentDay)
      console.log("[v0] - Es día laborable:", isWorkingDay)
      console.log("[v0] - Días laborables del centro:", center.working_days)
      console.log("[v0] - Hora actual:", currentTimeStr)
      console.log("[v0] - Tipo de turno:", center.shift_type)
      console.log("[v0] - Horario mañana:", center.morning_start, "-", center.morning_end)
      if (center.shift_type === "split") {
        console.log("[v0] - Horario tarde:", center.afternoon_start, "-", center.afternoon_end)
      }

      let isWithinSchedule = false
      let scheduleMessage = ""

      if (center.shift_type === "single") {
        // Turno continuo
        isWithinSchedule = currentTimeStr >= center.morning_start && currentTimeStr <= center.morning_end
        scheduleMessage = `${center.morning_start} - ${center.morning_end}`
        console.log("[v0] - Turno continuo, dentro de horario:", isWithinSchedule)
      } else {
        // Turno partido
        const inMorningShift = currentTimeStr >= center.morning_start && currentTimeStr <= center.morning_end
        const inAfternoonShift =
          center.afternoon_start &&
          center.afternoon_end &&
          currentTimeStr >= center.afternoon_start &&
          currentTimeStr <= center.afternoon_end
        isWithinSchedule = inMorningShift || inAfternoonShift
        scheduleMessage = `${center.morning_start}-${center.morning_end} y ${center.afternoon_start}-${center.afternoon_end}`
        console.log("[v0] - Turno partido, en turno mañana:", inMorningShift)
        console.log("[v0] - Turno partido, en turno tarde:", inAfternoonShift)
        console.log("[v0] - Dentro de algún turno:", isWithinSchedule)
      }

      if (!isWorkingDay) {
        setValidationStatus({
          distance: isWithinDistance,
          schedule: false,
          message: `Hoy no es un día laborable en "${center.name}". Días permitidos: ${center.working_days
            .map((d) => {
              const days: Record<string, string> = {
                monday: "Lun",
                tuesday: "Mar",
                wednesday: "Mié",
                thursday: "Jue",
                friday: "Vie",
                saturday: "Sáb",
                sunday: "Dom",
              }
              return days[d]
            })
            .join(", ")}.`,
        })
      } else if (!isWithinDistance) {
        setValidationStatus({
          distance: false,
          schedule: isWithinSchedule,
          message: `Estás a ${Math.round(center.distance_meters)}m del centro "${center.name}". Debes estar dentro de ${center.max_distance_meters}m para fichar.`,
        })
      } else if (!isWithinSchedule) {
        setValidationStatus({
          distance: true,
          schedule: false,
          message: `Fuera del horario permitido. Hora actual: ${currentTimeStr}. El centro "${center.name}" permite fichar entre ${scheduleMessage}.`,
        })
      } else {
        setValidationStatus({
          distance: true,
          schedule: true,
          message: `Puedes fichar en "${center.name}". Estás a ${Math.round(center.distance_meters)}m del centro.`,
        })
      }
    } catch (err) {
      console.error("[v0] Error en checkNearestCenter:", err)
      setError(err instanceof Error ? err.message : "Error al verificar ubicación")
      setNearestCenter(null)
    } finally {
      setIsCheckingLocation(false)
    }
  }

  // Check location when component mounts (only if not clocked in)
  useEffect(() => {
    const checkPermissions = async () => {
      const granted = await requestLocationPermission()
      setPermissionGranted(granted)
      if (granted && !activeRecord) {
        checkNearestCenter()
      }
    }
    checkPermissions()
  }, [])

  const handleClockIn = async () => {
    if (!nearestCenter || !validationStatus?.distance || !validationStatus?.schedule) {
      setError("No puedes fichar en este momento. Verifica tu ubicación y el horario.")
      return
    }

    setIsLoading(true)
    setError(null)

    try {
      const now = new Date()
      const currentHour = now.getHours().toString().padStart(2, "0")
      const currentMinute = now.getMinutes().toString().padStart(2, "0")
      const currentTimeStr = `${currentHour}:${currentMinute}`

      let isWithinSchedule = false
      if (nearestCenter.shift_type === "single") {
        isWithinSchedule = currentTimeStr >= nearestCenter.morning_start && currentTimeStr <= nearestCenter.morning_end
      } else {
        const inMorningShift =
          currentTimeStr >= nearestCenter.morning_start && currentTimeStr <= nearestCenter.morning_end
        const inAfternoonShift =
          nearestCenter.afternoon_start &&
          nearestCenter.afternoon_end &&
          currentTimeStr >= nearestCenter.afternoon_start &&
          currentTimeStr <= nearestCenter.afternoon_end
        isWithinSchedule = inMorningShift || inAfternoonShift
      }

      if (!isWithinSchedule) {
        setError(
          `No puedes fichar fuera del horario laboral. Hora actual: ${currentTimeStr}. Horario permitido: ${
            nearestCenter.shift_type === "single"
              ? `${nearestCenter.morning_start} - ${nearestCenter.morning_end}`
              : `${nearestCenter.morning_start}-${nearestCenter.morning_end} y ${nearestCenter.afternoon_start}-${nearestCenter.afternoon_end}`
          }`,
        )
        setIsLoading(false)
        return
      }

      const dayNames = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"]
      const currentDay = dayNames[now.getDay()]
      if (!nearestCenter.working_days.includes(currentDay)) {
        setError(
          `Hoy no es un día laborable. Días permitidos: ${nearestCenter.working_days
            .map((d) => {
              const days: Record<string, string> = {
                monday: "Lunes",
                tuesday: "Martes",
                wednesday: "Miércoles",
                thursday: "Jueves",
                friday: "Viernes",
                saturday: "Sábado",
                sunday: "Domingo",
              }
              return days[d]
            })
            .join(", ")}.`,
        )
        setIsLoading(false)
        return
      }

      const vacationCheck = await checkEmployeeOnVacation(userId)
      if (vacationCheck.onVacation) {
        const details = vacationCheck.vacationDetails
        const startDate = new Date(details!.start_date).toLocaleDateString("es-ES")
        const endDate = new Date(details!.end_date).toLocaleDateString("es-ES")
        setError(
          `No puedes fichar porque estás de vacaciones desde el ${startDate} hasta el ${endDate}. Disfruta tu descanso.`,
        )
        setIsLoading(false)
        return
      }

      const location = await getLocation()
      const supabase = createClient()

      const today = new Date()
      today.setHours(0, 0, 0, 0)
      const todayISO = today.toISOString()

      const { data: existingRecords } = await supabase
        .from("time_records")
        .select("*")
        .eq("user_id", userId)
        .eq("work_center_id", nearestCenter.id)
        .gte("clock_in_time", todayISO)
        .order("clock_in_time", { ascending: false })
        .limit(1)

      if (existingRecords && existingRecords.length > 0) {
        const existingRecord = existingRecords[0]

        if (existingRecord.clock_out_time) {
          console.log("[v0] Registro del día ya tiene salida, creando nuevo registro")
        } else {
          console.log("[v0] Ya existe un registro activo de hoy, no se crea uno nuevo")
          await showClockNotification("ℹ️ Ya fichado", `Ya tienes un fichaje activo en ${nearestCenter.name}`)
          router.refresh()
          return
        }
      }

      const clockInTime = new Date()
      const clockInHour = clockInTime.getHours()
      const isMorningShift = clockInHour < 14 // Antes de las 14:00 es turno de mañana

      let scheduledShiftStart: string
      let scheduledShiftEnd: string
      let shiftType: string

      if (nearestCenter.shift_type === "single") {
        scheduledShiftStart = nearestCenter.morning_start
        scheduledShiftEnd = nearestCenter.morning_end
        shiftType = "morning"
      } else {
        // Turno partido
        if (isMorningShift) {
          scheduledShiftStart = nearestCenter.morning_start
          scheduledShiftEnd = nearestCenter.morning_end
          shiftType = "morning"
        } else {
          scheduledShiftStart = nearestCenter.afternoon_start || nearestCenter.morning_start
          scheduledShiftEnd = nearestCenter.afternoon_end || nearestCenter.morning_end
          shiftType = "afternoon"
        }
      }

      const adjustedClockInTime = new Date()
      const [startHour, startMinute] = scheduledShiftStart.split(":").map(Number)

      // Permitir margen de tolerancia: 15 minutos antes y 30 minutos después
      const scheduledStartTime = new Date(adjustedClockInTime)
      scheduledStartTime.setHours(startHour, startMinute, 0, 0)

      const timeDiffMinutes = (adjustedClockInTime.getTime() - scheduledStartTime.getTime()) / (1000 * 60)

      console.log("[v0] Fichaje entrada - Diferencia con hora programada:", timeDiffMinutes, "minutos")

      // Si ficha dentro del margen de tolerancia (-15 a +30 min), ajustar a la hora programada
      if (timeDiffMinutes >= -15 && timeDiffMinutes <= 30) {
        adjustedClockInTime.setHours(startHour, startMinute, 0, 0)
        console.log("[v0] Fichaje entrada - Ajustando a hora programada:", scheduledShiftStart)
      } else {
        console.log("[v0] Fichaje entrada - Usando hora real (fuera del margen de tolerancia)")
      }

      const { error: insertError } = await supabase.from("time_records").insert({
        user_id: userId,
        work_center_id: nearestCenter.id,
        clock_in_time: adjustedClockInTime.toISOString(), // Usar hora ajustada
        clock_in_latitude: location.latitude,
        clock_in_longitude: location.longitude,
        clock_in_address: location.address,
        scheduled_shift_start: scheduledShiftStart,
        scheduled_shift_end: scheduledShiftEnd,
        shift_type: shiftType,
      })

      if (insertError) throw insertError

      await showClockNotification("✅ Fichaje de Entrada", `Has fichado entrada en ${nearestCenter.name}`)

      if (onClockChange) {
        onClockChange()
      }
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al fichar entrada")
    } finally {
      setIsLoading(false)
    }
  }

  const handleClockOut = async () => {
    if (!activeRecord) return

    setIsLoading(true)
    setError(null)

    try {
      console.log("[v0] Fichando salida manual...")

      let location
      try {
        location = await getLocation()
        console.log("[v0] Ubicación obtenida para salida:", location)
      } catch (locationError) {
        console.log("[v0] No se pudo obtener ubicación, usando ubicación de entrada:", locationError)
        location = {
          latitude: activeRecord.clock_in_latitude,
          longitude: activeRecord.clock_in_longitude,
          address: "Ubicación no disponible",
        }
      }

      const supabase = createClient()

      const { data: recordData } = await supabase
        .from("time_records")
        .select("scheduled_shift_end, clock_in_time")
        .eq("id", activeRecord.id)
        .single()

      const clockOutTime = new Date()

      if (recordData?.scheduled_shift_end) {
        const [endHour, endMinute] = recordData.scheduled_shift_end.split(":").map(Number)
        const scheduledEndTime = new Date()
        scheduledEndTime.setHours(endHour, endMinute, 0, 0)

        // Permitir margen de tolerancia: 15 minutos antes y después
        const timeDiffMinutes = (clockOutTime.getTime() - scheduledEndTime.getTime()) / (1000 * 60)

        console.log("[v0] Fichaje salida - Diferencia con hora programada:", timeDiffMinutes, "minutos")

        // Si ficha dentro del margen de tolerancia (-15 a +15 min), ajustar a la hora programada
        if (timeDiffMinutes >= -15 && timeDiffMinutes <= 15) {
          clockOutTime.setHours(endHour, endMinute, 0, 0)
          console.log("[v0] Fichaje salida - Ajustando a hora programada:", recordData.scheduled_shift_end)
        } else if (timeDiffMinutes > 15) {
          // Si ficha más tarde, fichar a la hora programada (no permitir horas extras no autorizadas)
          clockOutTime.setHours(endHour, endMinute, 0, 0)
          console.log(
            "[v0] Fichaje salida - Ajustando a hora programada (evitando horas extras):",
            recordData.scheduled_shift_end,
          )
        } else {
          console.log("[v0] Fichaje salida - Usando hora real (fichaje anticipado)")
        }
      }

      const clockOutTimeISO = clockOutTime.toISOString()

      const { data: workCenterData, error: centerError } = await supabase
        .from("work_centers")
        .select("max_daily_hours, shift_type, morning_start, morning_end, afternoon_start, afternoon_end")
        .eq("id", activeRecord.work_center_id)
        .single()

      if (centerError) {
        console.error("[v0] Error al obtener centro de trabajo:", centerError)
        throw new Error("No se pudo verificar el centro de trabajo")
      }

      // Calcular horas que se van a trabajar
      const clockInDate = new Date(activeRecord.clock_in_time)
      const clockOutDate = new Date(clockOutTimeISO)
      const hoursWorked = (clockOutDate.getTime() - clockInDate.getTime()) / (1000 * 60 * 60)

      console.log("[v0] Horas trabajadas:", hoursWorked)
      console.log("[v0] Límite máximo diario:", workCenterData.max_daily_hours)

      if (workCenterData.max_daily_hours && hoursWorked > Number(workCenterData.max_daily_hours)) {
        console.warn("[v0] ADVERTENCIA: Excede el límite de horas diarias, pero permitiendo fichar salida")
      }

      // Calcular duración máxima del turno
      let maxShiftHours = 0
      if (workCenterData.shift_type === "single") {
        const [startH, startM] = workCenterData.morning_start.split(":").map(Number)
        const [endH, endM] = workCenterData.morning_end.split(":").map(Number)
        maxShiftHours = endH - startH + (endM - startM) / 60
      } else {
        // Turno partido: sumar ambos turnos
        const [mStartH, mStartM] = workCenterData.morning_start.split(":").map(Number)
        const [mEndH, mEndM] = workCenterData.morning_end.split(":").map(Number)
        const morningHours = mEndH - mStartH + (mEndM - mStartM) / 60

        if (workCenterData.afternoon_start && workCenterData.afternoon_end) {
          const [aStartH, aStartM] = workCenterData.afternoon_start.split(":").map(Number)
          const [aEndH, aEndM] = workCenterData.afternoon_end.split(":").map(Number)
          const afternoonHours = aEndH - aStartH + (aEndM - aStartM) / 60
          maxShiftHours = morningHours + afternoonHours
        } else {
          maxShiftHours = morningHours
        }
      }

      console.log("[v0] Duración máxima del turno:", maxShiftHours)

      if (hoursWorked > maxShiftHours + 1) {
        console.warn("[v0] ADVERTENCIA: Excede la duración del turno, pero permitiendo fichar salida")
      }

      const { data: calculatedData, error: calcError } = await supabase.rpc("calculate_worked_hours", {
        clock_in_time: activeRecord.clock_in_time,
        clock_out_time: clockOutTimeISO,
        work_center_id: activeRecord.work_center_id,
      })

      if (calcError) {
        console.error("[v0] Error al calcular horas:", calcError)
      }

      const calculatedHours = calculatedData || null

      console.log("[v0] Horas calculadas:", calculatedHours)

      const { error: updateError } = await supabase
        .from("time_records")
        .update({
          clock_out_time: clockOutTimeISO, // Usar hora ajustada
          clock_out_latitude: location.latitude,
          clock_out_longitude: location.longitude,
          clock_out_address: location.address,
          calculated_hours: calculatedHours,
        })
        .eq("id", activeRecord.id)

      if (updateError) throw updateError

      console.log("[v0] ✅ Fichaje de salida completado exitosamente")

      await showClockNotification(
        "✅ Fichaje de Salida",
        `Has fichado salida. Tiempo trabajado: ${calculatedHours ? calculatedHours.toFixed(2) : "N/A"} horas`,
      )

      if (onClockChange) {
        onClockChange()
      }
      router.refresh()
    } catch (err) {
      console.error("[v0] Error al fichar salida:", err)
      setError(err instanceof Error ? err.message : "Error al fichar salida")
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <Card className="border-2">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Clock className="h-5 w-5 text-green-600" />
          Registro de Jornada
        </CardTitle>
        <CardDescription>
          {activeRecord
            ? "Jornada en curso - Ficha tu salida cuando termines"
            : "Ficha tu entrada para comenzar la jornada"}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Current Time Display */}
        <div className="rounded-xl bg-gradient-to-br from-green-600 to-green-700 p-6 text-center text-white">
          <div className="text-sm font-medium opacity-90">Hora Actual</div>
          <div className="mt-2 font-mono text-4xl font-bold">
            {currentTime.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
          </div>
          <div className="mt-1 text-sm opacity-75">
            {currentTime.toLocaleDateString("es-ES", {
              weekday: "long",
              year: "numeric",
              month: "long",
              day: "numeric",
            })}
          </div>
        </div>

        {!permissionGranted && !activeRecord && (
          <div className="rounded-lg border-2 border-orange-200 bg-orange-50 p-4">
            <div className="flex items-start gap-3">
              <AlertCircle className="h-5 w-5 flex-shrink-0 text-orange-600 mt-0.5" />
              <div className="flex-1">
                <div className="font-semibold text-sm text-orange-900">Permisos de ubicación requeridos</div>
                <div className="mt-1 text-sm text-orange-700">
                  Esta aplicación necesita acceso a tu ubicación para registrar tu fichaje. Por favor, concede los
                  permisos cuando se soliciten.
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={async () => {
                    const granted = await requestLocationPermission()
                    setPermissionGranted(granted)
                    if (granted) {
                      checkNearestCenter()
                    }
                  }}
                  className="mt-3 bg-transparent"
                >
                  Solicitar permisos
                </Button>
              </div>
            </div>
          </div>
        )}

        {!activeRecord && nearestCenter && validationStatus && (
          <div
            className={`space-y-3 rounded-lg border-2 p-4 ${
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
            <div className="border-t pt-3 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Centro de trabajo:</span>
                <span className="font-medium">{nearestCenter.name}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Horario permitido:</span>
                <span className="font-medium">
                  {nearestCenter.shift_type === "single"
                    ? `${nearestCenter.morning_start} - ${nearestCenter.morning_end}`
                    : `${nearestCenter.morning_start}-${nearestCenter.morning_end} y ${nearestCenter.afternoon_start}-${nearestCenter.afternoon_end}`}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Distancia máxima:</span>
                <span className="font-medium">{nearestCenter.max_distance_meters}m</span>
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={checkNearestCenter}
              disabled={isCheckingLocation}
              className="w-full bg-transparent"
            >
              {isCheckingLocation ? "Verificando..." : "Verificar ubicación nuevamente"}
            </Button>
          </div>
        )}

        {!activeRecord && isCheckingLocation && (
          <div className="rounded-lg border-2 border-dashed p-6 text-center">
            <Loader2 className="mx-auto h-8 w-8 animate-spin text-green-600" />
            <p className="mt-3 text-sm text-muted-foreground">Verificando tu ubicación y centro de trabajo...</p>
          </div>
        )}

        {/* Active Session Info */}
        {activeRecord && (
          <div className="space-y-3 rounded-lg border-2 border-orange-200 bg-orange-50 p-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-orange-900">Entrada</span>
              <span className="font-mono text-sm font-semibold text-orange-900">
                {formatLocalTime(activeRecord.clock_in_time)}
              </span>
            </div>
            <div className="flex items-center justify-between border-t border-orange-200 pt-3">
              <span className="text-sm font-medium text-orange-900">Tiempo Transcurrido</span>
              <span className="font-mono text-xl font-bold text-orange-900">{elapsedTime}</span>
            </div>
            {activeRecord.clock_in_address && (
              <div className="flex items-start gap-2 border-t border-orange-200 pt-3">
                <MapPin className="mt-0.5 h-4 w-4 flex-shrink-0 text-orange-600" />
                <span className="text-xs text-orange-800">{activeRecord.clock_in_address}</span>
              </div>
            )}
          </div>
        )}

        {/* Error Message */}
        {error && <div className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{error}</div>}

        {/* Action Button */}
        {activeRecord ? (
          <Button
            onClick={handleClockOut}
            disabled={isLoading}
            size="lg"
            className="w-full bg-orange-600 hover:bg-orange-700"
          >
            {isLoading ? (
              <>
                <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                Fichando Salida...
              </>
            ) : (
              <>
                <MapPin className="mr-2 h-5 w-5" />
                Fichar Salida
              </>
            )}
          </Button>
        ) : (
          <Button
            onClick={handleClockIn}
            disabled={
              isLoading ||
              isCheckingLocation ||
              !permissionGranted ||
              !validationStatus?.distance ||
              !validationStatus?.schedule
            }
            size="lg"
            className="w-full bg-green-600 hover:bg-green-700"
          >
            {isLoading ? (
              <>
                <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                Fichando Entrada...
              </>
            ) : (
              <>
                <MapPin className="mr-2 h-5 w-5" />
                Fichar Entrada
              </>
            )}
          </Button>
        )}

        <p className="text-center text-xs text-muted-foreground">
          <MapPin className="mr-1 inline h-3 w-3" />
          Solo puedes fichar en el centro de trabajo más cercano dentro del horario permitido
        </p>
      </CardContent>
    </Card>
  )
}
