import { getEffectiveScheduleCached, effectiveIsDayOff, isWithinEffectiveSegments, isWithinEffectiveAfternoon, pickEffectiveSegmentNow } from "@/lib/effective-schedule"
import { createClient } from "@/lib/supabase/client"
import { showClockNotification } from "./notification-utils"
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
}

let isNativeTrackingActive = false
let watcherId: string | null = null
let currentWorkCenterId: string | null = null

/**
 * Inicia el rastreo nativo en segundo plano usando el plugin de Capacitor
 * Este método funciona incluso cuando la app está cerrada o en segundo plano
 */
export async function startNativeBackgroundTracking(userId: string): Promise<boolean> {
  try {
    console.log("[v0] Iniciando rastreo nativo en segundo plano para:", userId)

    let BackgroundGeolocation: any
    try {
      const module = await import("@capacitor-community/background-geolocation")
      BackgroundGeolocation = module.BackgroundGeolocation
    } catch (importError) {
      console.log("[v0] Plugin BackgroundGeolocation no disponible (normal en web)")
      return false
    }

    if (!BackgroundGeolocation) {
      console.error(
        "[v0] Plugin BackgroundGeolocation no disponible. Instala @capacitor-community/background-geolocation",
      )
      return false
    }

    try {
      const permissions = await BackgroundGeolocation.requestPermissions()
      console.log("[v0] Permisos de ubicación:", permissions)

      if (!permissions || permissions.location === "denied") {
        console.error("[v0] ❌ Permisos de ubicación denegados")
        alert(
          "Para que el fichaje automático funcione, debes permitir el acceso a la ubicación 'Siempre' en la configuración de la app.",
        )
        return false
      }
    } catch (permError) {
      console.error("[v0] Error al solicitar permisos:", permError)
      return false
    }

    const supabase = createClient()
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("company_id")
      .eq("id", userId)
      .single()

    if (profileError || !profile?.company_id) {
      console.error("[v0] Usuario sin empresa asociada")
      return false
    }

    const { data: workCenters, error: centersError } = await supabase
      .from("work_centers")
      .select("*")
      .eq("company_id", profile.company_id)
      .eq("is_active", true)

    if (centersError || !workCenters || workCenters.length === 0) {
      console.error("[v0] No se encontraron centros de trabajo activos")
      return false
    }

    console.log(`[v0] Configurando rastreo para ${workCenters.length} centros de trabajo`)
    let earlyArrivalMinutes = 0
    try {
      const { data: tolerance } = await supabase
        .from("schedule_tolerance_settings")
        .select("early_arrival_threshold, enabled")
        .eq("company_id", profile.company_id)
        .is("work_center_id", null)
        .order("updated_at", { ascending: false }).limit(1)

      if (tolerance && tolerance[0] && tolerance[0].enabled) {
        earlyArrivalMinutes = tolerance[0].early_arrival_threshold || 0
      }
    } catch (toleranceError) {
      console.error("[v0] Error al obtener tolerancia:", toleranceError)
    }

    if (watcherId) {
      try {
        await BackgroundGeolocation.removeWatcher({ id: watcherId })
        console.log("[v0] Watcher anterior detenido")
      } catch (e) {
        console.log("[v0] No había watcher anterior o ya estaba detenido")
      }
    }

    if (typeof window !== "undefined") {
      localStorage.setItem("tracking_user_id", userId)
      console.log("[v0] UserId guardado en localStorage para persistencia")
    }

    await BackgroundGeolocation.addWatcher(
      {
        backgroundMessage: "Rastreando ubicación para fichaje automático",
        backgroundTitle: "Fichaje Automático Activo",
        requestPermissions: true,
        stale: false,
        distanceFilter: 20,
        stopOnTerminate: false,
        startOnBoot: true,
        desiredAccuracy: 10,
        pausesLocationUpdatesAutomatically: false,
      },
      async (location: any, error: any) => {
        if (error) {
          console.error("[v0] Error en rastreo nativo:", error)

          if (error.code === "NOT_AUTHORIZED") {
            console.error("[v0] ❌ PERMISOS DE UBICACIÓN NO AUTORIZADOS")
            console.error(
              "[v0] Por favor, ve a Configuración > Aplicaciones > Registro de Jornada > Permisos > Ubicación",
            )
            console.error("[v0] Y selecciona 'Permitir siempre'")
          }
          return
        }

        if (!location) {
          console.log("[v0] No se recibió ubicación")
          return
        }

        console.log("[v0] 📍 Nueva ubicación recibida:", {
          lat: location.latitude,
          lng: location.longitude,
          accuracy: location.accuracy,
          timestamp: new Date().toLocaleTimeString(),
        })

        let currentUserId = userId
        if (!currentUserId && typeof window !== "undefined") {
          currentUserId = localStorage.getItem("tracking_user_id") || ""
          console.log("[v0] UserId recuperado de localStorage:", currentUserId)
        }

        if (!currentUserId) {
          console.error("[v0] No hay userId disponible para procesar ubicación")
          return
        }

        let nearestCenter: WorkCenter | null = null
        let minDistance = Number.POSITIVE_INFINITY

        for (const center of workCenters) {
          const distance = calculateDistance(location.latitude, location.longitude, center.latitude, center.longitude)

          console.log(`[v0] Distancia a ${center.name}: ${Math.round(distance)}m (máx: ${center.max_distance_meters}m)`)

          if (distance <= center.max_distance_meters && distance < minDistance) {
            minDistance = distance
            nearestCenter = center as WorkCenter
          }
        }

        const now = new Date()
        const dayNames = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"]
        const currentDay = dayNames[now.getDay()]

        const isWorkingDay = nearestCenter ? nearestCenter.working_days.includes(currentDay) : false

        if (!isWorkingDay && nearestCenter) {
          console.log("[v0] No es día laborable para", nearestCenter.name)
          return
        }

        const { data: activeRecord } = await supabase
          .from("time_records")
          .select("*, work_centers(*)")
          .eq("user_id", currentUserId)
          .is("clock_out_time", null)
          .order("clock_in_time", { ascending: false })
          .limit(1)
          .single()

        if (activeRecord) {
          const activeCenter = activeRecord.work_centers as unknown as WorkCenter

          if (nearestCenter && nearestCenter.id !== activeRecord.work_center_id) {
            console.log(`[v0] ⚠️ Usuario cambió de centro: ${activeCenter.name} → ${nearestCenter.name}`)
            console.log("[v0] Fichando salida del centro anterior y entrada al nuevo centro")

            await autoClockOut(currentUserId, activeRecord.id, "Cambio de centro de trabajo")

            const currentTime = now.toTimeString().slice(0, 5)
            const isWithinSchedule = await checkIfWithinScheduleEff(currentTime, nearestCenter, earlyArrivalMinutes, currentUserId)

            if (isWithinSchedule) {
              await autoClockIn(currentUserId, nearestCenter.id, nearestCenter.name, nearestCenter, earlyArrivalMinutes)
              currentWorkCenterId = nearestCenter.id
            } else {
              console.log("[v0] RECHAZADO: Nuevo centro fuera de horario")
            }
            return
          }

          if (nearestCenter && nearestCenter.id === activeRecord.work_center_id) {
            const currentTime = now.toTimeString().slice(0, 5)
            const isWithinSchedule = await checkIfWithinScheduleEff(currentTime, activeCenter, earlyArrivalMinutes, currentUserId)

            if (!isWithinSchedule) {
              console.log("[v0] Fin de turno alcanzado, fichando salida")
              await autoClockOut(currentUserId, activeRecord.id, "Fin de turno")
              currentWorkCenterId = null
            }
            return
          }

          if (!nearestCenter) {
            console.log("[v0] Usuario alejado de todos los centros, fichando salida")
            await autoClockOut(currentUserId, activeRecord.id, "Alejado del centro")
            currentWorkCenterId = null
          }
          return
        }

        if (nearestCenter) {
          const currentTime = now.toTimeString().slice(0, 5)
          const isWithinSchedule = await checkIfWithinScheduleEff(currentTime, nearestCenter, earlyArrivalMinutes, currentUserId)

          console.log("[v0] Estado:", {
            nearestCenter: nearestCenter.name,
            distance: Math.round(minDistance),
            isWorkingDay,
            isWithinSchedule,
            currentTime,
          })

          if (isWithinSchedule) {
            console.log("[v0] Condiciones cumplidas para fichaje de ENTRADA")
            await autoClockIn(currentUserId, nearestCenter.id, nearestCenter.name, nearestCenter, earlyArrivalMinutes)
            currentWorkCenterId = nearestCenter.id
          } else {
            console.log("[v0] Cerca del centro pero FUERA DE HORARIO - Fichaje rechazado")
          }
        } else {
          console.log("[v0] No hay centros cercanos")
        }
      },
    ).then((id: string) => {
      watcherId = id
      isNativeTrackingActive = true
      console.log("[v0] ✅ Watcher iniciado con ID:", id)
      console.log("[v0] ✅ Rastreo nativo en segundo plano ACTIVO")
      console.log("[v0] ℹ️ El sistema funcionará incluso con la app cerrada")
      console.log("[v0] ℹ️ El tracking se reiniciará automáticamente al reiniciar el dispositivo")
    })

    return true
  } catch (error) {
    console.error("[v0] ❌ Error al iniciar rastreo nativo:", error)
    return false
  }
}

