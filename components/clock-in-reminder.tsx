"use client"

import { useEffect, useState } from "react"
import { createClient } from "@/lib/supabase/client"
import { Geolocation } from "@capacitor/geolocation"
import { showClockNotification } from "@/lib/notification-utils"

interface ClockInReminderProps {
  userId: string
  companyId: string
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

export function ClockInReminder({ userId, companyId }: ClockInReminderProps) {
  const supabase = createClient()
  const [reminderSentToday, setReminderSentToday] = useState(false)

  useEffect(() => {
    // Verificar cada 5 minutos
    const checkInterval = setInterval(
      () => {
        checkAndRemind()
      },
      5 * 60 * 1000,
    ) // 5 minutos

    // Verificar inmediatamente al cargar
    checkAndRemind()

    return () => clearInterval(checkInterval)
  }, [userId, companyId, reminderSentToday])

  const checkAndRemind = async () => {
    try {
      // Si ya se envió el recordatorio hoy, no enviar otro
      if (reminderSentToday) {
        console.log("[v0] Recordatorio ya enviado hoy, saltando verificación")
        return
      }

      console.log("[v0] 🔔 Verificando si debe enviar recordatorio de fichaje...")

      // 1. Verificar si el usuario ya fichó hoy
      const today = new Date()
      today.setHours(0, 0, 0, 0)
      const todayISO = today.toISOString()

      const { data: todayRecords } = await supabase
        .from("time_records")
        .select("id")
        .eq("user_id", userId)
        .eq("company_id", companyId)
        .gte("clock_in_time", todayISO)

      if (todayRecords && todayRecords.length > 0) {
        console.log("[v0] Usuario ya fichó hoy, no enviar recordatorio")
        return
      }

      // 2. Obtener ubicación actual
      let currentPosition
      try {
        currentPosition = await Geolocation.getCurrentPosition({
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 0,
        })
      } catch (locationError) {
        console.log("[v0] No se pudo obtener ubicación, saltando recordatorio:", locationError)
        return
      }

      const userLat = currentPosition.coords.latitude
      const userLon = currentPosition.coords.longitude

      // 3. Obtener centros de trabajo de la empresa
      const { data: workCenters, error: centersError } = await supabase
        .from("work_centers")
        .select("*")
        .eq("company_id", companyId)
        .eq("is_active", true)

      if (centersError || !workCenters || workCenters.length === 0) {
        console.log("[v0] No hay centros de trabajo disponibles")
        return
      }

      // 4. Verificar si está cerca de algún centro de trabajo
      let nearestCenter = null
      let minDistance = Number.POSITIVE_INFINITY

      for (const center of workCenters) {
        const distance = calculateDistance(userLat, userLon, center.latitude, center.longitude)

        if (distance <= center.max_distance_meters && distance < minDistance) {
          minDistance = distance
          nearestCenter = center
        }
      }

      if (!nearestCenter) {
        console.log("[v0] Usuario no está cerca de ningún centro de trabajo")
        return
      }

      console.log("[v0] Usuario está cerca de:", nearestCenter.name, "a", Math.round(minDistance), "metros")

      // 5. Verificar si es día laborable
      const dayOfWeek = new Date().getDay()
      const dayNames = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"]
      const todayName = dayNames[dayOfWeek]

      if (!nearestCenter.working_days || !nearestCenter.working_days.includes(todayName)) {
        console.log("[v0] Hoy no es día laborable en este centro")
        return
      }

      // 6. Verificar si está en horario de trabajo
      const now = new Date()
      const currentTimeStr = now.toTimeString().slice(0, 5) // HH:MM

      let isWithinWorkHours = false

      if (nearestCenter.shift_type === "single") {
        // Turno continuo
        isWithinWorkHours = currentTimeStr >= nearestCenter.morning_start && currentTimeStr <= nearestCenter.morning_end
      } else {
        // Turno partido
        const inMorning = currentTimeStr >= nearestCenter.morning_start && currentTimeStr <= nearestCenter.morning_end
        const inAfternoon =
          nearestCenter.afternoon_start &&
          nearestCenter.afternoon_end &&
          currentTimeStr >= nearestCenter.afternoon_start &&
          currentTimeStr <= nearestCenter.afternoon_end
        isWithinWorkHours = inMorning || inAfternoon
      }

      if (!isWithinWorkHours) {
        console.log("[v0] Fuera de horario de trabajo. Hora actual:", currentTimeStr)
        return
      }

      // 7. Todas las condiciones se cumplen: enviar recordatorio
      console.log("[v0] ✅ Todas las condiciones cumplidas, enviando recordatorio de fichaje")

      await showClockNotification(
        "⏰ Recordatorio de Fichaje",
        `Estás en ${nearestCenter.name} y aún no has fichado entrada. ¡No olvides fichar!`,
      )

      // Marcar que ya se envió el recordatorio hoy
      setReminderSentToday(true)

      // Guardar en localStorage para persistir entre recargas
      localStorage.setItem(`reminder_sent_${userId}_${today.toDateString()}`, "true")

      console.log("[v0] 🔔 Recordatorio de fichaje enviado exitosamente")
    } catch (error) {
      console.error("[v0] Error al verificar recordatorio de fichaje:", error)
    }
  }

  // Verificar si ya se envió el recordatorio hoy al cargar el componente
  useEffect(() => {
    const today = new Date()
    const reminderKey = `reminder_sent_${userId}_${today.toDateString()}`
    const wasSent = localStorage.getItem(reminderKey)

    if (wasSent === "true") {
      setReminderSentToday(true)
    }

    // Limpiar recordatorios de días anteriores
    const allKeys = Object.keys(localStorage)
    allKeys.forEach((key) => {
      if (key.startsWith(`reminder_sent_${userId}_`) && key !== reminderKey) {
        localStorage.removeItem(key)
      }
    })
  }, [userId])

  // Este componente no renderiza nada visible
  return null
}
