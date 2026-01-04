"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Clock, MapPin, LogIn, LogOutIcon, Loader2, AlertCircle, CheckCircle2 } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { toast } from "sonner"
import { Capacitor } from "@capacitor/core"
import { GeolocationConsentModal } from "@/components/geolocation-consent-modal"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { reverseGeocode } from "@/lib/geolocation/reverse-geocode"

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
  const [companyId, setCompanyId] = useState<string | null>(null)
  const [isVerifyingLocation, setIsVerifyingLocation] = useState(false)
  const [todayHoliday, setTodayHoliday] = useState<{ name: string; allowWork: boolean } | null>(null)
  const [showConsentModal, setShowConsentModal] = useState(false)
  const [hasConsent, setHasConsent] = useState<boolean | null>(null) // null = no verificado, true = aceptado, false = rechazado
  const [workModality, setWorkModality] = useState<"presencial" | "remoto" | "hibrido">("presencial")
  const [breakMinutes, setBreakMinutes] = useState(0)
  const [isSplitShift, setIsSplitShift] = useState(false)

  const SCHEDULE_TOLERANCE_MINUTES = 60

  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentTime(new Date())
    }, 1000)

    return () => clearInterval(interval)
  }, [])

  useEffect(() => {
    const fetchCompanyId = async () => {
      if (!userId) return
      const supabase = createClient()
      const { data: profile } = await supabase.from("profiles").select("company_id").eq("id", userId).single()

      if (profile) {
        setCompanyId(profile.company_id)
        await checkGeolocationConsent(profile.company_id)
      }
    }
    fetchCompanyId()
  }, [userId])

  const checkGeolocationConsent = async (companyId: string) => {
    console.log("[v0] Verificando consentimiento de geolocalización...")
    const supabase = createClient()
    const { data, error } = await supabase
      .from("geolocation_consents")
      .select("consent_given, valid")
      .eq("user_id", userId)
      .eq("company_id", companyId)
      .eq("valid", true)
      .order("created_at", { ascending: false })
      .limit(1)

    console.log("[v0] Resultado de verificación de consentimiento:", { data, error })

    if (data && data.length > 0) {
      setHasConsent(data[0].consent_given)
      console.log("[v0] Consentimiento encontrado:", data[0].consent_given ? "ACEPTADO" : "RECHAZADO")
    } else {
      setHasConsent(null)
      console.log("[v0] No se encontró consentimiento, estableciendo hasConsent=null (sin verificar)")
    }
  }

  useEffect(() => {
    if (!companyId) return

    const supabase = createClient()

    const channel = supabase
      .channel("work-centers-changes")
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "work_centers",
          filter: `company_id=eq.${companyId}`,
        },
        (payload) => {
          checkScheduleAndLocation()
        },
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [companyId])

  useEffect(() => {
    if (!activeRecord && userId) {
      checkScheduleAndLocation()
    }
  }, [activeRecord, userId])

  useEffect(() => {
    console.log("[v0] ClockInOutCard montado/actualizado, verificando consentimiento")
    if (companyId) {
      checkGeolocationConsent(companyId)
    }
  }, [userId, companyId]) // Se ejecutará cuando el componente se re-monte por cambio de key

  const findNearestWorkCenter = async (userLat: number, userLon: number) => {
    const supabase = createClient()

    const { data: profile } = await supabase.from("profiles").select("company_id").eq("id", userId).single()

    console.log("[v0] findNearestWorkCenter - Profile obtenido:", profile)

    if (!profile) {
      console.log("[v0] ❌ No se encontró perfil de usuario")
      return null
    }

    const { data: workCenters } = await supabase
      .from("work_centers")
      .select("*")
      .eq("company_id", profile.company_id)
      .eq("is_active", true)

    console.log("[v0] Centros de trabajo encontrados:", workCenters?.length || 0)
    console.log("[v0] Detalles de centros:", workCenters)

    if (!workCenters || workCenters.length === 0) {
      console.log("[v0] ❌ No hay centros de trabajo activos para esta empresa")
      return null
    }

    let nearestCenter = null
    let minDistance = Number.POSITIVE_INFINITY

    for (const center of workCenters) {
      console.log(
        "[v0] Evaluando centro:",
        center.name,
        "Coordenadas:",
        center.latitude,
        center.longitude,
        "Radio:",
        center.max_distance_meters,
      )

      if (!center.latitude || !center.longitude) {
        console.log("[v0] ⚠️ Centro sin coordenadas GPS, saltando...")
        continue
      }

      const distance = calculateDistance(userLat, userLon, center.latitude, center.longitude)
      console.log(
        "[v0] Distancia calculada:",
        distance,
        "metros",
        "Dentro del radio?",
        distance <= center.max_distance_meters,
      )

      if (distance <= center.max_distance_meters && distance < minDistance) {
        minDistance = distance
        nearestCenter = { ...center, distance }
        console.log("[v0] ✅ Nuevo centro más cercano encontrado:", center.name, "a", distance, "metros")
      }
    }

    if (nearestCenter) {
      console.log("[v0] 🎯 Centro final seleccionado:", nearestCenter.name, "a", nearestCenter.distance, "metros")
    } else {
      console.log("[v0] ❌ Ningún centro dentro del radio permitido")
    }

    return nearestCenter
  }

  const isTimeWithinSchedule = (
    currentTimeStr: string,
    center: any,
  ): { allowed: boolean; message?: string; shiftType?: string; scheduledStart?: string; scheduledEnd?: string } => {
    const timeToMinutes = (timeStr: string): number => {
      const [hours, minutes] = timeStr.split(":").map(Number)
      return hours * 60 + minutes
    }

    const currentMinutes = timeToMinutes(currentTimeStr)

    const checkRange = (startStr: string, endStr: string, type: string) => {
      const start = timeToMinutes(startStr)
      const end = timeToMinutes(endStr)

      const tolerance = SCHEDULE_TOLERANCE_MINUTES

      if (start < end) {
        const validStart = start - tolerance
        const validEnd = end + tolerance

        if (currentMinutes >= validStart && currentMinutes <= validEnd) {
          return true
        }
      } else {
        const validStart = start - tolerance
        const validEnd = end + tolerance

        if (currentMinutes >= validStart || currentMinutes <= validEnd) {
          return true
        }
      }
      return false
    }

    if (center.shift_type === "single") {
      if (checkRange(center.morning_start, center.morning_end, "único")) {
        return {
          allowed: true,
          shiftType: "morning",
          scheduledStart: center.morning_start,
          scheduledEnd: center.morning_end,
        }
      }
    } else {
      if (checkRange(center.morning_start, center.morning_end, "mañana")) {
        return {
          allowed: true,
          shiftType: "morning",
          scheduledStart: center.morning_start,
          scheduledEnd: center.morning_end,
        }
      }

      if (center.afternoon_start && center.afternoon_end) {
        if (checkRange(center.afternoon_start, center.afternoon_end, "tarde")) {
          return {
            allowed: true,
            shiftType: "afternoon",
            scheduledStart: center.afternoon_start,
            scheduledEnd: center.afternoon_end,
          }
        }
      }
    }

    return { allowed: false }
  }

  const checkScheduleAndLocation = async () => {
    setIsVerifyingLocation(true)
    try {
      let position

      // Si no hay consentimiento, permitir fichar sin validación de ubicación
      if (hasConsent === false) {
        console.log("[v0] Sin consentimiento GPS - permitiendo fichaje sin validación de ubicación")
        setValidationStatus({
          distance: true,
          schedule: true,
          message: "Fichaje permitido sin verificación de ubicación (consentimiento GPS no otorgado)",
        })
        setIsVerifyingLocation(false)
        return
      }

      // Intentar obtener ubicación GPS
      try {
        position = await getCurrentPosition()
      } catch (error) {
        setValidationStatus({
          distance: false,
          schedule: false,
          message: "No se pudo obtener la ubicación. Verifica los permisos GPS.",
        })
        setIsVerifyingLocation(false)
        return
      }

      // Si position es null (no debería pasar aquí, pero por seguridad)
      if (!position) {
        setValidationStatus({
          distance: false,
          schedule: false,
          message: "No se pudo obtener la ubicación GPS.",
        })
        setIsVerifyingLocation(false)
        return
      }

      console.log("[v0] Buscando centros de trabajo cercanos con coordenadas:", position)
      const nearestCenter = await findNearestWorkCenter(position.latitude, position.longitude)

      if (!nearestCenter) {
        setValidationStatus({
          distance: false,
          schedule: false,
          message: "No hay centros de trabajo cercanos (verifica que existan centros activos con coordenadas GPS)",
        })
        setIsVerifyingLocation(false)
        return
      }

      console.log("[v0] Centro de trabajo más cercano encontrado:", nearestCenter)
      setWorkCenter(nearestCenter)

      const { data: profile } = await createClient().from("profiles").select("company_id").eq("id", userId).single()
      if (profile?.company_id) {
        const holidayInfo = await checkIfHolidayToday(profile.company_id)
        setTodayHoliday(holidayInfo)

        if (holidayInfo && !holidayInfo.allowWork) {
          setValidationStatus({
            distance: false,
            schedule: false,
            message: `Hoy es festivo: ${holidayInfo.name}. No se puede fichar. Contacta con tu administrador si necesitas trabajar.`,
          })
          setIsVerifyingLocation(false)
          return
        }
      }

      const isWithinDistance = nearestCenter.distance <= nearestCenter.max_distance_meters

      const now = new Date()
      const currentHour = now.getHours().toString().padStart(2, "0")
      const currentMinute = now.getMinutes().toString().padStart(2, "0")
      const currentTimeStr = `${currentHour}:${currentMinute}`

      const scheduleCheck = isTimeWithinSchedule(currentTimeStr, nearestCenter)
      const isWithinSchedule = scheduleCheck.allowed

      const dayNames = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"]
      const currentDay = dayNames[now.getDay()]
      const isWorkingDay = nearestCenter.working_days?.includes(currentDay) ?? true

      if (!isWorkingDay) {
        setValidationStatus({
          distance: isWithinDistance,
          schedule: false,
          message: `Hoy no es un día laborable en ${nearestCenter.name}. Días permitidos: ${nearestCenter.working_days?.join(", ") || "Todos"}`,
        })
      } else if (!isWithinDistance) {
        setValidationStatus({
          distance: false,
          schedule: isWithinSchedule,
          message: `Estás a ${Math.round(nearestCenter.distance)}m de ${nearestCenter.name}. Debes estar dentro del radio permitido (${nearestCenter.max_distance_meters}m)`,
        })
      } else if (!isWithinSchedule) {
        const scheduleMsg =
          nearestCenter.shift_type === "single"
            ? `${nearestCenter.morning_start} - ${nearestCenter.morning_end}`
            : `${nearestCenter.morning_start}-${nearestCenter.morning_end} y ${nearestCenter.afternoon_start}-${nearestCenter.afternoon_end}`
        setValidationStatus({
          distance: true,
          schedule: false,
          message: `Fuera del horario de ${nearestCenter.name}. Hora actual: ${currentTimeStr}. Horario: ${scheduleMsg}`,
        })
      } else {
        const holidayMsg = todayHoliday?.allowWork ? ` (Festivo: ${todayHoliday.name} - Trabajo permitido)` : ""
        setValidationStatus({
          distance: true,
          schedule: true,
          message: `Puedes fichar en ${nearestCenter.name}. Estás a ${Math.round(nearestCenter.distance)}m del centro${holidayMsg}`,
        })
      }
    } catch (error) {
      console.error("Error verificando horario y ubicación:", error)
      setValidationStatus({
        distance: false,
        schedule: false,
        message: "Error al verificar condiciones de fichaje",
      })
    } finally {
      setIsVerifyingLocation(false)
    }
  }

  const calculateDistance = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
    const R = 6371000
    const dLat = ((lat2 - lat1) * Math.PI) / 180
    const dLon = ((lon2 - lon1) * Math.PI) / 180
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) * Math.sin(dLon / 2)
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
    return R * c
  }

  const getCurrentPosition = async (): Promise<{ latitude: number; longitude: number } | null> => {
    // IMPORTANTE: Si no hay consentimiento, esto se maneja en checkScheduleAndLocation
    // Esta función solo se llama cuando hay consentimiento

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
      console.error("[v0] Error Capacitor geolocation:", capacitorError)
    }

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
        (error) => {
          console.error("[v0] Error navigator.geolocation:", error)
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

  const notifyAdmins = async (action: "clock_in" | "clock_out") => {
    try {
      console.log("[v0] 🔔 Iniciando notificación a administradores:", action)
      const supabase = createClient()

      const { data: profile } = await supabase
        .from("profiles")
        .select("full_name, company_id")
        .eq("id", userId)
        .single()

      if (!profile) {
        console.log("[v0] ⚠️ No se encontró perfil del usuario")
        return
      }

      console.log("[v0] Perfil encontrado:", profile.full_name, "Company:", profile.company_id)

      const response = await fetch("/api/notify-admin-clock", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          employeeId: userId,
          employeeName: profile.full_name,
          action,
          timestamp: new Date().toISOString(),
          companyId: profile.company_id,
        }),
      })

      const result = await response.json()
      console.log("[v0] Respuesta de API notify-admin-clock:", result)

      if (!result.success) {
        console.error("[v0] ❌ Error en notificación:", result.message)
      } else {
        console.log("[v0] ✅ Notificación enviada correctamente")
      }
    } catch (error) {
      console.error("[v0] ❌ Error notificando a administradores:", error)
    }
  }

  const determineShiftState = (record: any) => {
    if (!record) return null

    // Verificar qué fichas existen
    const hasMorningIn = !!record.clock_in_time
    const hasMorningOut = !!record.clock_out_time
    const hasAfternoonIn = !!record.afternoon_clock_in_time
    const hasAfternoonOut = !!record.afternoon_clock_out_time

    // Determinar el estado
    if (hasMorningIn && !hasMorningOut) {
      return "morning_out" // Esperando salida de mañana
    } else if (hasMorningIn && hasMorningOut && !hasAfternoonIn) {
      return "afternoon_in" // Esperando entrada de tarde
    } else if (hasAfternoonIn && !hasAfternoonOut) {
      return "afternoon_out" // Esperando salida de tarde
    }
    return null
  }

  const handleClockIn = async () => {
    if (!companyId) {
      toast.error("Error: No se ha seleccionado ninguna empresa")
      return
    }

    console.log("[v0] Iniciando fichaje de entrada, hasConsent=", hasConsent)
    setLoading(true)

    try {
      if (hasConsent === null) {
        console.log("[v0] hasConsent es null, mostrando modal de consentimiento")
        setShowConsentModal(true)
        setLoading(false)
        return
      }

      let position = null
      let nearestCenter = null
      let locationData = {}

      if (hasConsent) {
        position = await getCurrentPosition()
        console.log("[v0] Posición obtenida:", position ? "CON GPS" : "SIN GPS")

        if (position) {
          nearestCenter = await findNearestWorkCenter(position.latitude, position.longitude)

          if (!nearestCenter) {
            toast.error("No hay centros de trabajo cercanos")
            setLoading(false)
            return
          }

          const distance = calculateDistance(
            position.latitude,
            position.longitude,
            nearestCenter.latitude,
            nearestCenter.longitude,
          )

          if (distance > nearestCenter.max_distance_meters) {
            toast.error(
              `Estás a ${distance.toFixed(0)}m del centro. Debes estar dentro del radio permitido (${nearestCenter.max_distance_meters}m).`,
            )
            setLoading(false)
            return
          }

          locationData = {
            clock_in_latitude: position.latitude,
            clock_in_longitude: position.longitude,
            clock_in_address: await reverseGeocode(position.latitude, position.longitude),
            work_center_id: nearestCenter.id,
          }
        }
      } else {
        const supabase = createClient()
        const { data: centers } = await supabase.from("work_centers").select("*").eq("company_id", companyId)

        if (!centers || centers.length === 0) {
          toast.error("No hay centros de trabajo configurados. Contacta al administrador.")
          setLoading(false)
          return
        }

        nearestCenter = centers[0]
        locationData = {
          clock_in_latitude: null,
          clock_in_longitude: null,
          clock_in_address: "Sin GPS - Consentimiento no otorgado",
          work_center_id: nearestCenter.id,
        }

        console.log("[v0] Fichando sin GPS en centro:", nearestCenter.name)
      }

      const now = new Date()
      const currentHour = now.getHours().toString().padStart(2, "0")
      const currentMinute = now.getMinutes().toString().padStart(2, "0")
      const currentTimeStr = `${currentHour}:${currentMinute}`

      const scheduleCheck = isTimeWithinSchedule(currentTimeStr, workCenter)

      if (!scheduleCheck.allowed) {
        const scheduleMsg =
          workCenter.shift_type === "single"
            ? `${workCenter.morning_start} - ${workCenter.morning_end}`
            : `${workCenter.morning_start}-${workCenter.morning_end} y ${workCenter.afternoon_start}-${workCenter.afternoon_end}`
        toast.error("No puedes fichar fuera del horario laboral", {
          description: `Hora actual: ${currentTimeStr}. Horario de ${workCenter.name}: ${scheduleMsg}`,
        })
        setLoading(false)
        return
      }

      const dayNames = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"]
      const currentDay = dayNames[now.getDay()]
      if (workCenter.working_days && !workCenter.working_days.includes(currentDay)) {
        toast.error("Hoy no es un día laborable", {
          description: `Días permitidos en ${workCenter.name}: ${workCenter.working_days.join(", ")}`,
        })
        setLoading(false)
        return
      }

      const { shiftType, scheduledStart, scheduledEnd } = scheduleCheck

      const currentHourNum = now.getHours()
      const hoursType = currentHourNum >= 22 || currentHourNum < 6 ? "nocturnas" : "ordinarias"

      // Detectar si hay un registro de mañana pendiente de completar
      const shiftState = determineShiftState(activeRecord)

      if (shiftState === "afternoon_in" && shiftType === "afternoon") {
        // Es entrada de tarde en turno partido - actualizar registro existente
        const afternoonLocationData = {
          afternoon_clock_in_time: now.toISOString(),
          afternoon_clock_in_latitude: position?.latitude || null,
          afternoon_clock_in_longitude: position?.longitude || null,
          afternoon_clock_in_address:
            hasConsent && position
              ? await reverseGeocode(position.latitude, position.longitude)
              : "Sin GPS - Consentimiento no otorgado",
        }

        // Calcular break_minutes automáticamente
        const morningOutTime = new Date(activeRecord.clock_out_time)
        const breakMinutesCalc = Math.round((now.getTime() - morningOutTime.getTime()) / (1000 * 60))

        const { error } = await createClient()
          .from("time_records")
          .update({
            ...afternoonLocationData,
            break_minutes: breakMinutesCalc,
          })
          .eq("id", activeRecord.id)

        if (error) throw error

        toast.success("Entrada de tarde fichada correctamente", {
          description: `Pausa de ${breakMinutesCalc} minutos registrada`,
        })
        onClockChange()
        setLoading(false)
        return
      }

      // Entrada normal (mañana o turno continuo)
      const { error } = await createClient()
        .from("time_records")
        .insert({
          user_id: userId,
          company_id: companyId,
          clock_in_time: now.toISOString(),
          ...locationData,
          shift_type: shiftType,
          work_modality: workModality,
          hours_type: hoursType,
          break_minutes: breakMinutes,
          geolocation_consent_given: hasConsent || false,
          geolocation_consent_version: "v1.0",
        })

      if (error) throw error

      const holidayMsg = todayHoliday?.allowWork ? ` (festivo: ${todayHoliday.name})` : ""
      const shiftMsg = workCenter.shift_type === "split" ? " (mañana)" : ""
      toast.success("Entrada fichada correctamente", {
        description: `Fichado en ${workCenter.name}${shiftMsg}${holidayMsg}`,
      })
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

      const position = hasConsent ? await getCurrentPosition() : null
      const supabase = createClient()

      const clockOutTime = new Date().toISOString()

      // Detectar qué tipo de salida es (mañana o tarde)
      const shiftState = determineShiftState(activeRecord)

      if (shiftState === "afternoon_out") {
        // Es salida de tarde en turno partido
        const afternoonOutData = {
          afternoon_clock_out_time: clockOutTime,
          afternoon_clock_out_latitude: position?.latitude || null,
          afternoon_clock_out_longitude: position?.longitude || null,
        }

        const { error } = await supabase.from("time_records").update(afternoonOutData).eq("id", activeRecord.id)

        if (error) throw error

        toast.success("Salida de tarde fichada correctamente", {
          description: "Jornada partida completa",
        })
      } else {
        // Es salida de mañana o turno continuo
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
            clock_out_latitude: position?.latitude || null,
            clock_out_longitude: position?.longitude || null,
            calculated_hours: calculatedHours,
            break_minutes: breakMinutes,
          })
          .eq("id", activeRecord.id)

        if (error) throw error

        // Verificar si es turno partido
        const isSplit = workCenter?.shift_type === "split" && !activeRecord.afternoon_clock_out_time
        const shiftMsg = isSplit ? " (mañana - recuerda fichar por la tarde)" : ""

        toast.success("Salida fichada correctamente", {
          description: calculatedHours
            ? `Tiempo trabajado: ${calculatedHours.toFixed(2)}h${shiftMsg}`
            : shiftMsg || undefined,
        })
      }

      setBreakMinutes(0)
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

  const checkIfHolidayToday = async (companyId: string): Promise<{ name: string; allowWork: boolean } | null> => {
    const supabase = createClient()
    const today = new Date().toISOString().split("T")[0] // YYYY-MM-DD format

    const { data: holiday } = await supabase
      .from("holidays")
      .select("name, allow_work")
      .eq("company_id", companyId)
      .eq("date", today)
      .maybeSingle()

    if (holiday) {
      return { name: holiday.name, allowWork: holiday.allow_work || false }
    }
    return null
  }

  const handleConsentGranted = () => {
    console.log("[v0] Consentimiento otorgado")
    setHasConsent(true)
    setShowConsentModal(false)
    if (companyId) {
      checkGeolocationConsent(companyId)
    }
    toast.success("Consentimiento otorgado. Ahora puedes fichar con verificación de ubicación.")
  }

  const handleConsentDenied = () => {
    console.log("[v0] Consentimiento denegado")
    setHasConsent(false)
    setShowConsentModal(false)
    toast.info("Puedes fichar sin verificación de ubicación", {
      description: "Tus registros indicarán 'Sin GPS'",
    })
  }

  return (
    <>
      {showConsentModal && (
        <GeolocationConsentModal
          userId={userId}
          companyId={companyId || ""}
          onConsentGranted={handleConsentGranted}
          onConsentDenied={handleConsentDenied}
        />
      )}

      <Card className="shadow-lg">
        <CardHeader className="bg-gradient-to-r from-blue-600 to-cyan-500 text-white">
          <CardTitle className="flex items-center gap-2">
            <Clock className="h-5 w-5" />
            Fichar Entrada/Salida
          </CardTitle>
          <CardDescription className="text-white/90">{formatDate(currentTime)}</CardDescription>
        </CardHeader>

        <CardContent className="space-y-6 pt-6">
          <div className="text-center">
            <div className="text-4xl font-bold tracking-tight">{formatTime(currentTime)}</div>
          </div>

          {!activeRecord && (
            <div className="space-y-2">
              <Label htmlFor="work-modality">Modalidad de trabajo</Label>
              <Select value={workModality} onValueChange={(value: any) => setWorkModality(value)}>
                <SelectTrigger id="work-modality">
                  <SelectValue placeholder="Selecciona modalidad" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="presencial">Presencial</SelectItem>
                  <SelectItem value="remoto">Remoto (Teletrabajo)</SelectItem>
                  <SelectItem value="hibrido">Híbrido</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}

          {activeRecord && (
            <div className="space-y-2">
              <Label htmlFor="break-minutes">Tiempo de pausa (minutos)</Label>
              <input
                id="break-minutes"
                type="number"
                min="0"
                max="120"
                value={breakMinutes}
                onChange={(e) => setBreakMinutes(Number.parseInt(e.target.value) || 0)}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                placeholder="0"
              />
              <p className="text-xs text-muted-foreground">
                Registra el tiempo total de descansos (almuerzo, pausas, etc.)
              </p>
            </div>
          )}

          {isVerifyingLocation && (
            <div className="flex items-center justify-center gap-2 rounded-lg bg-blue-50 p-3 text-sm text-blue-800">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Verificando ubicación y horario...</span>
            </div>
          )}

          {validationStatus && (
            <div
              className={`rounded-lg border p-3 text-sm ${
                validationStatus.distance && validationStatus.schedule
                  ? "border-green-200 bg-green-50 text-green-800"
                  : "border-amber-200 bg-amber-50 text-amber-800"
              }`}
            >
              <div className="flex items-center gap-2">
                {validationStatus.distance && validationStatus.schedule ? (
                  <CheckCircle2 className="h-4 w-4 flex-shrink-0" />
                ) : (
                  <AlertCircle className="h-4 w-4 flex-shrink-0" />
                )}
                <span>{validationStatus.message}</span>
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
    </>
  )
}

export default ClockInOutCard