/**
 * Detiene el rastreo nativo en segundo plano
 */
export async function stopNativeBackgroundTracking(): Promise<void> {
  try {
    let BackgroundGeolocation: any
    try {
      const module = await import("@capacitor-community/background-geolocation")
      BackgroundGeolocation = module.BackgroundGeolocation
    } catch (importError) {
      console.log("[v0] Plugin BackgroundGeolocation no disponible")
      return
    }

    if (watcherId) {
      await BackgroundGeolocation.removeWatcher({ id: watcherId })
      console.log("[v0] Watcher detenido:", watcherId)
      watcherId = null
    }
    isNativeTrackingActive = false
    console.log("[v0] Rastreo nativo en segundo plano detenido")
  } catch (error) {
    console.error("[v0] Error al detener rastreo nativo:", error)
  }
}

/**
 * Verifica si el rastreo nativo está activo
 */
export function isNativeTrackingEnabled(): boolean {
  return isNativeTrackingActive
}

/**
 * Calcula la distancia entre dos coordenadas en metros
 */
function calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371e3
  const φ1 = (lat1 * Math.PI) / 180
  const φ2 = (lat2 * Math.PI) / 180
  const Δφ = ((lat2 - lat1) * Math.PI) / 180
  const Δλ = ((lon2 - lon1) * Math.PI) / 180

  const a = Math.sin(Δφ / 2) * Math.sin(Δφ / 2) + Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2)
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))

  return R * c
}

