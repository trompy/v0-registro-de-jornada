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
import { checkEffectiveScheduleForClockIn, getEffectiveScheduleCached, pickEffectiveSegmentNow } from "@/lib/effective-schedule"
import { isTodayHolidayByUser } from "@/lib/holiday-utils"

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

interface EmployeeSchedule {
  shift_type: "single" | "split"
  morning_start: string
  morning_end: string
  afternoon_start?: string | null
  afternoon_end?: string | null
  working_days: string[]
}

interface ClockInOutCardProps {
  activeRecord: {
    id: string
    clock_in_time: string
    clock_out_time: string | null
    clock_in_latitude: number
    clock_in_longitude: number
    clock_in_address: string | null
    work_center_id: string | null
    afternoon_clock_in_time?: string | null
    afternoon_clock_out_time?: string | null
    calculated_hours?: number | null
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
  const [scheduleSource, setScheduleSource] = useState<"employee" | "center">("center")
  const [earlyArrivalMinutes, setEarlyArrivalMinutes] = useState(15)
  const [lateArrivalMinutes, setLateArrivalMinutes] = useState(10)
  const [earlyDepartureMinutes, setEarlyDepartureMinutes] = useState(10)
  const [lateDepartureMinutes, setLateDepartureMinutes] = useState(30)
  const [toleranceEnabled, setToleranceEnabled] = useState(true)
  const [isCheckingLocation, setIsCheckingLocation] = useState(false)
  const [validationStatus, setValidationStatus] = useState<{
    distance: boolean
    schedule: boolean
    message: string
  } | null>(null)
  const [permissionGranted, setPermissionGranted] = useState(false)
  const router = useRouter()

  const calculateDistance = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
    const R = 6371e3
    const φ1 = (lat1 * Math.PI) / 180
    const φ2 = (lat2 * Math.PI) / 180
    const Δφ = ((lat2 - lat1) * Math.PI) / 180
    const Δλ = ((lon2 - lon1) * Math.PI) / 180

    const a = Math.sin(Δφ / 2) * Math.sin(Δφ / 2) + Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2)
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))

    return R * c
  }

  const timeToMinutes = (timeStr: string) => {
    const [hours, minutes] = timeStr.split(":").map(Number)
    return hours * 60 + minutes
  }

  const isWithinScheduleWithTolerance = (center: WorkCenter, currentTimeStr: string) => {
    const currentMinutes = timeToMinutes(currentTimeStr)
    const tolerance = Math.max(0, earlyArrivalMinutes || 0)

    const morningStart = timeToMinutes(center.morning_start) - tolerance
    const morningEnd = timeToMinutes(center.morning_end)

    if (center.shift_type === "single") {
      return currentMinutes >= morningStart && currentMinutes <= morningEnd
    }

    const afternoonStart = center.afternoon_start ? timeToMinutes(center.afternoon_start) - tolerance : null
    const afternoonEnd = center.afternoon_end ? timeToMinutes(center.afternoon_end) : null

    const inMorning = currentMinutes >= morningStart && currentMinutes <= morningEnd
    const inAfternoon =
      afternoonStart !== null &&
      afternoonEnd !== null &&
      currentMinutes >= afternoonStart &&
      currentMinutes <= afternoonEnd

    return inMorning || inAfternoon
  }

  const getEmployeeSchedule = async (
    companyId: string,
    workCenterId: string,
  ): Promise<EmployeeSchedule | null> => {
    const supabase = createClient()
    const today = new Date().toISOString().split("T")[0]

    const { data, error } = await supabase
      .from("employee_schedules")
      .select("shift_type, morning_start, morning_end, afternoon_start, afternoon_end, working_days")
      .eq("company_id", companyId)
      .eq("work_center_id", workCenterId)
      .eq("user_id", userId)
      .eq("is_active", true)
      .or(`valid_from.is.null,valid_from.lte.${today}`)
      .or(`valid_until.is.null,valid_until.gte.${today}`)
      .order("created_at", { ascending: false })
      .limit(1)
      .single()

    if (error && error.code !== "PGRST116") {
      console.error("[v0] Error al obtener horario personalizado:", error)
    }

    return data || null
  }

  // Horario efectivo (rotación/excepción) para mostrar en la tarjeta
  const [effToday, setEffToday] = useState<{
    source: string
    position: number | null
    is_day_off: boolean
    segments: { start: string; end: string }[] | null
  } | null>(null)
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const supabase = createClient()
        const {
          data: { user },
        } = await supabase.auth.getUser()
        if (!user || cancelled) return
        const s = await getEffectiveScheduleCached(user.id)
        if (!cancelled) setEffToday(s)
      } catch (e) {
        console.error("[v0] Error cargando horario efectivo:", e)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])
  const loadToleranceSettings = async (companyId: string) => {
    const supabase = createClient()
    const { data, error } = await supabase
      .from("schedule_tolerance_settings")
      .select("early_arrival_threshold, late_arrival_tolerance, early_departure_tolerance, late_departure_threshold, enabled")
      .eq("company_id", companyId)
      .is("work_center_id", null)
      .single()

    if (error && error.code !== "PGRST116") {
      console.error("[v0] Error al obtener tolerancia:", error)
    }

    if (data) {
      setToleranceEnabled(data.enabled ?? true)
      setEarlyArrivalMinutes(data.early_arrival_threshold || 0)
      setLateArrivalMinutes(data.late_arrival_tolerance || 0)
      setEarlyDepartureMinutes(data.early_departure_tolerance || 0)
      setLateDepartureMinutes(data.late_departure_threshold || 0)
    }
  }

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

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("company_id")
        .eq("id", userId)
        .single()

      if (profileError || !profile?.company_id) {
        console.error("[v0] No se pudo obtener la empresa del usuario:", profileError)
        setError("No tienes empresa asociada. Contacta con tu administrador.")
        setNearestCenter(null)
        return
      }
      await loadToleranceSettings(profile.company_id)

      const { data: centers, error: centersError } = await supabase
        .from("work_centers")
        .select("*")
        .eq("company_id", profile.company_id)
        .eq("is_active", true)

      if (centersError) {
        console.error("[v0] Error al buscar centros:", centersError)
        throw centersError
      }

      if (!centers || centers.length === 0) {
        setError("No hay centros de trabajo disponibles. Contacta con tu administrador.")
        setNearestCenter(null)
        return
      }

      const centersWithDistance = centers.map((center) => ({
        ...center,
        distance_meters: calculateDistance(location.latitude, location.longitude, center.latitude, center.longitude),
      }))

      const center = centersWithDistance.reduce((nearest, current) =>
        current.distance_meters < nearest.distance_meters ? current : nearest,
      ) as WorkCenter
      console.log("[v0] Centro más cercano:", center)
      let effectiveCenter: WorkCenter = center
      const employeeSchedule = await getEmployeeSchedule(profile.company_id, center.id)
      if (employeeSchedule) {
        effectiveCenter = {
          ...center,
          shift_type: employeeSchedule.shift_type,
          morning_start: employeeSchedule.morning_start,
          morning_end: employeeSchedule.morning_end,
          afternoon_start: employeeSchedule.afternoon_start ?? null,
          afternoon_end: employeeSchedule.afternoon_end ?? null,
          working_days: employeeSchedule.working_days,
        }
        setScheduleSource("employee")
      } else {
        setScheduleSource("center")
      }

      setNearestCenter(effectiveCenter)

      const isWithinDistance = center.distance_meters <= center.max_distance_meters

      const now = new Date()
      const dayNames = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"]
      const currentDay = dayNames[now.getDay()]
      const isWorkingDay = effectiveCenter.working_days.includes(currentDay)

      // Obtener hora actual en formato HH:MM local
      const currentHour = now.getHours().toString().padStart(2, "0")
      const currentMinute = now.getMinutes().toString().padStart(2, "0")
      const currentTimeStr = `${currentHour}:${currentMinute}`

      console.log("[v0] Validación de horario:")
      console.log("[v0] - Día actual:", currentDay)
      console.log("[v0] - Es día laborable:", isWorkingDay)
      console.log("[v0] - Días laborables del centro:", center.working_days)
      console.log("[v0] - Hora actual:", currentTimeStr)
      console.log("[v0] - Tipo de turno:", effectiveCenter.shift_type)
      console.log("[v0] - Horario mañana:", effectiveCenter.morning_start, "-", effectiveCenter.morning_end)
      if (effectiveCenter.shift_type === "split") {
        console.log("[v0] - Horario tarde:", effectiveCenter.afternoon_start, "-", effectiveCenter.afternoon_end)
      }

      let isWithinSchedule = false
      let scheduleMessage = ""

      isWithinSchedule = isWithinScheduleWithTolerance(effectiveCenter, currentTimeStr)
      scheduleMessage =
        effectiveCenter.shift_type === "single"
          ? `${effectiveCenter.morning_start} - ${effectiveCenter.morning_end}`
          : `${effectiveCenter.morning_start}-${effectiveCenter.morning_end} y ${effectiveCenter.afternoon_start}-${effectiveCenter.afternoon_end}`
      console.log("[v0] - Dentro de algún turno:", isWithinSchedule)

      if (!isWorkingDay) {
        setValidationStatus({
          distance: isWithinDistance,
          schedule: false,
          message: `Hoy no es un día laborable en "${center.name}". Días permitidos: ${effectiveCenter.working_days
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

      const isWithinSchedule = isWithinScheduleWithTolerance(nearestCenter, currentTimeStr)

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
      // Bloquear entrada en festivos (nacionales, regionales y locales)
      const holiday = await isTodayHolidayByUser(userId)
      if (holiday) {
        const typeLabel = holiday.type === "national" ? "nacional" : holiday.type === "regional" ? "regional" : "local"
        setError(`Hoy es festivo (${holiday.name}, ${typeLabel}). No se puede fichar hoy.`)
        setIsLoading(false)
        return
      }
      const location = await getLocation()
      const supabase = createClient()
      // Rotación: tramo efectivo de hoy (nombres únicos)
      const effSchedSave = await getEffectiveScheduleCached(userId)
      const effSegSave = pickEffectiveSegmentNow(effSchedSave)

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("company_id")
        .eq("id", userId)
        .single()

      if (profileError || !profile?.company_id) {
        throw new Error("No tienes empresa asociada. Contacta con tu administrador.")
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

      let adjustedClockInTime = new Date()
      const [startHour, startMinute] = scheduledShiftStart.split(":").map(Number)
      const scheduledStartTime = new Date(adjustedClockInTime)
      scheduledStartTime.setHours(startHour, startMinute, 0, 0)

      const timeDiffMinutes = (adjustedClockInTime.getTime() - scheduledStartTime.getTime()) / (1000 * 60)
      const lateTolerance = toleranceEnabled ? lateArrivalMinutes : 0

      if (timeDiffMinutes > lateTolerance) {
        const arrivedNow = window.confirm(
          "Has fichado fuera del margen de tolerancia.\n\n¿Has llegado ahora?\n\nAceptar = Llegué ahora\nCancelar = Olvidé fichar",
        )
        if (!arrivedNow) {
          adjustedClockInTime = scheduledStartTime
        }
      }

      console.log("[v0] Fichaje entrada - Hora registrada:", adjustedClockInTime.toISOString())

      const today = new Date()
      today.setHours(0, 0, 0, 0)
      const todayISO = today.toISOString()

      const { data: existingRecords } = await supabase
        .from("time_records")
        .select("*")
        .eq("user_id", userId)
        .eq("work_center_id", nearestCenter.id)
        .eq("company_id", profile.company_id)
        .gte("clock_in_time", todayISO)
        .order("clock_in_time", { ascending: false })
        .limit(1)

      if (existingRecords && existingRecords.length > 0) {
        const existingRecord = existingRecords[0]

        if (existingRecord.clock_out_time) {
          if (nearestCenter.shift_type === "split" && !existingRecord.afternoon_clock_in_time) {
            console.log("[v0] Turno partido: registrando entrada de tarde en el mismo registro")
            const { error: updateError } = await supabase
              .from("time_records")
              .update({
                afternoon_clock_in_time: adjustedClockInTime.toISOString(),
                afternoon_clock_in_address: location.address,
              })
              .eq("id", existingRecord.id)

            if (updateError) throw updateError

            await showClockNotification("✅ Fichaje de Entrada (Tarde)", `Has fichado entrada en ${nearestCenter.name}`)

            if (onClockChange) {
              onClockChange()
            }
            router.refresh()
            return
          }

          if (nearestCenter.shift_type === "split" && existingRecord.afternoon_clock_in_time) {
            console.log("[v0] Ya existe fichaje de tarde activo, no se crea uno nuevo")
            await showClockNotification("ℹ️ Ya fichado", `Ya tienes un fichaje activo en ${nearestCenter.name}`)
            router.refresh()
            return
          }

          console.log("[v0] Registro del día ya tiene salida, creando nuevo registro")
        } else {
          console.log("[v0] Ya existe un registro activo de hoy, no se crea uno nuevo")
          await showClockNotification("ℹ️ Ya fichado", `Ya tienes un fichaje activo en ${nearestCenter.name}`)
          router.refresh()
          return
        }
      }

      const { error: insertError } = await supabase.from("time_records").insert({
        user_id: userId,
        work_center_id: nearestCenter.id,
        company_id: profile.company_id,
        clock_in_time: adjustedClockInTime.toISOString(), // Usar hora ajustada
        clock_in_latitude: location.latitude,
        clock_in_longitude: location.longitude,
        clock_in_address: location.address,
        scheduled_shift_start: effSegSave ? effSegSave.start : scheduledShiftStart,
        scheduled_shift_end: effSegSave ? effSegSave.end : scheduledShiftEnd,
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
        .select(
          "company_id, scheduled_shift_end, clock_in_time, clock_out_time, afternoon_clock_in_time, afternoon_clock_out_time",
        )
        .eq("id", activeRecord.id)
        .single()

      if (recordData) {
        const hasOpenMorning = recordData.clock_out_time === null
        const hasOpenAfternoon = Boolean(recordData.afternoon_clock_in_time && !recordData.afternoon_clock_out_time)

        if (!hasOpenMorning && !hasOpenAfternoon) {
          setError("La salida ya está registrada para este turno.")
          if (onClockChange) {
            onClockChange()
          }
          router.refresh()
          setIsLoading(false)
          return
        }
      }

      const { data: workCenterData, error: centerError } = await supabase
        .from("work_centers")
        .select("max_daily_hours, shift_type, morning_start, morning_end, afternoon_start, afternoon_end")
        .eq("id", activeRecord.work_center_id)
        .single()

      if (centerError) {
        console.error("[v0] Error al obtener centro de trabajo:", centerError)
        throw new Error("No se pudo verificar el centro de trabajo")
      }

      const isAfternoonClockOut = Boolean(
        recordData?.clock_out_time && recordData?.afternoon_clock_in_time && !recordData?.afternoon_clock_out_time,
      )

      let clockOutTime = new Date()

      const scheduledShiftEnd = isAfternoonClockOut
        ? workCenterData?.afternoon_end || recordData?.scheduled_shift_end
        : recordData?.scheduled_shift_end

      let overtimeMinutes = 0

      if (scheduledShiftEnd) {
        const [endHour, endMinute] = scheduledShiftEnd.split(":").map(Number)
        const scheduledEndTime = new Date()
        scheduledEndTime.setHours(endHour, endMinute, 0, 0)

        const timeDiffMinutes = (clockOutTime.getTime() - scheduledEndTime.getTime()) / (1000 * 60)
        const earlyTolerance = toleranceEnabled ? earlyDepartureMinutes : 0
        const lateTolerance = toleranceEnabled ? lateDepartureMinutes : 0

        console.log("[v0] Fichaje salida - Diferencia con hora programada:", timeDiffMinutes, "minutos")

        const withinTolerance = timeDiffMinutes >= -earlyTolerance && timeDiffMinutes <= lateTolerance

        if (!withinTolerance) {
          const leftNow = window.confirm(
            "Has fichado fuera del margen de tolerancia.\n\n¿Has salido ahora?\n\nAceptar = Salí ahora\nCancelar = Olvidé fichar",
          )
          if (!leftNow) {
            clockOutTime = scheduledEndTime
          }
        }

        if (clockOutTime.getTime() > scheduledEndTime.getTime()) {
          overtimeMinutes = Math.round((clockOutTime.getTime() - scheduledEndTime.getTime()) / (1000 * 60))
        }
      }

      const clockOutTimeISO = clockOutTime.toISOString()

      // Calcular horas que se van a trabajar
      const clockInDate = new Date(
        isAfternoonClockOut && activeRecord.afternoon_clock_in_time
          ? activeRecord.afternoon_clock_in_time
          : activeRecord.clock_in_time,
      )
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
        clock_in_time: clockInDate.toISOString(),
        clock_out_time: clockOutTimeISO,
        work_center_id: activeRecord.work_center_id,
      })

      if (calcError) {
        console.error("[v0] Error al calcular horas:", calcError)
      }

      let calculatedHours = calculatedData || null

      if (isAfternoonClockOut) {
        const baseHours = activeRecord.calculated_hours || 0
        calculatedHours = calculatedHours !== null ? baseHours + calculatedHours : baseHours || null
      }

      console.log("[v0] Horas calculadas:", calculatedHours)

      const updatePayload = isAfternoonClockOut
        ? {
            afternoon_clock_out_time: clockOutTimeISO,
            afternoon_clock_out_address: location.address,
            calculated_hours: calculatedHours,
          }
        : {
            clock_out_time: clockOutTimeISO, // Usar hora ajustada
            clock_out_latitude: location.latitude,
            clock_out_longitude: location.longitude,
            clock_out_address: location.address,
            calculated_hours: calculatedHours,
          }

      const { error: updateError } = await supabase.from("time_records").update(updatePayload).eq("id", activeRecord.id)

      if (updateError) throw updateError

      if (overtimeMinutes > 0 && recordData?.company_id) {
        const overtimeHours = overtimeMinutes / 60
        const regularHours = calculatedHours ? Math.max(0, calculatedHours - overtimeHours) : 0
        await supabase.from("overtime_records").insert({
          company_id: recordData.company_id,
          user_id: userId,
          date: new Date().toISOString().split("T")[0],
          regular_hours: regularHours,
          overtime_hours: overtimeHours,
          daytime_overtime: overtimeHours,
          nighttime_overtime: 0,
          overtime_type: "manual",
          reason: "Salida fuera de tolerancia",
          status: "pending",
        })
      }

      console.log("[v0] ✅ Fichaje de salida completado exitosamente")

      await showClockNotification(
        "✅ Fichaje de Salida",
        `Has fichado salida. Tiempo trabajado: ${hoursWorked.toFixed(2)} horas`,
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
                <span className="text-muted-foreground">
                  {effToday && effToday.source !== "center"
                  ? effToday.position
                    ? `Tu horario de hoy (Puesto ${effToday.position}):`
                    : "Tu horario de hoy:"
                  : `Horario permitido${scheduleSource === "employee" ? " (personalizado)" : ""}:`}
                </span>
                <span className="font-medium text-right">
                  {effToday && effToday.source !== "center"
                    ? effToday.is_day_off || !effToday.segments || effToday.segments.length === 0
                      ? "Día libre"
                      : effToday.segments.map((sg: { start: string; end: string }) => `${sg.start}-${sg.end}`).join(" y ")
                    : nearestCenter.shift_type === "single"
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
