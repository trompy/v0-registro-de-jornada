"use client"

import { useEffect, useState } from "react"
import { createClient } from "@/lib/supabase/client"
import { showClockNotification } from "@/lib/notification-utils"

interface ComprehensiveReminderSystemProps {
  userId: string
  companyId: string
}

export function ComprehensiveReminderSystem({ userId, companyId }: ComprehensiveReminderSystemProps) {
  const supabase = createClient()
  const [reminders, setReminders] = useState({
    clockOutSent: false,
    excessHoursSent: false,
  })

  useEffect(() => {
    const checkInterval = setInterval(
      () => {
        checkAllReminders()
      },
      15 * 60 * 1000,
    ) // 15 minutos

    // Verificar inmediatamente al cargar
    checkAllReminders()

    return () => clearInterval(checkInterval)
  }, [userId, companyId])

  const checkAllReminders = async () => {
    await Promise.all([checkClockOutReminder(), checkExcessiveHoursReminder()])
  }

  const checkClockOutReminder = async () => {
    try {
      if (reminders.clockOutSent) return

      console.log("[v0] 🔔 Verificando recordatorio de fichaje de salida...")

      // Buscar registros activos (sin clock_out)
      const { data: activeRecords, error } = await supabase
        .from("time_records")
        .select("*, work_centers(name, max_daily_hours)")
        .eq("user_id", userId)
        .eq("company_id", companyId)
        .is("clock_out_time", null)
        .order("clock_in_time", { ascending: false })
        .limit(1)

      if (error || !activeRecords || activeRecords.length === 0) {
        return
      }

      const activeRecord = activeRecords[0]
      const clockInTime = new Date(activeRecord.clock_in_time)
      const now = new Date()
      const hoursWorked = (now.getTime() - clockInTime.getTime()) / (1000 * 60 * 60)

      console.log("[v0] Horas trabajadas actuales:", hoursWorked.toFixed(2))

      // Enviar recordatorio si lleva más de 10 horas trabajando
      if (hoursWorked >= 10) {
        console.log("[v0] ⚠️ Usuario lleva más de 10 horas trabajando, enviando recordatorio de salida")

        const workCenterName = activeRecord.work_centers?.name || "tu centro de trabajo"

        await showClockNotification(
          "⏰ Recordatorio de Fichaje de Salida",
          `Llevas ${Math.floor(hoursWorked)} horas trabajando en ${workCenterName}. ¿Ya terminaste tu jornada? No olvides fichar la salida.`,
        )

        setReminders((prev) => ({ ...prev, clockOutSent: true }))

        // Resetear después de 2 horas para volver a recordar si sigue sin fichar
        setTimeout(
          () => {
            setReminders((prev) => ({ ...prev, clockOutSent: false }))
          },
          2 * 60 * 60 * 1000,
        )
      }
    } catch (error) {
      console.error("[v0] Error en checkClockOutReminder:", error)
    }
  }

  const checkExcessiveHoursReminder = async () => {
    try {
      if (reminders.excessHoursSent) return

      console.log("[v0] 🔔 Verificando exceso de horas trabajadas...")

      // Buscar registros activos
      const { data: activeRecords, error } = await supabase
        .from("time_records")
        .select("*, work_centers(name, max_daily_hours)")
        .eq("user_id", userId)
        .eq("company_id", companyId)
        .is("clock_out_time", null)
        .order("clock_in_time", { ascending: false })
        .limit(1)

      if (error || !activeRecords || activeRecords.length === 0) {
        return
      }

      const activeRecord = activeRecords[0]
      const clockInTime = new Date(activeRecord.clock_in_time)
      const now = new Date()
      const hoursWorked = (now.getTime() - clockInTime.getTime()) / (1000 * 60 * 60)

      // Límite legal en España: 9 horas ordinarias
      const maxDailyHours = activeRecord.work_centers?.max_daily_hours || 9

      if (hoursWorked >= maxDailyHours) {
        console.log("[v0] ⚠️ Usuario ha excedido el límite de horas diarias")

        await showClockNotification(
          "⚠️ Límite de Horas Excedido",
          `Has superado las ${maxDailyHours} horas de trabajo diarias. Las horas adicionales se registrarán como extraordinarias.`,
        )

        setReminders((prev) => ({ ...prev, excessHoursSent: true }))

        // No resetear este recordatorio hasta el próximo día
        const now = new Date()
        const tomorrow = new Date(now)
        tomorrow.setDate(tomorrow.getDate() + 1)
        tomorrow.setHours(0, 0, 0, 0)
        const msUntilMidnight = tomorrow.getTime() - now.getTime()

        setTimeout(() => {
          setReminders((prev) => ({ ...prev, excessHoursSent: false }))
        }, msUntilMidnight)
      }
    } catch (error) {
      console.error("[v0] Error en checkExcessiveHoursReminder:", error)
    }
  }

  return null
}
