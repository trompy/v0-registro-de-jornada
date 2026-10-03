"use client"

import { useEffect, useMemo, useState } from "react"
import { createClient } from "../../lib/supabase/client"
import { Bell, BellOff } from "lucide-react"
import { Button } from "@/components/ui/button"
import { toast } from "sonner"
import { useCompany } from "@/lib/company-context"
import {
  appendAdminNotificationHistory,
  loadAdminNotificationSettings,
  saveAdminNotificationSettings,
  type AdminNotificationChannel,
  type AdminNotificationType,
} from "@/lib/admin-notification-storage"

// Funciones de notificación inline para evitar problemas de imports
async function showAdminNotification(
  title: string,
  body: string,
  channels: Record<AdminNotificationChannel, boolean>,
) {
  console.log("[v0] Mostrando notificación admin:", title, body)

  // Toast en pantalla
  if (channels.toast && document.visibilityState === "visible") {
    toast.info(title, {
      description: body,
      duration: 6000,
      position: "top-center",
    })
  }

  // Sonido
  if (channels.sound) {
    try {
    const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)()
    const oscillator = audioContext.createOscillator()
    const gainNode = audioContext.createGain()

    oscillator.connect(gainNode)
    gainNode.connect(audioContext.destination)

    oscillator.frequency.value = 600
    oscillator.type = "sine"

    gainNode.gain.setValueAtTime(0, audioContext.currentTime)
    gainNode.gain.linearRampToValueAtTime(0.2, audioContext.currentTime + 0.1)
    gainNode.gain.linearRampToValueAtTime(0, audioContext.currentTime + 0.3)

    oscillator.start(audioContext.currentTime)
    oscillator.stop(audioContext.currentTime + 0.3)
    } catch (error) {
      console.log("[v0] No se pudo reproducir sonido:", error)
    }
  }

  // Vibración
  if (channels.vibrate) {
    try {
      if ("vibrate" in navigator) {
        navigator.vibrate([100, 50, 100])
      }
    } catch (error) {
      console.log("[v0] No se pudo vibrar:", error)
    }
  }

  // Notificación nativa
  try {
    if (!channels.native) return
    const { LocalNotifications } = await import("@capacitor/local-notifications")

    const permission = await LocalNotifications.checkPermissions()
    if (permission.display === "granted") {
      await LocalNotifications.schedule({
        notifications: [
          {
            title,
            body,
            id: Date.now(),
            schedule: { at: new Date(Date.now() + 100) },
            sound: "default",
            smallIcon: "ic_stat_icon_config_sample",
            iconColor: "#488AFF",
          },
        ],
      })
    }
  } catch (error) {
    // Fallback a notificaciones web
    if ("Notification" in window && Notification.permission === "granted") {
      try {
        const notification = new Notification(title, {
          body,
          icon: "/icon.png",
          badge: "/icon.png",
          vibrate: [100, 50, 100],
        })
        setTimeout(() => notification.close(), 5000)
      } catch (err) {
        console.log("[v0] Error notificación web:", err)
      }
    }
  }
}

interface AdminNotificationsProps {
  userId: string
}