/**
 * Verifica si la hora actual está dentro del horario del centro
 */
function timeToMinutes(timeStr: string): number {
  const [hours, minutes] = timeStr.split(":").map(Number)
  return hours * 60 + minutes
}

async function checkIfWithinScheduleEff(currentTime: string, center: WorkCenter, earlyArrivalMinutes: number, userId: string): Promise<boolean> {
  try {
    const eff = await getEffectiveScheduleCached(userId)
    if (eff && eff.source !== "center") {
      if (effectiveIsDayOff(eff)) return false
      return isWithinEffectiveSegments(eff.segments, earlyArrivalMinutes)
    }
  } catch (e) {
    console.error("[v0] Error horario efectivo:", e)
  }
  return checkIfWithinSchedule(currentTime, center, earlyArrivalMinutes)
}

async function isWithinAfternoonEff(center: WorkCenter, tolerance: number, userId: string): Promise<boolean> {
  try {
    const eff = await getEffectiveScheduleCached(userId)
    if (eff && eff.source !== "center") return isWithinEffectiveAfternoon(eff.segments, tolerance)
  } catch (e) {
    console.error("[v0] Error ventana tarde efectiva:", e)
  }
  return isWithinAfternoonWindow(center, tolerance)
}
function checkIfWithinSchedule(currentTime: string, center: WorkCenter, earlyArrivalMinutes = 0): boolean {
  console.log("[v0] Verificando horario - Hora actual:", currentTime)
  console.log("[v0] Tipo de turno:", center.shift_type)
  console.log("[v0] Horario mañana:", center.morning_start, "-", center.morning_end)

  const currentMinutes = timeToMinutes(currentTime)
  const tolerance = Math.max(0, earlyArrivalMinutes || 0)
  const morningStart = timeToMinutes(center.morning_start) - tolerance
  const morningEnd = timeToMinutes(center.morning_end)

  if (center.shift_type === "single") {
    // Turno continuo
    const isWithin = currentMinutes >= morningStart && currentMinutes <= morningEnd
    console.log("[v0] Turno continuo - Dentro de horario:", isWithin)
    return isWithin
  } else if (center.shift_type === "split") {
    // Turno partido
    console.log("[v0] Horario tarde:", center.afternoon_start, "-", center.afternoon_end)

    const inMorningShift = currentMinutes >= morningStart && currentMinutes <= morningEnd
    const afternoonStart = center.afternoon_start ? timeToMinutes(center.afternoon_start) - tolerance : null
    const afternoonEnd = center.afternoon_end ? timeToMinutes(center.afternoon_end) : null
    const inAfternoonShift =
      afternoonStart !== null && afternoonEnd !== null && currentMinutes >= afternoonStart && currentMinutes <= afternoonEnd

    console.log("[v0] En turno mañana:", inMorningShift)
    console.log("[v0] En turno tarde:", inAfternoonShift)

    return inMorningShift || inAfternoonShift
  }

  return false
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

/**
 * Ficha entrada automáticamente
 */
async function autoClockIn(
  userId: string,
  workCenterId: string,
  workCenterName: string,
  workCenter: WorkCenter,
  earlyArrivalMinutes: number,
) {
  try {
    const vacationCheck = await checkEmployeeOnVacation(userId)
    // Rotación: tramo efectivo de hoy (nombres únicos)
    const effSchedSave = await getEffectiveScheduleCached(userId)
    const effSegSave = pickEffectiveSegmentNow(effSchedSave)
    if (vacationCheck.onVacation) {
      const details = vacationCheck.vacationDetails
      const endDate = new Date(details!.end_date).toLocaleDateString("es-ES")
      console.log(`[v0] Empleado de vacaciones hasta ${endDate}, RECHAZANDO fichaje automático`)
      await showClockNotification(
        "🏖️ Estás de Vacaciones",
        `No puedes fichar porque estás de vacaciones hasta el ${endDate}. ¡Disfruta tu descanso!`,
      )
      return
    }

    // Bloquear entrada en festivos (nacionales, regionales y locales)
    const holiday = await isTodayHolidayByUser(userId)
    if (holiday) {
      const typeLabel = holiday.type === "national" ? "nacional" : holiday.type === "regional" ? "regional" : "local"
      console.log(`[v0] autoClockIn: RECHAZADO - Hoy es festivo (${holiday.name}, ${typeLabel})`)
      await showClockNotification(
        "🎉 Hoy es Festivo",
        `Hoy no puedes fichar: ${holiday.name} (${typeLabel}). ¡Disfruta del día libre!`,
      )
      return
    }

    const now = new Date()
    const currentTime = now.toTimeString().slice(0, 5)
    const isWithinSchedule = await checkIfWithinScheduleEff(currentTime, workCenter, earlyArrivalMinutes, userId)

    if (!isWithinSchedule) {
      console.log("[v0] FICHAJE RECHAZADO - Fuera del horario laboral permitido")
      console.log("[v0] Hora actual:", currentTime)
      console.log(
        "[v0] Horario permitido:",
        workCenter.shift_type === "single"
          ? `${workCenter.morning_start}-${workCenter.morning_end}`
          : `${workCenter.morning_start}-${workCenter.morning_end} y ${workCenter.afternoon_start}-${workCenter.afternoon_end}`,
      )

      await showClockNotification(
        "⏰ Fuera de Horario",
        `No puedes fichar ahora en ${workCenterName}. Horario: ${
          workCenter.shift_type === "single"
            ? `${workCenter.morning_start}-${workCenter.morning_end}`
            : `${workCenter.morning_start}-${workCenter.morning_end} y ${workCenter.afternoon_start}-${workCenter.afternoon_end}`
        }`,
      )
      return
    }

    const dayNames = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"]
    const currentDay = dayNames[now.getDay()]

    if (!workCenter.working_days.includes(currentDay)) {
      console.log("[v0] FICHAJE RECHAZADO - No es día laborable")
      await showClockNotification(
        "📅 No es Día Laborable",
        `Hoy no puedes fichar en ${workCenterName}. Disfruta tu día libre.`,
      )
      return
    }

    const supabase = createClient()

    const today = new Date().toISOString().split("T")[0]
    const { data: existingRecord } = await supabase
      .from("time_records")
      .select("*")
      .eq("user_id", userId)
      .eq("work_center_id", workCenterId)
      .gte("clock_in_time", `${today}T00:00:00`)
      .is("clock_out_time", null)
      .single()

    if (existingRecord) {
      console.log("[v0] Ya existe un registro activo del día, no se crea uno nuevo")
      return
    }

    const { data: latestRecord } = await supabase
      .from("time_records")
      .select("*")
      .eq("user_id", userId)
      .eq("work_center_id", workCenterId)
      .gte("clock_in_time", `${today}T00:00:00`)
      .order("clock_in_time", { ascending: false })
      .limit(1)
      .single()

    if (latestRecord) {
      if (workCenter.shift_type === "split" && !latestRecord.afternoon_clock_in_time) {
        if (!(await isWithinAfternoonEff(workCenter, earlyArrivalMinutes, userId))) {
          console.log("[v0] Aún no es horario de tarde, no se registra entrada de tarde")
          return
        }
        const { error } = await supabase
          .from("time_records")
          .update({
            afternoon_clock_in_time: new Date().toISOString(),
          })
          .eq("id", latestRecord.id)

        if (error) {
          console.error("[v0] Error al fichar entrada de tarde:", error)
          return
        }

        console.log("[v0] ✅ Fichaje de ENTRADA de tarde automático realizado exitosamente")
        await showClockNotification("✅ Entrada Fichada (Tarde)", `Has fichado entrada en ${workCenterName}`)
        return
      }

      console.log("[v0] Registro del día ya existe, no se crea uno nuevo")
      return
    }

    const clockInHour = now.getHours()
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

    const { error } = await supabase.from("time_records").insert({
      user_id: userId,
      work_center_id: workCenterId,
      clock_in_time: new Date().toISOString(),
      scheduled_shift_start: effSegSave ? effSegSave.start : scheduledShiftStart,
      scheduled_shift_end: effSegSave ? effSegSave.end : scheduledShiftEnd,
      shift_type: shiftType,
    })

    if (error) {
      console.error("[v0] Error al fichar entrada:", error)
      return
    }

    console.log("[v0] ✅ Fichaje de ENTRADA automático realizado exitosamente")
    await showClockNotification("✅ Entrada Fichada", `Has fichado entrada en ${workCenterName}`)
  } catch (error) {
    console.error("[v0] Error en autoClockIn:", error)
  }
}

/**
 * Ficha salida automáticamente
 */
async function autoClockOut(userId: string, recordId: string, reason: string) {
  try {
    const supabase = createClient()

    const { error } = await supabase
      .from("time_records")
      .update({
        clock_out_time: new Date().toISOString(),
      })
      .eq("id", recordId)

    if (error) {
      console.error("[v0] Error al fichar salida:", error)
      return
    }

    console.log(`[v0] ✅ Fichaje de SALIDA automático realizado (${reason})`)
    await showClockNotification("✅ Salida Fichada", `Has fichado salida. Motivo: ${reason}`)
  } catch (error) {
    console.error("[v0] Error en autoClockOut:", error)
  }
}

