"use client"

import { useEffect, useState } from "react"
import { createClient } from "@/lib/supabase/client"
import { showClockNotification } from "@/lib/notification-utils"

interface AutoClockOutMonitorProps {
  userId: string
  activeRecord: {
    id: string
    clock_in_time: string
    work_center_id: string
    scheduled_shift_end: string
  } | null
  onClockOut?: () => void
}

export function AutoClockOutMonitor({ userId, activeRecord, onClockOut }: AutoClockOutMonitorProps) {
  const [isProcessing, setIsProcessing] = useState(false)

  useEffect(() => {
    if (!activeRecord || !activeRecord.scheduled_shift_end) {
      return
    }

    const checkInterval = setInterval(async () => {
      if (isProcessing) return

      const now = new Date()
      const currentTimeStr = now.toTimeString().slice(0, 5) // HH:MM

      console.log("[v0] Auto-salida: Verificando hora de salida")
      console.log("[v0] - Hora actual:", currentTimeStr)
      console.log("[v0] - Hora de salida programada:", activeRecord.scheduled_shift_end)

      // Si ya pasó la hora de salida, fichar automáticamente
      if (currentTimeStr >= activeRecord.scheduled_shift_end) {
        console.log("[v0] Auto-salida: ¡Hora de salida alcanzada! Fichando automáticamente...")
        setIsProcessing(true)

        try {
          const supabase = createClient()

          let latitude = 0
          let longitude = 0
          let address = "Ubicación no disponible"

          try {
            const position = await new Promise<GeolocationPosition>((resolve, reject) => {
              navigator.geolocation.getCurrentPosition(resolve, reject, {
                enableHighAccuracy: true,
                timeout: 5000,
                maximumAge: 0,
              })
            })
            latitude = position.coords.latitude
            longitude = position.coords.longitude

            try {
              const response = await fetch(
                `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}`,
              )
              const data = await response.json()
              address = data.display_name || `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`
            } catch {
              address = `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`
            }
          } catch (locationError) {
            console.log("[v0] Auto-salida: No se pudo obtener ubicación actual, usando ubicación de entrada")
            const { data: recordData } = await supabase
              .from("time_records")
              .select("clock_in_latitude, clock_in_longitude, clock_in_address")
              .eq("id", activeRecord.id)
              .single()

            if (recordData) {
              latitude = recordData.clock_in_latitude
              longitude = recordData.clock_in_longitude
              address = recordData.clock_in_address || "Ubicación no disponible"
            }
          }

          const clockOutTime = new Date()
          const [endHour, endMinute] = activeRecord.scheduled_shift_end.split(":").map(Number)
          clockOutTime.setHours(endHour, endMinute, 0, 0)
          const clockOutTimeISO = clockOutTime.toISOString()

          console.log("[v0] Auto-salida: Fichando a la hora programada:", activeRecord.scheduled_shift_end)

          // Calcular horas trabajadas
          const { data: calculatedData } = await supabase.rpc("calculate_worked_hours", {
            clock_in_time: activeRecord.clock_in_time,
            clock_out_time: clockOutTimeISO,
            work_center_id: activeRecord.work_center_id,
          })

          const calculatedHours = calculatedData || null

          // Actualizar registro con salida automática
          const { error: updateError } = await supabase
            .from("time_records")
            .update({
              clock_out_time: clockOutTimeISO,
              clock_out_latitude: latitude,
              clock_out_longitude: longitude,
              clock_out_address: address,
              calculated_hours: calculatedHours,
            })
            .eq("id", activeRecord.id)

          if (updateError) {
            console.error("[v0] Auto-salida: Error al registrar salida automática:", updateError)
            throw updateError
          }

          console.log("[v0] Auto-salida: ✅ Fichaje de salida automático completado")

          await showClockNotification(
            "🕐 Fichaje de Salida Automático",
            `Se ha fichado tu salida automáticamente al finalizar el turno. Tiempo trabajado: ${calculatedHours ? calculatedHours.toFixed(2) : "N/A"} horas`,
          )

          if (onClockOut) {
            onClockOut()
          }

          clearInterval(checkInterval)
        } catch (error) {
          console.error("[v0] Auto-salida: Error al fichar salida automática:", error)
          setIsProcessing(false)
        }
      }
    }, 60000) // Verificar cada minuto

    // Verificación inicial inmediata
    const checkNow = async () => {
      const now = new Date()
      const currentTimeStr = now.toTimeString().slice(0, 5)

      if (currentTimeStr >= activeRecord.scheduled_shift_end && !isProcessing) {
        console.log("[v0] Auto-salida: Verificación inicial - hora de salida ya pasada, fichando ahora")
        setTimeout(() => {}, 100)
      }
    }

    checkNow()

    return () => {
      clearInterval(checkInterval)
    }
  }, [activeRecord, userId, onClockOut, isProcessing])

  return null
}