export function AdminNotifications({ userId }: AdminNotificationsProps) {
  const { selectedCompanyId } = useCompany()
  const [isEnabled, setIsEnabled] = useState(true)
  const [lastNotificationTime, setLastNotificationTime] = useState<number>(0)
  const [lastCorrectionNotificationTime, setLastCorrectionNotificationTime] = useState<number>(0)
  const supabase = createClient()
  const settings = useMemo(() => {
    if (!selectedCompanyId) return null
    return loadAdminNotificationSettings(selectedCompanyId, userId)
  }, [selectedCompanyId, userId])

  useEffect(() => {
    if (!settings) return
    setIsEnabled(settings.enabled)
  }, [settings])

  useEffect(() => {
    if (!selectedCompanyId) return
    const refreshSettings = () => {
      const next = loadAdminNotificationSettings(selectedCompanyId, userId)
      setIsEnabled(next.enabled)
    }
    window.addEventListener("admin-notification-settings-updated", refreshSettings)
    return () => {
      window.removeEventListener("admin-notification-settings-updated", refreshSettings)
    }
  }, [selectedCompanyId, userId])

  useEffect(() => {
    if (!isEnabled || !selectedCompanyId || !settings) return

    console.log("[v0] Iniciando suscripción a notificaciones de admin para empresa:", selectedCompanyId)

    const updateSessionActivity = async () => {
      if (typeof window !== "undefined" && (window as any).__updateSessionActivity) {
        await (window as any).__updateSessionActivity()
      }
    }

    const timeRecordsChannel = supabase
      .channel("admin-notifications-time-records")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "time_records",
          filter: `company_id=eq.${selectedCompanyId}`,
        },
        async (payload) => {
          console.log("[v0] Cambio detectado en time_records:", payload)

          await updateSessionActivity()

          const now = Date.now()
          if (now - lastNotificationTime < 2000) {
            console.log("[v0] Notificación ignorada (debounce)")
            return
          }
          setLastNotificationTime(now)

          try {
            const recordData = payload.new as any
            if (!recordData || !recordData.user_id) return

            if (recordData.user_id === userId) {
              console.log("[v0] No notificar, el admin fichó")
              return
            }

            const { data: employeeData } = await supabase
              .from("profiles")
              .select("full_name")
              .eq("id", recordData.user_id)
              .single()

            const { data: centerData } = await supabase
              .from("work_centers")
              .select("name")
              .eq("id", recordData.work_center_id)
              .single()

            const employeeName = employeeData?.full_name || "Un empleado"
            const centerName = centerData?.name || "un centro"

            if (payload.eventType === "INSERT" && settings.types.clock_in) {
              const time = new Date(recordData.clock_in_time).toLocaleTimeString("es-ES", {
                hour: "2-digit",
                minute: "2-digit",
              })
              const title = "✅ Fichaje de Entrada"
              const body = `${employeeName} ha fichado entrada en ${centerName} a las ${time}`
              await showAdminNotification(
                title,
                body,
                settings.channels,
              )
              appendAdminNotificationHistory(selectedCompanyId, userId, {
                id: `${Date.now()}_${recordData.id || "clock_in"}`,
                type: "clock_in",
                title,
                body,
                createdAt: new Date().toISOString(),
              })
            } else if (payload.eventType === "UPDATE" && recordData.clock_out_time) {
              if (!settings.types.clock_out) return
              const time = new Date(recordData.clock_out_time).toLocaleTimeString("es-ES", {
                hour: "2-digit",
                minute: "2-digit",
              })
              const hours = recordData.calculated_hours ? `${recordData.calculated_hours.toFixed(2)}h trabajadas` : ""
              const title = "🏁 Fichaje de Salida"
              const body = `${employeeName} ha fichado salida en ${centerName} a las ${time}. ${hours}`
              await showAdminNotification(title, body, settings.channels)
              appendAdminNotificationHistory(selectedCompanyId, userId, {
                id: `${Date.now()}_${recordData.id || "clock_out"}`,
                type: "clock_out",
                title,
                body,
                createdAt: new Date().toISOString(),
              })
            }
          } catch (error) {
            console.error("[v0] Error procesando notificación:", error)
          }
        },
      )
      .subscribe((status) => {
        console.log("[v0] Estado de suscripción de fichajes:", status)
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          console.log("[v0] ⚠️ Error temporal en suscripción de fichajes, Supabase reintentará automáticamente")
        }
      })

    const correctionsChannel = supabase
      .channel("admin-notifications-corrections")
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "time_record_correction_requests",
          filter: `company_id=eq.${selectedCompanyId}`,
        },
        async (payload) => {
          console.log("[v0] Nueva solicitud de corrección detectada:", payload)

          await updateSessionActivity()

          const now = Date.now()
          if (now - lastCorrectionNotificationTime < 2000) {
            console.log("[v0] Notificación de corrección ignorada (debounce)")
            return
          }
          setLastCorrectionNotificationTime(now)

          try {
            const correctionData = payload.new as any
            if (!correctionData || !correctionData.user_id) return

            if (correctionData.user_id === userId) {
              console.log("[v0] No notificar, el admin creó su propia corrección")
              return
            }

            if (correctionData.status !== "pending") {
              return
            }

            const { data: employeeData } = await supabase
              .from("profiles")
              .select("full_name")
              .eq("id", correctionData.user_id)
              .single()

            const employeeName = employeeData?.full_name || "Un empleado"

            const correctionDate = correctionData.requested_clock_in_time
              ? new Date(correctionData.requested_clock_in_time).toLocaleDateString("es-ES")
              : "desconocida"

            if (!settings.types.correction) return
            const title = "📝 Nueva Corrección Pendiente"
            const body = `${employeeName} ha solicitado una corrección de fichaje para el ${correctionDate}`
            await showAdminNotification(title, body, settings.channels)
            appendAdminNotificationHistory(selectedCompanyId, userId, {
              id: `${Date.now()}_${correctionData.id || "correction"}`,
              type: "correction",
              title,
              body,
              createdAt: new Date().toISOString(),
            })
          } catch (error) {
            console.error("[v0] Error procesando notificación de corrección:", error)
          }
        },
      )
      .subscribe((status) => {
        console.log("[v0] Estado de suscripción de correcciones:", status)
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          console.log("[v0] ⚠️ Error temporal en suscripción de correcciones, Supabase reintentará automáticamente")
        }
      })

    if ("Notification" in window && Notification.permission === "default") {
      Notification.requestPermission().then((permission) => {
        console.log("[v0] Permiso de notificación:", permission)
      })
    }
    ;(async () => {
      try {
        const { LocalNotifications } = await import("@capacitor/local-notifications")
        const permission = await LocalNotifications.checkPermissions()
        if (permission.display !== "granted") {
          await LocalNotifications.requestPermissions()
        }
      } catch (error) {
        console.log("[v0] Notificaciones nativas no disponibles")
      }
    })()

    return () => {
      console.log("[v0] Desuscribiendo de notificaciones de admin")
      supabase.removeChannel(timeRecordsChannel)
      supabase.removeChannel(correctionsChannel)
    }
  }, [isEnabled, userId, lastNotificationTime, lastCorrectionNotificationTime, selectedCompanyId, settings])

  const toggleEnabled = () => {
    if (!selectedCompanyId || !settings) {
      setIsEnabled((prev) => !prev)
      return
    }
    const next = { ...settings, enabled: !isEnabled }
    saveAdminNotificationSettings(selectedCompanyId, userId, next)
    setIsEnabled(!isEnabled)
  }

  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={toggleEnabled}
      title={isEnabled ? "Desactivar notificaciones" : "Activar notificaciones"}
    >
      {isEnabled ? <Bell className="h-4 w-4 text-green-600" /> : <BellOff className="h-4 w-4 text-muted-foreground" />}
    </Button>
  )
}
