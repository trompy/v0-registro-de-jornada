"use client"

import { useEffect } from "react"
import { createClient } from "@/lib/supabase/client"
import { showClockNotification } from "@/lib/notification-utils"

interface MissedClockInReminderProps {
  userId: string
  companyId: string
}

export function MissedClockInReminder({ userId, companyId }: MissedClockInReminderProps) {
  const supabase = createClient()

  useEffect(() => {
    checkMissedClockIns()

    const intervalId = setInterval(
      () => {
        checkMissedClockIns()
      },
      6 * 60 * 60 * 1000,
    ) // 6 horas

    return () => clearInterval(intervalId)
  }, [userId, companyId])

  const checkMissedClockIns = async () => {
    try {
      console.log("[v0] 🔔 Verificando fichajes perdidos del día anterior...")

      // Obtener centro de trabajo del empleado
      const { data: profile } = await supabase.from("profiles").select("*").eq("id", userId).single()

      if (!profile) return

      // Obtener todos los centros de trabajo activos de la empresa
      const { data: workCenters } = await supabase
        .from("work_centers")
        .select("*")
        .eq("company_id", companyId)
        .eq("is_active", true)

      if (!workCenters || workCenters.length === 0) return

      // Verificar los últimos 3 días laborables
      const daysToCheck = 3
      let missedDays = 0

      for (let i = 1; i <= daysToCheck; i++) {
        const checkDate = new Date()
        checkDate.setDate(checkDate.getDate() - i)
        checkDate.setHours(0, 0, 0, 0)

        const checkDateEnd = new Date(checkDate)
        checkDateEnd.setHours(23, 59, 59, 999)

        const dayOfWeek = checkDate.getDay()
        const dayNames = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"]
        const checkDayName = dayNames[dayOfWeek]

        // Verificar si era día laboral en algún centro
        const wasWorkingDay = workCenters.some(
          (center) => center.working_days && center.working_days.includes(checkDayName),
        )

        if (!wasWorkingDay) continue

        // Verificar si fichó ese día
        const { data: records } = await supabase
          .from("time_records")
          .select("id")
          .eq("user_id", userId)
          .eq("company_id", companyId)
          .gte("clock_in_time", checkDate.toISOString())
          .lte("clock_in_time", checkDateEnd.toISOString())

        if (!records || records.length === 0) {
          missedDays++
        }
      }

      if (missedDays > 0) {
        const dateStr =
          missedDays === 1 ? "día laborable" : missedDays === 2 ? "2 días laborables" : `${missedDays} días laborables`

        await showClockNotification(
          "⚠️ Fichajes Pendientes",
          `No has registrado fichajes en ${dateStr} reciente(s). Por favor, solicita una corrección de fichaje desde el panel de Correcciones.`,
        )

        console.log("[v0] 🔔 Notificación de fichajes perdidos enviada:", missedDays, "días")
      }
    } catch (error) {
      console.error("[v0] Error verificando fichajes perdidos:", error)
    }
  }

  return null
}
