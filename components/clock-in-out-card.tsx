"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Clock, MapPin, LogIn, LogOutIcon, Loader2, AlertCircle, CheckCircle2 } from "lucide-react"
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
  const [companyId, setCompanyId] = useState<string | null>(null)
  const [isVerifyingLocation, setIsVerifyingLocation] = useState(false)
  const [todayHoliday, setTodayHoliday] = useState<{ name: string; allowWork: boolean } | null>(null)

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
      }
    }
    fetchCompanyId()
  }, [userId])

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

  const findNearestWorkCenter = async (userLat: number, userLon: number) => {
    const supabase = createClient()

    const { data: profile } = await supabase.from("profiles").select("company_id").eq("id", userId).single()

    if (!profile) return null

    const { data: workCenters } = await supabase
      .from("work_centers")
      .select("*")
      .eq("company_id", profile.company_id)
      .eq("is_active", true)

    if (!workCenters || workCenters.length === 0) return null

    let nearestCenter = null
    let minDistance = Number.POSITIVE_INFINITY

    for (const center of workCenters) {
      if (!center.latitude || !center.longitude) continue

      const distance = calculateDistance(userLat, userLon, center.latitude, center.longitude)

      if (distance <= center.max_distance_meters && distance < minDistance) {
        minDistance = distance
        nearestCenter = { ...center, distance }
      }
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
      try {
        position = await getCurrentPosition()
      } catch (error) {
        setValidationStatus({
          distance: false,
          schedule: false,
          message: "No se pudo obtener la ubicación. Verifica los permisos GPS.",
        })
        return
      }

      const nearestCenter = await findNearestWorkCenter(position.latitude, position.longitude)

      if (!nearestCenter) {
        setValidationStatus({
          distance: false,
          schedule: false,
          message: "No hay centros de trabajo cercanos (verifica que existan centros activos con coordenadas GPS)",
        })
        return
      }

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
          message: `Estás a ${Math.round(nearestCenter.distance)}m de ${nearestCenter.name}. Debes estar dentro de ${nearestCenter.max_distance_meters}m`,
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
    } catch (capacitorError) {}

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

  const handleClockIn = async () => {
    try {
      setLoading(true)
      setLocationError(null)

      const position = await getCurrentPosition()
      const nearestCenter = await findNearestWorkCenter(position.latitude, position.longitude)

      if (!nearestCenter) {
        toast.error("No hay centros de trabajo cercanos")
        setLoading(false)
        return
      }

      const supabase = createClient()

      const { data: profile } = await supabase.from("profiles").select("company_id").eq("id", userId).single()

      if (!profile) {
        toast.error("No se pudo obtener tu perfil")
        setLoading(false)
        return
      }

      const holidayInfo = await checkIfHolidayToday(profile.company_id)
      if (holidayInfo && !holidayInfo.allowWork) {
        toast.error("No puedes fichar en día festivo", {
          description: `Hoy es festivo: ${holidayInfo.name}. Contacta con tu administrador si necesitas trabajar.`,
        })
        setLoading(false)
        return
      }

      const now = new Date()
      const currentHour = now.getHours().toString().padStart(2, "0")
      const currentMinute = now.getMinutes().toString().padStart(2, "0")
      const currentTimeStr = `${currentHour}:${currentMinute}`

      const scheduleCheck = isTimeWithinSchedule(currentTimeStr, nearestCenter)

      if (!scheduleCheck.allowed) {
        const scheduleMsg =
          nearestCenter.shift_type === "single"
            ? `${nearestCenter.morning_start} - ${nearestCenter.morning_end}`
            : `${nearestCenter.morning_start}-${nearestCenter.morning_end} y ${nearestCenter.afternoon_start}-${nearestCenter.afternoon_end}`
        toast.error("No puedes fichar fuera del horario laboral", {
          description: `Hora actual: ${currentTimeStr}. Horario de ${nearestCenter.name}: ${scheduleMsg}`,
        })
        setLoading(false)
        return
      }

      const dayNames = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"]
      const currentDay = dayNames[now.getDay()]
      if (nearestCenter.working_days && !nearestCenter.working_days.includes(currentDay)) {
        toast.error("Hoy no es un día laborable", {
          description: `Días permitidos en ${nearestCenter.name}: ${nearestCenter.working_days.join(", ")}`,
        })
        setLoading(false)
        return
      }

      const { shiftType, scheduledStart, scheduledEnd } = scheduleCheck

      const { error } = await supabase.from("time_records").insert({
        user_id: userId,
        company_id: profile.company_id,
        work_center_id: nearestCenter.id,
        clock_in_time: new Date().toISOString(),
        clock_in_latitude: position.latitude,
        clock_in_longitude: position.longitude,
        scheduled_shift_start: scheduledStart,
        scheduled_shift_end: scheduledEnd,
        shift_type: shiftType,
      })

      if (error) throw error

      const holidayMsg = holidayInfo?.allowWork ? ` (festivo: ${holidayInfo.name})` : ""
      toast.success("Entrada fichada correctamente", {
        description: `Fichado en ${nearestCenter.name}${holidayMsg}`,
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

  return (
    <Card className="shadow-lg">
      <CardHeader className="bg-gradient-to-r from-blue-600 to-cyan-500 text-white">
        <CardTitle className="flex items-center gap-2">
          <Clock className="h-5 w-5" />
          Fichar Entrada/Salida
        </CardTitle>
        <CardDescription className="text-white/90">{formatDate(currentTime)}</CardDescription>
      </CardHeader>
      <CardContent className="pt-6 space-y-4">
        <div className="text-center">
          <div className="text-5xl font-bold text-blue-600 tabular-nums">{formatTime(currentTime)}</div>
        </div>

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
                <Button
                  variant="outline"
                  size="sm"
                  onClick={checkScheduleAndLocation}
                  disabled={isVerifyingLocation}
                  className={`mt-3 w-full ${
                    validationStatus.distance && validationStatus.schedule
                      ? "border-green-300 text-green-700 hover:bg-green-100 hover:text-green-800"
                      : "border-orange-300 text-orange-700 hover:bg-orange-100 hover:text-orange-800"
                  }`}
                >
                  {isVerifyingLocation ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Verificando ubicación...
                    </>
                  ) : (
                    <>
                      <MapPin className="mr-2 h-4 w-4" />
                      Verificar ubicación ahora
                    </>
                  )}
                </Button>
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
