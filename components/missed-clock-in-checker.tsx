"use client"

import { useEffect, useState } from "react"
import { createClient } from "@/lib/supabase/client"
import { LocalNotifications } from "@capacitor/local-notifications"
import { Capacitor } from "@capacitor/core"

interface MissedClockInCheckerProps {
  userId: string
}

export function MissedClockInChecker({ userId }: MissedClockInCheckerProps) {
  const supabase = createClient()
  const [lastCheck, setLastCheck] = useState<string | null>(null)

  useEffect(() => {
    // Verificar fichajes perdidos al cargar el componente
    checkMissedClockIns()

    // Verificar cada hora
    const intervalId = setInterval(
      () => {
        checkMissedClockIns()
      },
      60 * 60 * 1000,
    ) // 1 hora

    return () => clearInterval(intervalId)
  }, [userId])

  const checkMissedClockIns = async () => {
    try {
      console.log("[v0] Verificando fichajes perdidos...")

      // Obtener el perfil del empleado con su centro de trabajo
      const { data: profile } = await supabase
        .from("profiles")
        .select("*, work_centers(id, working_days, morning_start, morning_end, afternoon_start, afternoon_end)")
        .eq("id", userId)
        .single()

      if (!profile) {
        console.log("[v0] No se encontró el perfil del empleado")
        return
      }

      // Si el empleado no tiene centro de trabajo asignado, no podemos verificar
      const workCenter = Array.isArray(profile.work_centers) ? profile.work_centers[0] : profile.work_centers
      if (!workCenter) {
        console.log("[v0] El empleado no tiene centro de trabajo asignado")
        return
      }

      // Obtener la fecha de ayer
      const yesterday = new Date()
      yesterday.setDate(yesterday.getDate() - 1)
      yesterday.setHours(0, 0, 0, 0)

      const yesterdayEnd = new Date(yesterday)
      yesterdayEnd.setHours(23, 59, 59, 999)

      // Verificar si ayer era un día laboral
      const dayOfWeek = yesterday.getDay() // 0 = Domingo, 1 = Lunes, ..., 6 = Sábado
      const dayNames = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"]
      const yesterdayName = dayNames[dayOfWeek]

      if (!workCenter.working_days || !workCenter.working_days.includes(yesterdayName)) {
        console.log("[v0] Ayer no era un día laboral")
        return
      }

      // Verificar si el empleado fichó ayer
      const { data: records, error } = await supabase
        .from("time_records")
        .select("id")
        .eq("user_id", userId)
        .gte("clock_in_time", yesterday.toISOString())
        .lte("clock_in_time", yesterdayEnd.toISOString())

      if (error) {
        console.error("[v0] Error al verificar registros:", error)
        return
      }

      // Si no hay registros, el empleado no fichó ayer
      if (!records || records.length === 0) {
        console.log("[v0] El empleado no fichó ayer, enviando notificación...")
        await sendMissedClockInNotification(yesterday)
        setLastCheck(new Date().toISOString())
      } else {
        console.log("[v0] El empleado sí fichó ayer")
      }
    } catch (error) {
      console.error("[v0] Error al verificar fichajes perdidos:", error)
    }
  }

  const sendMissedClockInNotification = async (missedDate: Date) => {
    try {
      const dateStr = missedDate.toLocaleDateString("es-ES", {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
      })

      if (Capacitor.isNativePlatform()) {
        // Solicitar permisos si es necesario
        const permission = await LocalNotifications.checkPermissions()
        if (permission.display !== "granted") {
          await LocalNotifications.requestPermissions()
        }

        // Enviar notificación nativa
        await LocalNotifications.schedule({
          notifications: [
            {
              title: "⚠️ Fichaje Perdido",
              body: `No registraste tu entrada el ${dateStr}. Por favor, contacta con tu supervisor.`,
              id: Math.floor(Math.random() * 1000000),
              schedule: { at: new Date(Date.now() + 1000) },
              sound: "default",
              attachments: undefined,
              actionTypeId: "",
              extra: null,
            },
          ],
        })
      } else {
        // Notificación web
        if ("Notification" in window && Notification.permission === "granted") {
          new Notification("⚠️ Fichaje Perdido", {
            body: `No registraste tu entrada el ${dateStr}. Por favor, contacta con tu supervisor.`,
            icon: "/icon-192.png",
            badge: "/icon-192.png",
          })
        }
      }

      console.log("[v0] Notificación de fichaje perdido enviada")
    } catch (error) {
      console.error("[v0] Error al enviar notificación:", error)
    }
  }

  // Este componente no renderiza nada visible
  return null
}
