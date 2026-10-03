import { getEffectiveScheduleCached, effectiveIsDayOff, isWithinEffectiveSegments, isWithinEffectiveAfternoon, pickEffectiveSegmentNow } from "@/lib/effective-schedule"
import { Geolocation } from "@capacitor/geolocation"
import { App } from "@capacitor/app"
import { Capacitor } from "@capacitor/core"
import LocationService from "@/lib/native-location-service"
import { createClient } from "./supabase/client"
import { showClockNotification } from "./notification-utils"
import {
  startNativeBackgroundTracking,
  stopNativeBackgroundTracking,
  isNativeTrackingEnabled,
} from "./native-background-tracking"
import { checkEmployeeOnVacation } from "./vacation-utils"
import { isTodayHolidayByUser } from "./holiday-utils"

interface WorkCenter {
  id: string
  name: string
  latitude: number
  longitude: number
  max_distance_meters: number
  working_days: string[]
  shift_type: "single" | "split"
  morning_start: string
  morning_end: string
  afternoon_start: string | null
  afternoon_end: string | null
  max_daily_hours?: string
}

// Calcular distancia entre dos puntos GPS (en metros)
function calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371e3 // Radio de la Tierra en metros
  const φ1 = (lat1 * Math.PI) / 180
  const φ2 = (lat2 * Math.PI) / 180
  const Δφ = ((lat2 - lat1) * Math.PI) / 180
  const Δλ = ((lon2 - lon1) * Math.PI) / 180

  const a = Math.sin(Δφ / 2) * Math.sin(Δφ / 2) + Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2)
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))

  return R * c
}

// Verificar si está dentro del horario permitido
function timeToMinutes(timeStr: string): number {
  const [hours, minutes] = timeStr.split(":").map(Number)
  return hours * 60 + minutes
}

function isWithinSchedule(center: WorkCenter, earlyArrivalMinutes = 0): boolean {
  const now = new Date()
  const currentMinutes = now.getHours() * 60 + now.getMinutes()
  const tolerance = Math.max(0, earlyArrivalMinutes || 0)

  console.log("[v0] Verificando horario - Hora actual:", now.toTimeString().slice(0, 5))
  console.log("[v0] Tipo de turno:", center.shift_type)
  console.log("[v0] Horario mañana:", center.morning_start, "-", center.morning_end)

  const morningStart = timeToMinutes(center.morning_start) - tolerance
  const morningEnd = timeToMinutes(center.morning_end)

  if (center.shift_type === "single") {
    const isWithin = currentMinutes >= morningStart && currentMinutes <= morningEnd
    console.log("[v0] Turno continuo - Dentro de horario:", isWithin)
    return isWithin
  } else {
    console.log("[v0] Horario tarde:", center.afternoon_start, "-", center.afternoon_end)
    const inMorning = currentMinutes >= morningStart && currentMinutes <= morningEnd
    const afternoonStart = center.afternoon_start ? timeToMinutes(center.afternoon_start) - tolerance : null
    const afternoonEnd = center.afternoon_end ? timeToMinutes(center.afternoon_end) : null
    const inAfternoon =
      afternoonStart !== null && afternoonEnd !== null && currentMinutes >= afternoonStart && currentMinutes <= afternoonEnd

    console.log("[v0] En turno mañana:", inMorning)
    console.log("[v0] En turno tarde:", inAfternoon)

    return inMorning || inAfternoon
  }
}

function isWithinAfternoonWindow(center: WorkCenter, earlyArrivalMinutes = 0): boolean {
  if (center.shift_type !== "split" || !center.afternoon_start || !center.afternoon_end) {
    return false
  }
  const now = new Date()
  const currentMinutes = now.getHours() * 60 + now.getMinutes()
  const tolerance = Math.max(0, earlyArrivalMinutes || 0)
  const afternoonStart = timeToMinutes(center.afternoon_start) - tolerance
  const afternoonEnd = timeToMinutes(center.afternoon_end)
  return currentMinutes >= afternoonStart && currentMinutes <= afternoonEnd
}

// Verificar si es día laborable
function isWorkingDay(center: WorkCenter): boolean {
  const now = new Date()
  const dayNames = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"]
  const currentDay = dayNames[now.getDay()]
  return center.working_days.includes(currentDay)
}

