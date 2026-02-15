"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { Label } from "@/components/ui/label"
import { MapPin, CheckCircle2, XCircle, Clock, MapPinned } from "lucide-react"
import { toast } from "sonner"
import { Capacitor } from "@capacitor/core"

import { createClient } from "../lib/supabase/client"
import { startBackgroundTracking, stopBackgroundTracking, checkLocationNow, getLastCheckInfo } from "@/lib/background-tracking"
import LocationService from "@/lib/native-location-service"

interface AutoClockSettingsProps {
  userId: string
}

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

export function AutoClockSettings({ userId }: AutoClockSettingsProps) {
  const CHECK_INTERVAL_LABEL = "10 minutos"
  const storageKey = `auto_clock_enabled_${userId}`
  const [isEnabled, setIsEnabled] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [lastCheckTime, setLastCheckTime] = useState<Date | null>(null)
  const [lastCheckResult, setLastCheckResult] = useState<string | null>(null)

  useEffect(() => {
    if (typeof window !== "undefined") {
      const stored = window.localStorage.getItem(storageKey)
      setIsEnabled(stored === "true")
      void syncNativeService(stored === "true")
    }
  }, [storageKey])

  const syncNativeService = async (enabled: boolean) => {
    try {
      if (!Capacitor.isNativePlatform()) return

      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || ""
      const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ""

      if (!supabaseUrl || !supabaseKey) {
        console.error("[v0] Falta configuración de Supabase para servicio nativo")
        return
      }

      const supabase = createClient()
      const { data: profile, error: profileError } = await supabase.from("profiles").select("company_id").eq("id", userId).single()

      if (profileError || !profile?.company_id) {
        console.error("[v0] No se pudo obtener company_id para servicio nativo:", profileError)
        return
      }

      await LocationService.configureService({
        userId,
        companyId: profile.company_id,
        supabaseUrl,
        supabaseKey,
      })

      await LocationService.setAutoClockEnabled({ enabled })
    } catch (error) {
      console.error("[v0] Error al sincronizar servicio nativo:", error)
    }
  }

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

  const isWithinSchedule = (center: WorkCenter): boolean => {
    const now = new Date()
    const currentTimeStr = now.toTimeString().slice(0, 5)

    if (center.shift_type === "single") {
      return currentTimeStr >= center.morning_start && currentTimeStr <= center.morning_end
    } else {
      const inMorning = currentTimeStr >= center.morning_start && currentTimeStr <= center.morning_end
      const inAfternoon =
        center.afternoon_start &&
        center.afternoon_end &&
        currentTimeStr >= center.afternoon_start &&
        currentTimeStr <= center.afternoon_end
      return inMorning || inAfternoon
    }
  }

  const isWorkingDay = (center: WorkCenter): boolean => {
    const now = new Date()
    const dayNames = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"]
    const currentDay = dayNames[now.getDay()]
    return center.working_days.includes(currentDay)
  }

  const getCurrentPosition = async (): Promise<{ latitude: number; longitude: number }> => {
    try {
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
    } catch (capacitorError) {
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
  }

  const autoClockIn = async (workCenter: WorkCenter, latitude: number, longitude: number, companyId: string) => {
    try {
      const supabase = createClient()

      const today = new Date()
      today.setHours(0, 0, 0, 0)
      const todayISO = today.toISOString()

      const { data: existingRecords } = await supabase
        .from("time_records")
        .select("*")
        .eq("user_id", userId)
        .eq("work_center_id", workCenter.id)
        .eq("company_id", companyId)
        .gte("clock_in_time", todayISO)
        .order("clock_in_time", { ascending: false })
        .limit(1)

      if (existingRecords && existingRecords.length > 0) {
        const existingRecord = existingRecords[0]
        if (!existingRecord.clock_out_time) {
          return { success: false, reason: "already_clocked_in_today" }
        }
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

      const { error } = await supabase.from("time_records").insert({
        user_id: userId,
        work_center_id: workCenter.id,
        company_id: companyId,
        clock_in_time: new Date().toISOString(),
        clock_in_latitude: latitude,
        clock_in_longitude: longitude,
        scheduled_shift_start: scheduledShiftStart,
        scheduled_shift_end: scheduledShiftEnd,
        shift_type: shiftType,
      })

      if (error) {
        console.error("[v0] Error al crear registro:", error)
        return { success: false, reason: "database_error", error }
      }

      toast.success("✅ Fichaje de Entrada Automático", {
        description: `Has fichado entrada en ${workCenter.name}`,
        duration: 5000,
      })

      return { success: true, workCenter: workCenter.name }
    } catch (error) {
      console.error("[v0] Error inesperado:", error)
      return { success: false, reason: "unexpected_error", error }
    }
  }

  const autoClockOut = async (activeRecord: any, latitude: number, longitude: number) => {
    try {
      const supabase = createClient()

      const clockOutDate = new Date()
      const clockOutTime = clockOutDate.toISOString()

      // Calcular horas trabajadas
      const { data: calculatedData, error: calcError } = await supabase.rpc("calculate_worked_hours", {
        clock_in_time: activeRecord.clock_in_time,
        clock_out_time: clockOutTime,
        work_center_id: activeRecord.work_center_id,
      })

      if (calcError) {
        console.error("[v0] Error al calcular horas:", calcError)
      }

      const calculatedHours = calculatedData || null
      const actualHoursWorked = (clockOutDate.getTime() - new Date(activeRecord.clock_in_time).getTime()) / (1000 * 60 * 60)

      const { error } = await supabase
        .from("time_records")
        .update({
          clock_out_time: clockOutTime,
          clock_out_latitude: latitude,
          clock_out_longitude: longitude,
          calculated_hours: calculatedHours,
        })
        .eq("id", activeRecord.id)

      if (error) {
        console.error("[v0] Error al fichar salida automática:", error)
        return { success: false, reason: "database_error", error }
      }

      toast.success("✅ Fichaje de Salida Automático", {
        description: `Has fichado salida automáticamente. Tiempo trabajado: ${actualHoursWorked.toFixed(2)} horas`,
        duration: 5000,
      })

      return { success: true, calculatedHours }
    } catch (error) {
      console.error("[v0] Error inesperado en autoClockOut:", error)
      return { success: false, reason: "unexpected_error", error }
    }
  }

  const checkLocationAndAutoClockIn = async () => {
    try {
      setLastCheckTime(new Date())

      const position = await getCurrentPosition()
      const userLat = position.latitude
      const userLon = position.longitude

      const supabase = createClient()

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("company_id")
        .eq("id", userId)
        .single()

      if (profileError || !profile?.company_id) {
        setLastCheckResult("No tienes empresa asociada")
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

      if (activeRecord) {
        const now = new Date()
        const currentTimeStr = now.toTimeString().slice(0, 5) // HH:MM

        // Obtener la hora de fin del turno programado
        const scheduledEndTime = activeRecord.scheduled_shift_end

        console.log("[v0] Registro activo encontrado")
        console.log("[v0] Hora actual:", currentTimeStr)
        console.log("[v0] Hora fin programada:", scheduledEndTime)

        // Si la hora actual es posterior a la hora de fin programada, fichar salida automática
        if (currentTimeStr > scheduledEndTime) {
          console.log("[v0] Turno finalizado, fichando salida automática...")
          setLastCheckResult(`Turno finalizado, fichando salida automática`)
          const result = await autoClockOut(activeRecord, userLat, userLon)

          if (result.success) {
            setLastCheckResult(`✅ Fichado salida automática (${result.calculatedHours?.toFixed(2) || "N/A"}h)`)
          } else {
            setLastCheckResult(`❌ Error al fichar salida: ${result.reason}`)
          }

          return result
        } else {
          // El turno aún no ha terminado
          setLastCheckResult(`Ya fichado en ${activeRecord.work_centers.name}, turno activo`)
          return { success: false, reason: "shift_in_progress" }
        }
      }

      const { data: workCenters, error } = await supabase
        .from("work_centers")
        .select("*")
        .eq("company_id", companyId)
        .eq("is_active", true)

      if (error || !workCenters || workCenters.length === 0) {
        setLastCheckResult("No hay centros de trabajo")
        return { success: false, reason: "no_work_centers" }
      }

      let nearestCenter: WorkCenter | null = null
      let minDistance = Number.POSITIVE_INFINITY

      for (const center of workCenters) {
        const distance = calculateDistance(userLat, userLon, center.latitude, center.longitude)

        if (distance <= center.max_distance_meters && distance < minDistance) {
          minDistance = distance
          nearestCenter = center as WorkCenter
        }
      }

      if (!nearestCenter) {
        setLastCheckResult("No hay centros cercanos")
        return { success: false, reason: "not_near_work_center" }
      }

      if (!isWorkingDay(nearestCenter)) {
        setLastCheckResult(`Cerca de ${nearestCenter.name} pero no es día laborable`)
        return { success: false, reason: "not_working_day" }
      }

      if (!isWithinSchedule(nearestCenter)) {
        const now = new Date()
        const currentTimeStr = now.toTimeString().slice(0, 5)
        setLastCheckResult(`Cerca de ${nearestCenter.name} pero fuera de horario (${currentTimeStr})`)
        return { success: false, reason: "outside_schedule" }
      }

      setLastCheckResult(`Fichando entrada en ${nearestCenter.name}`)
      const result = await autoClockIn(nearestCenter, userLat, userLon, companyId)

      if (result.success) {
        setLastCheckResult(`✅ Fichado entrada en ${nearestCenter.name}`)
      } else {
        setLastCheckResult(`❌ Error al fichar: ${result.reason}`)
      }

      return result
    } catch (error) {
      console.error("[v0] Error al verificar ubicación:", error)
      setLastCheckResult(`Error: ${error}`)
      return { success: false, reason: "location_error" }
    }
  }

  const startTracking = async () => {
    try {
      setIsLoading(true)
      const started = await startBackgroundTracking(userId)
      if (!started) {
        toast.error("No se pudo activar el fichaje automático")
        return false
      }

      if (typeof window !== "undefined") {
        window.localStorage.setItem(storageKey, "true")
      }

      setIsEnabled(true)
      toast.success("Fichaje automático activado", {
        description: `El sistema verificará tu ubicación cada ${CHECK_INTERVAL_LABEL}`,
      })

      return true
    } catch (error) {
      console.error("[v0] Error al iniciar rastreo:", error)
      toast.error("Error al activar fichaje automático")
      return false
    } finally {
      setIsLoading(false)
    }
  }

  const stopTracking = () => {
    stopBackgroundTracking()
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(storageKey)
    }

    setIsEnabled(false)
    setLastCheckTime(null)
    setLastCheckResult(null)
    toast.info("Fichaje automático desactivado")
  }

  const handleToggle = async (checked: boolean) => {
    if (checked) {
      await startTracking()
      await syncNativeService(true)
    } else {
      stopTracking()
      await syncNativeService(false)
    }
  }

  const handleCheckNow = async () => {
    setIsLoading(true)
    await checkLocationNow()
    const info = getLastCheckInfo()
    setLastCheckTime(info.lastCheckTime)
    setLastCheckResult(info.lastCheckResult)
    setIsLoading(false)
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <MapPin className="h-5 w-5 text-blue-600" />
          Fichaje Automático por Ubicación
        </CardTitle>
        <CardDescription>Ficha automáticamente cuando llegues o salgas del centro de trabajo</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="space-y-0.5">
            <Label htmlFor="auto-clock" className="text-base">
              Activar fichaje automático
            </Label>
            <div className="text-sm text-muted-foreground">Verifica tu ubicación cada {CHECK_INTERVAL_LABEL}</div>
          </div>
          <Switch id="auto-clock" checked={isEnabled} onCheckedChange={handleToggle} disabled={isLoading} />
        </div>

        {isEnabled && (
          <>
            <div className="flex items-center gap-2 rounded-lg border bg-green-50 p-3 text-sm text-green-900">
              <CheckCircle2 className="h-4 w-4 text-green-600" />
              <span className="font-medium">Fichaje automático activo</span>
            </div>

            <div className="space-y-2">
              <Button
                onClick={handleCheckNow}
                disabled={isLoading}
                variant="outline"
                className="w-full bg-transparent"
                size="sm"
              >
                <MapPinned className="mr-2 h-4 w-4" />
                Verificar ubicación ahora
              </Button>

              {lastCheckTime && (
                <div className="rounded-lg border bg-muted/50 p-3 space-y-2 text-xs">
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <Clock className="h-3 w-3" />
                    <span>Última verificación: {lastCheckTime.toLocaleTimeString()}</span>
                  </div>
                  {lastCheckResult && <div className="text-muted-foreground">Estado: {lastCheckResult}</div>}
                </div>
              )}
            </div>
          </>
        )}

        {!isEnabled && (
          <div className="flex items-center gap-2 rounded-lg border bg-muted p-3 text-sm text-muted-foreground">
            <XCircle className="h-4 w-4" />
            <span>Fichaje automático desactivado</span>
          </div>
        )}

        <div className="rounded-lg border bg-muted/50 p-3 text-xs text-muted-foreground space-y-2">
          <div>
            <strong>📍 Cómo funciona:</strong>
          </div>
          <div className="pl-4 space-y-1">
            <div>• El sistema verifica tu ubicación cada {CHECK_INTERVAL_LABEL}</div>
            <div>• Ficha entrada cuando estés cerca de un centro de trabajo</div>
            <div>• Solo ficha en días y horarios laborables</div>
            <div>• Requiere permisos de ubicación activos</div>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