// Obtener dirección desde coordenadas
async function getAddressFromCoords(latitude: number, longitude: number): Promise<string> {
  try {
    const response = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}`,
    )
    const data = await response.json()
    return data.display_name || `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`
  } catch {
    return `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`
  }
}

// Fichar automáticamente
let isProcessingClockIn = false

async function autoClockIn(
  userId: string,
  workCenter: WorkCenter,
  latitude: number,
  longitude: number,
  earlyArrivalMinutes: number,
) {
  if (isProcessingClockIn) {
    console.log("[v0] Auto-fichaje: Ya hay un fichaje en proceso, cancelando")
    return { success: false, reason: "processing_in_progress" }
  }

  isProcessingClockIn = true

  try {
    console.log("[v0] Auto-fichaje: Iniciando fichaje automático en", workCenter.name)

    const effSched = await getEffectiveScheduleCached(userId)
    const effMode = !!effSched && effSched.source !== "center"
    if (effMode
      ? effectiveIsDayOff(effSched!) || !isWithinEffectiveSegments(effSched!.segments, earlyArrivalMinutes)
      : !isWithinSchedule(workCenter, earlyArrivalMinutes)) {
      const now = new Date()
      const currentTimeStr = now.toTimeString().slice(0, 5)
      console.log("[v0] Auto-fichaje: RECHAZADO - Fuera del horario laboral permitido. Hora actual:", currentTimeStr)
      await showClockNotification(
        "⏰ Fuera de Horario",
        `No puedes fichar ahora. El horario de ${workCenter.name} es ${
          workCenter.shift_type === "single"
            ? `${workCenter.morning_start}-${workCenter.morning_end}`
            : `${workCenter.morning_start}-${workCenter.morning_end} y ${workCenter.afternoon_start}-${workCenter.afternoon_end}`
        }`,
      )
      return { success: false, reason: "outside_schedule" }
    }

    if (effMode
      ? effectiveIsDayOff(effSched!)
      : !isWorkingDay(workCenter)) {
      console.log("[v0] Auto-fichaje: RECHAZADO - No es día laborable")
      await showClockNotification(
        "📅 No es Día Laborable",
        `Hoy no puedes fichar en ${workCenter.name}. Disfruta tu día libre.`,
      )
      return { success: false, reason: "not_working_day" }
    }

    const vacationCheck = await checkEmployeeOnVacation(userId)
    if (vacationCheck.onVacation) {
      const details = vacationCheck.vacationDetails
      const startDate = new Date(details!.start_date).toLocaleDateString("es-ES")
      const endDate = new Date(details!.end_date).toLocaleDateString("es-ES")
      console.log(`[v0] Auto-fichaje: Empleado de vacaciones (${startDate} - ${endDate}), cancelando fichaje`)
      await showClockNotification(
        "🏖️ Estás de Vacaciones",
        `No puedes fichar porque estás de vacaciones hasta el ${endDate}. ¡Disfruta tu descanso!`,
      )
      return { success: false, reason: "on_vacation" }
    }

    // Bloquear entrada en festivos (nacionales, regionales y locales)
    const holiday = await isTodayHolidayByUser(userId)
    if (holiday) {
      const typeLabel = holiday.type === "national" ? "nacional" : holiday.type === "regional" ? "regional" : "local"
      console.log(`[v0] Auto-fichaje: RECHAZADO - Hoy es festivo (${holiday.name}, ${typeLabel})`)
      await showClockNotification(
        "🎉 Hoy es Festivo",
        `Hoy no puedes fichar: ${holiday.name} (${typeLabel}). ¡Disfruta del día libre!`,
      )
      return { success: false, reason: "holiday" }
    }

    const supabase = createClient()

    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const todayISO = today.toISOString()

    const { data: existingRecords } = await supabase
      .from("time_records")
      .select("*")
      .eq("user_id", userId)
      .eq("work_center_id", workCenter.id)
      .gte("clock_in_time", todayISO)
      .order("clock_in_time", { ascending: false })
      .limit(1)

    if (existingRecords && existingRecords.length > 0) {
      const existingRecord = existingRecords[0]

      if (!existingRecord.clock_out_time) {
        console.log("[v0] Auto-fichaje: Ya existe un registro activo de hoy, no se crea uno nuevo")
        return { success: false, reason: "already_clocked_in_today" }
      }

      if (workCenter.shift_type === "split" && !existingRecord.afternoon_clock_in_time) {
        if (effMode
        ? !isWithinEffectiveAfternoon(effSched!.segments, earlyArrivalMinutes)
        : !isWithinAfternoonWindow(workCenter, earlyArrivalMinutes)) {
          console.log("[v0] Auto-fichaje: Aún no es horario de tarde, no se registra entrada de tarde")
          return { success: false, reason: "not_afternoon_window" }
        }

        const adjustedClockInTime = new Date()

        const address = await getAddressFromCoords(latitude, longitude)
        const { error } = await supabase
          .from("time_records")
          .update({
            afternoon_clock_in_time: adjustedClockInTime.toISOString(),
            afternoon_clock_in_address: address,
          })
          .eq("id", existingRecord.id)

        if (error) {
          console.error("[v0] Auto-fichaje: Error al registrar entrada de tarde:", error)
          return { success: false, reason: "database_error", error }
        }

        await showClockNotification(
          "✅ Fichaje de Entrada Automático (Tarde)",
          `Has fichado entrada en ${workCenter.name}`,
        )

        return { success: true, workCenter: workCenter.name }
      }

      console.log("[v0] Auto-fichaje: Registro del día ya existe, no se crea uno nuevo")
      return { success: false, reason: "already_clocked_in_today" }
    }

    const clockInTime = new Date()
    const clockInHour = clockInTime.getHours()
    const isMorningShift = clockInHour < 14

    let scheduledShiftStart: string
    let scheduledShiftEnd: string
    let shiftType: string

    if (workCenter.shift_type === "single") {
      scheduledShiftStart = workCenter.morning_start
      scheduledShiftEnd = workCenter.morning_end
      shiftType = "morning"
    } else {
      if (isMorningShift) {
        scheduledShiftStart = workCenter.morning_start
        scheduledShiftEnd = workCenter.morning_end
        shiftType = "morning"
      } else {
        scheduledShiftStart = workCenter.afternoon_start || workCenter.morning_start
        scheduledShiftEnd = workCenter.afternoon_end || workCenter.morning_end
        shiftType = "afternoon"
      }
    }

    // Rotación: tramo efectivo de hoy (nombres únicos)
    const effSchedSave = await getEffectiveScheduleCached(userId)
    const effSegSave = pickEffectiveSegmentNow(effSchedSave)
    const adjustedClockInTime = new Date()
    console.log("[v0] Auto-fichaje entrada - Usando hora real:", adjustedClockInTime.toISOString())

    const address = await getAddressFromCoords(latitude, longitude)

    const { error } = await supabase.from("time_records").insert({
      user_id: userId,
      work_center_id: workCenter.id,
      clock_in_time: adjustedClockInTime.toISOString(), // Usar hora ajustada
      clock_in_latitude: latitude,
      clock_in_longitude: longitude,
      clock_in_address: address,
      scheduled_shift_start: effSegSave ? effSegSave.start : scheduledShiftStart,
      scheduled_shift_end: effSegSave ? effSegSave.end : scheduledShiftEnd,
      shift_type: shiftType,
    })

    if (error) {
      console.error("[v0] Auto-fichaje: Error al crear registro:", error)
      return { success: false, reason: "database_error", error }
    }

    console.log("[v0] Auto-fichaje: ✅ Fichaje automático completado exitosamente")

    await showClockNotification("✅ Fichaje de Entrada Automático", `Has fichado entrada en ${workCenter.name}`)

    return { success: true, workCenter: workCenter.name }
  } catch (error) {
    console.error("[v0] Auto-fichaje: Error inesperado:", error)
    return { success: false, reason: "unexpected_error", error }
  } finally {
    setTimeout(() => {
      isProcessingClockIn = false
    }, 2000)
  }
}

// Fichar salida automáticamente
async function autoClockOut(userId: string, activeRecord: any, latitude: number, longitude: number) {
  try {
    console.log("[v0] Auto-fichaje: Iniciando fichaje de salida automático")

    const supabase = createClient()

    const { data: recordData } = await supabase
      .from("time_records")
      .select("scheduled_shift_end")
      .eq("id", activeRecord.id)
      .single()

    const clockOutTime = new Date()

    if (recordData?.scheduled_shift_end) {
      const [endHour, endMinute] = recordData.scheduled_shift_end.split(":").map(Number)
      const scheduledEndTime = new Date()
      scheduledEndTime.setHours(endHour, endMinute, 0, 0)

      const timeDiffMinutes = (clockOutTime.getTime() - scheduledEndTime.getTime()) / (1000 * 60)

      console.log("[v0] Auto-fichaje salida - Diferencia con hora programada:", timeDiffMinutes, "minutos")

      // Si es la hora programada o posterior, ajustar a la hora programada
      if (timeDiffMinutes >= -15 && timeDiffMinutes <= 15) {
        clockOutTime.setHours(endHour, endMinute, 0, 0)
        console.log("[v0] Auto-fichaje salida - Ajustando a hora programada:", recordData.scheduled_shift_end)
      } else if (timeDiffMinutes > 15 && timeDiffMinutes <= 240) {
        // No permitir horas extras automáticas
        clockOutTime.setHours(endHour, endMinute, 0, 0)
        console.log(
          "[v0] Auto-fichaje salida - Limitando a hora programada (sin horas extras):",
          recordData.scheduled_shift_end,
        )
      }
    }

    const clockOutTimeISO = clockOutTime.toISOString()

    const { data: workCenterData, error: centerError } = await supabase
      .from("work_centers")
      .select("max_daily_hours, shift_type, morning_start, morning_end, afternoon_start, afternoon_end, name")
      .eq("id", activeRecord.work_center_id)
      .single()

    if (centerError) {
      console.error("[v0] Auto-fichaje: Error al obtener centro de trabajo:", centerError)
      return { success: false, reason: "work_center_error", error: centerError }
    }

    // Calcular horas que se van a trabajar
    const clockInDate = new Date(activeRecord.clock_in_time)
    const clockOutDate = new Date(clockOutTimeISO)
    const hoursWorked = (clockOutDate.getTime() - clockInDate.getTime()) / (1000 * 60 * 60)

    console.log("[v0] Auto-fichaje: Horas trabajadas:", hoursWorked)
    console.log("[v0] Auto-fichaje: Límite máximo diario:", workCenterData.max_daily_hours)

    // Validar que no exceda el máximo de horas diarias
    if (workCenterData.max_daily_hours && hoursWorked > Number(workCenterData.max_daily_hours)) {
      console.log("[v0] Auto-fichaje: Excede el límite de horas diarias, cancelando fichaje automático")
      return {
        success: false,
        reason: "exceeds_daily_limit",
        message: `No se puede fichar salida: excede el límite de ${workCenterData.max_daily_hours}h diarias`,
      }
    }

    // Calcular duración máxima del turno
    let maxShiftHours = 0
    if (workCenterData.shift_type === "single") {
      const [startH, startM] = workCenterData.morning_start.split(":").map(Number)
      const [endH, endM] = workCenterData.morning_end.split(":").map(Number)
      maxShiftHours = endH - startH + (endM - startM) / 60
    } else {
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

    console.log("[v0] Auto-fichaje: Duración máxima del turno:", maxShiftHours)

    // Validar que no exceda la duración del turno (con margen de 0.5h)
    if (hoursWorked > maxShiftHours + 0.5) {
      console.log("[v0] Auto-fichaje: Excede la duración del turno, cancelando fichaje automático")
      return {
        success: false,
        reason: "exceeds_shift_duration",
        message: `No se puede fichar salida: excede la duración del turno (${maxShiftHours.toFixed(1)}h)`,
      }
    }

    // Obtener dirección
    const address = await getAddressFromCoords(latitude, longitude)

    // Calcular horas trabajadas
    const { data: calculatedData } = await supabase.rpc("calculate_worked_hours", {
      clock_in_time: activeRecord.clock_in_time,
      clock_out_time: clockOutTimeISO,
      work_center_id: activeRecord.work_center_id,
    })

    const calculatedHours = calculatedData || null

    // Actualizar registro con salida
    const { error } = await supabase
      .from("time_records")
      .update({
        clock_out_time: clockOutTimeISO, // Usar hora ajustada
        clock_out_latitude: latitude,
        clock_out_longitude: longitude,
        clock_out_address: address,
        calculated_hours: calculatedHours,
      })
      .eq("id", activeRecord.id)

    if (error) {
      console.error("[v0] Auto-fichaje: Error al registrar salida:", error)
      return { success: false, reason: "database_error", error }
    }

    console.log("[v0] Auto-fichaje: Fichaje de salida automático completado exitosamente")

    await showClockNotification(
      "✅ Fichaje de Salida Automático",
      `Has fichado salida en ${workCenterData.name}. Tiempo trabajado: ${hoursWorked.toFixed(2)} horas`,
    )

    return { success: true }
  } catch (error) {
    console.error("[v0] Auto-fichaje: Error inesperado en salida:", error)
    return { success: false, reason: "unexpected_error", error }
  }
}

// Verificar ubicación y fichar si es necesario
let lastCheckTime: Date | null = null
let lastCheckResult: string | null = null

export function getLastCheckInfo() {
  return {
    lastCheckTime,
    lastCheckResult,
  }
}

async function getCurrentPosition(): Promise<{ latitude: number; longitude: number }> {
  try {
    // Intentar usar Capacitor Geolocation primero
    const position = await Geolocation.getCurrentPosition({
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 0,
    })
    return {
      latitude: position.coords.latitude,
      longitude: position.coords.longitude,
    }
  } catch (capacitorError) {
    console.log("[v0] Capacitor Geolocation no disponible, usando API del navegador:", capacitorError)

    // Fallback a la API del navegador
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error("Geolocalización no disponible en este dispositivo"))
        return
      }

      navigator.geolocation.getCurrentPosition(
        (position) => {
          resolve({
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
          })
        },
        (error) => {
          reject(error)
        },
        {
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 0,
        },
      )
    })
  }
}

async function requestLocationPermissions(): Promise<void> {
  try {
    await Geolocation.requestPermissions()
    console.log("[v0] Permisos de ubicación solicitados vía Capacitor")
  } catch (capacitorError) {
    console.log("[v0] Capacitor Geolocation no disponible, usando API del navegador")
    // El navegador pedirá permisos automáticamente al llamar getCurrentPosition
  }
}

async function getEarlyArrivalMinutes(companyId: string): Promise<number> {
  try {
    const supabase = createClient()
    const { data, error } = await supabase
      .from("schedule_tolerance_settings")
      .select("early_arrival_threshold, enabled")
      .eq("company_id", companyId)
      .is("work_center_id", null)
      .order("updated_at", { ascending: false }).limit(1)

    if (error && error.code !== "PGRST116") {
      console.error("[v0] Error al obtener tolerancia:", error)
    }

    if (data && data[0] && data[0].enabled) {
      return data[0].early_arrival_threshold || 0
    }
  } catch (error) {
    console.error("[v0] Error leyendo tolerancia:", error)
  }
  return 0
}

export async function checkLocationAndAutoClockIn(userId: string): Promise<{
  success: boolean
  reason?: string
  workCenter?: string
  action?: "clock_in" | "clock_out"
}> {
  try {
    lastCheckTime = new Date()

    console.log("[v0] Auto-fichaje: Verificando ubicación para usuario", userId)

    const position = await getCurrentPosition()
    const userLat = position.latitude
    const userLon = position.longitude

    console.log("[v0] Auto-fichaje: Ubicación obtenida:", userLat, userLon)

    const supabase = createClient()

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("company_id")
      .eq("id", userId)
      .single()

    if (profileError || !profile?.company_id) {
      console.log("[v0] Auto-fichaje: Usuario sin empresa asociada")
      lastCheckResult = "Usuario sin empresa"
      return { success: false, reason: "no_company" }
    }

    const companyId = profile.company_id

    const { data: activeRecord } = await supabase
      .from("time_records")
      .select("*, work_centers(*)")
      .eq("user_id", userId)
      .eq("company_id", companyId)
      .is("clock_out_time", null)
      .single()

    const earlyArrivalMinutes = await getEarlyArrivalMinutes(companyId)

    // Obtener centros de trabajo
    const { data: workCenters, error } = await supabase
      .from("work_centers")
      .select("*")
      .eq("company_id", companyId)
      .eq("is_active", true)

    if (error || !workCenters || workCenters.length === 0) {
      console.log("[v0] Auto-fichaje: No hay centros de trabajo disponibles")
      lastCheckResult = "No hay centros de trabajo"
      return { success: false, reason: "no_work_centers" }
    }

    // Buscar centro más cercano dentro del rango
    let nearestCenter: WorkCenter | null = null
    let minDistance = Number.POSITIVE_INFINITY

    for (const center of workCenters) {
      const distance = calculateDistance(userLat, userLon, center.latitude, center.longitude)
      console.log(
        `[v0] Auto-fichaje: Distancia a ${center.name}: ${Math.round(distance)}m (máx: ${center.max_distance_meters}m)`,
      )

      if (distance <= center.max_distance_meters && distance < minDistance) {
        minDistance = distance
        nearestCenter = center as WorkCenter
      }
    }

    if (activeRecord) {
      const workCenter = activeRecord.work_centers as unknown as WorkCenter

      // Verificar si debe fichar salida por alejarse del centro
      if (!nearestCenter || nearestCenter.id !== activeRecord.work_center_id) {
        console.log("[v0] Auto-fichaje: Usuario alejado del centro, fichando salida automática por ubicación")
        lastCheckResult = "Fichando salida (alejado del centro)"
        const result = await autoClockOut(userId, activeRecord, userLat, userLon)
        return { ...result, action: "clock_out" }
      }

      if (shouldClockOutByTime(workCenter, activeRecord.clock_in_time)) {
        console.log("[v0] Auto-fichaje: Fin de turno alcanzado, fichando salida automática por tiempo")
        lastCheckResult = "Fichando salida (fin de turno)"
        const result = await autoClockOut(userId, activeRecord, userLat, userLon)
        return { ...result, action: "clock_out" }
      }

      console.log("[v0] Auto-fichaje: Usuario ya fichado y dentro del centro, sin necesidad de fichar salida")
      lastCheckResult = `Ya fichado en ${workCenter.name}`
      return { success: false, reason: "already_clocked_in" }
    }

    if (!nearestCenter) {
      console.log("[v0] Auto-fichaje: No hay centros cercanos")
      lastCheckResult = "No hay centros cercanos"
      return { success: false, reason: "not_near_work_center" }
    }

    console.log("[v0] Auto-fichaje: Centro cercano encontrado:", nearestCenter.name, "a", Math.round(minDistance), "m")

    // Verificar día laborable
    const effCaller = await getEffectiveScheduleCached(userId)
      const effMode = !!effCaller && effCaller.source !== "center"
      if (effMode
        ? effectiveIsDayOff(effCaller!)
        : !isWorkingDay(nearestCenter)) {
      console.log("[v0] Auto-fichaje: No es día laborable")
      lastCheckResult = `Cerca de ${nearestCenter.name} pero no es día laborable`
      return { success: false, reason: "not_working_day" }
    }

    // Verificar horario
    if (effMode
        ? !isWithinEffectiveSegments(effCaller!.segments, earlyArrivalMinutes)
        : !isWithinSchedule(nearestCenter, earlyArrivalMinutes)) {
      const now = new Date()
      const currentTimeStr = now.toTimeString().slice(0, 5)
      console.log("[v0] Auto-fichaje: Fuera de horario. Hora actual:", currentTimeStr)
      lastCheckResult = `Cerca de ${nearestCenter.name} pero fuera de horario (${currentTimeStr})`
      return { success: false, reason: "outside_schedule" }
    }

    // Fichar entrada automáticamente
    console.log("[v0] Auto-fichaje: ✅ Todas las condiciones cumplidas, fichando entrada")
    lastCheckResult = `Fichando entrada en ${nearestCenter.name}`
    const result = await autoClockIn(userId, nearestCenter, userLat, userLon, earlyArrivalMinutes)

    if (result.success) {
      lastCheckResult = `✅ Fichado entrada en ${nearestCenter.name}`
    } else {
      lastCheckResult = `❌ Error al fichar: ${result.reason}`
    }

    return { ...result, action: "clock_in" }
  } catch (error) {
    console.error("[v0] Auto-fichaje: Error al verificar ubicación:", error)
    lastCheckResult = `Error: ${error}`
    return { success: false, reason: "location_error" }
  }
}

// Verificar si se debe fichar salida por fin de turno
function shouldClockOutByTime(center: WorkCenter, clockInTime: string): boolean {
  const now = new Date()
  const currentTimeStr = now.toTimeString().slice(0, 5) // HH:MM

  console.log("[v0] Auto-fichaje: Verificando si debe fichar salida por tiempo")
  console.log("[v0] - Hora actual:", currentTimeStr)

  if (center.shift_type === "single") {
    const shouldClockOut = currentTimeStr >= center.morning_end
    console.log("[v0] - Turno único, fin:", center.morning_end, "¿Debe fichar salida?", shouldClockOut)
    return shouldClockOut
  } else {
    if (center.afternoon_end) {
      const shouldClockOut = currentTimeStr >= center.afternoon_end
      console.log("[v0] - Turno partido, fin tarde:", center.afternoon_end, "¿Debe fichar salida?", shouldClockOut)
      return shouldClockOut
    } else {
      // Si no hay turno de tarde, usar fin de mañana
      const shouldClockOut = currentTimeStr >= center.morning_end
      console.log(
        "[v0] - Turno partido sin tarde, fin mañana:",
        center.morning_end,
        "¿Debe fichar salida?",
        shouldClockOut,
      )
      return shouldClockOut
    }
  }
}

// Iniciar rastreo en segundo plano
export async function startBackgroundTracking(userId: string): Promise<boolean> {
  try {
    console.log("[v0] Iniciando rastreo en segundo plano para usuario", userId)

    if (Capacitor.isNativePlatform()) {
      try {
        const supabase = createClient()
        // Leer credenciales de la instancia del cliente (funciona aunque no haya .env.local)
        const supabaseUrl = (supabase as any).supabaseUrl || process.env.NEXT_PUBLIC_SUPABASE_URL || ""
        const supabaseKey = (supabase as any).supabaseKey || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ""

        if (supabaseUrl && supabaseKey) {
          const { data: profile } = await supabase.from("profiles").select("company_id").eq("id", userId).single()

          if (profile?.company_id) {
            await LocationService.configureService({
              userId,
              companyId: profile.company_id,
              supabaseUrl,
              supabaseKey,
            })
            await LocationService.setAutoClockEnabled({ enabled: true })
            await LocationService.startService()
            console.log("[v0] ✅ Servicio nativo de ubicación iniciado")
          }
        }
      } catch (nativeError) {
        console.log("[v0] ⚠️ No se pudo iniciar el servicio nativo:", nativeError)
      }
    }

    console.log("[v0] Intentando iniciar rastreo nativo en segundo plano...")
    const nativeStarted = await startNativeBackgroundTracking(userId)

    if (nativeStarted) {
      console.log("[v0] ✅ Rastreo nativo iniciado exitosamente")
      console.log("[v0] ℹ️ El sistema funcionará en segundo plano incluso con la app cerrada")
      return true
    }

    console.log("[v0] ⚠️ Rastreo nativo no disponible, usando rastreo basado en JavaScript")
    console.log("[v0] ℹ️ Nota: El rastreo JavaScript solo funciona cuando la app está abierta")
    // Limpiar solo el rastreo JS anterior (NO apagar el servicio nativo)
    if (typeof window !== "undefined" && (window as any).__backgroundTrackingInterval) {
      clearInterval((window as any).__backgroundTrackingInterval)
      delete (window as any).__backgroundTrackingInterval
    }
    const trackingInterval = setInterval(async () => {
      console.log("[v0] ⏰ Verificación periódica de ubicación (cada 30s)")
      await checkLocationAndAutoClockIn(userId)
    }, 30 * 1000)

    if (typeof window !== "undefined") {
      ;(window as any).__backgroundTrackingInterval = trackingInterval
      ;(window as any).__backgroundTrackingUserId = userId
    }

    if (typeof document !== "undefined") {
      const visibilityHandler = async () => {
        if (document.visibilityState === "visible") {
          console.log("[v0] 📱 App visible en navegador, verificando ubicación")
          await checkLocationAndAutoClockIn(userId)
        }
      }
      document.addEventListener("visibilitychange", visibilityHandler)
      ;(window as any).__visibilityHandler = visibilityHandler
    }

    try {
      const appStateListener = await App.addListener("appStateChange", async (state) => {
        console.log("[v0] 📱 Estado de app cambió:", state.isActive ? "ACTIVA" : "EN SEGUNDO PLANO")
        if (state.isActive) {
          console.log("[v0] 🔄 App volvió al primer plano, verificando ubicación inmediatamente")
          await checkLocationAndAutoClockIn(userId)
        }
      })
      ;(window as any).__appStateListener = appStateListener
      console.log("[v0] ✅ Listener de estado de app de Capacitor registrado")
    } catch (appError) {
      console.log("[v0] ⚠️ No se pudo registrar listener de Capacitor App (probablemente en navegador):", appError)
    }

    try {
      const resumeListener = await App.addListener("resume", async () => {
        console.log("[v0] 🔄 App resumida desde segundo plano, verificando ubicación")
        await checkLocationAndAutoClockIn(userId)
      })
      ;(window as any).__resumeListener = resumeListener
      console.log("[v0] ✅ Listener de resume de app registrado")
    } catch (resumeError) {
      console.log("[v0] ⚠️ No se pudo registrar listener de resume:", resumeError)
    }

    console.log("[v0] 🚀 Ejecutando verificación inicial inmediata")
    await checkLocationAndAutoClockIn(userId)

    console.log("[v0] ✅ Rastreo en segundo plano iniciado exitosamente")
    console.log("[v0] ℹ️ El sistema verificará ubicación:")
    console.log("[v0]   - Cada 30 segundos automáticamente")
    console.log("[v0]   - Cuando abras la app")
    console.log("[v0]   - Cuando la app vuelva al primer plano")
    return true
  } catch (error) {
    console.error("[v0] Error al iniciar rastreo en segundo plano:", error)
    return true
  }
}

// Detener rastreo en segundo plano
export function stopBackgroundTracking(): void {
  if (isNativeTrackingEnabled()) {
    console.log("[v0] Deteniendo rastreo nativo...")
    stopNativeBackgroundTracking()
  }

  if (Capacitor.isNativePlatform()) {
    LocationService.setAutoClockEnabled({ enabled: false }).catch(() => {})
    LocationService.stopService().catch(() => {})
  }

  if (typeof window !== "undefined") {
    if ((window as any).__backgroundTrackingInterval) {
      clearInterval((window as any).__backgroundTrackingInterval)
      delete (window as any).__backgroundTrackingInterval
      console.log("[v0] Intervalo de rastreo detenido")
    }

    if ((window as any).__visibilityHandler && typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", (window as any).__visibilityHandler)
      delete (window as any).__visibilityHandler
      console.log("[v0] Listener de visibilidad eliminado")
    }

    if ((window as any).__appStateListener) {
      ;(window as any).__appStateListener.remove()
      delete (window as any).__appStateListener
      console.log("[v0] Listener de estado de app eliminado")
    }

    if ((window as any).__resumeListener) {
      ;(window as any).__resumeListener.remove()
      delete (window as any).__resumeListener
      console.log("[v0] Listener de resume eliminado")
    }

    delete (window as any).__backgroundTrackingUserId
  }

  lastCheckTime = null
  lastCheckResult = null
}

export async function checkLocationNow(): Promise<void> {
  if (typeof window !== "undefined" && (window as any).__backgroundTrackingUserId) {
    const userId = (window as any).__backgroundTrackingUserId
    console.log("[v0] 🔍 Verificación manual de ubicación solicitada")
    await checkLocationAndAutoClockIn(userId)
  } else {
    console.log("[v0] ⚠️ No hay rastreo activo para verificar")
  }
}

