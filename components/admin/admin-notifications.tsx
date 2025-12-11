"use client"

import { useEffect, useState } from "react"
import { createClient } from "../../lib/supabase/client"
import { Bell, BellOff } from "lucide-react"
import { Button } from "@/components/ui/button"
import { toast } from "sonner"
import { Capacitor } from "@capacitor/core"
import { fcmNative } from "@/lib/fcm-native"
import { requestFCMToken, saveFCMToken } from "@/lib/fcm-utils"

// Funciones de notificación inline para evitar problemas de imports
async function showAdminNotification(title: string, body: string) {
  console.log("[v0] Mostrando notificación admin:", title, body)

  // Toast en pantalla
  if (document.visibilityState === "visible") {
    toast.info(title, {
      description: body,
      duration: 6000,
      position: "top-center",
    })
  }

  // Sonido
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

  // Vibración
  try {
    if ("vibrate" in navigator) {
      navigator.vibrate([100, 50, 100])
    }
  } catch (error) {
    console.log("[v0] No se pudo vibrar:", error)
  }

  // Notificación nativa
  try {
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
  const [isEnabled, setIsEnabled] = useState(true)
  const [lastNotificationTime, setLastNotificationTime] = useState<number>(0)
  const supabase = createClient()

  // Inicializar FCM automáticamente cuando el admin abre el panel
  useEffect(() => {
    const initializeFCM = async () => {
      try {
        console.log("[v0] Admin panel: Inicializando FCM...")
        
        if (Capacitor.isNativePlatform()) {
          // Android: Inicializar FCM nativo
          await fcmNative.initialize()
          
          // Intentar guardar token pendiente si existe
          await fcmNative.retryPendingToken()
          
          // Verificar permisos y registrar si ya están concedidos
          try {
            const { PushNotifications } = await import("@capacitor/push-notifications")
            const permStatus = await PushNotifications.checkPermissions()
            
            if (permStatus.receive === 'granted') {
              console.log("[v0] Admin panel: Permisos concedidos, registrando token FCM...")
              await PushNotifications.register()
            } else {
              console.log("[v0] Admin panel: Permisos no concedidos aún")
            }
          } catch (e) {
            console.error("[v0] Admin panel: Error verificando permisos FCM:", e)
          }
        } else {
          // Web: Inicializar FCM web
          try {
            const token = await requestFCMToken()
            if (token) {
              // Obtener company_id del usuario
              const { data: profile } = await supabase
                .from("profiles")
                .select("company_id")
                .eq("id", userId)
                .single()
              
              if (profile?.company_id) {
                await saveFCMToken(userId, profile.company_id, token)
                console.log("[v0] Admin panel: Token FCM web guardado")
              }
            }
          } catch (e) {
            console.error("[v0] Admin panel: Error inicializando FCM web:", e)
          }
        }
      } catch (error) {
        console.error("[v0] Admin panel: Error inicializando FCM:", error)
      }
    }

    initializeFCM()
  }, [userId, supabase])

  useEffect(() => {
    if (!isEnabled) return

    console.log("[v0] Iniciando suscripción a notificaciones de admin")

    const updateSessionActivity = async () => {
      if (typeof window !== "undefined" && (window as any).__updateSessionActivity) {
        await (window as any).__updateSessionActivity()
      }
    }

    // Suscribirse a cambios en time_records
    const channel = supabase
      .channel("admin-notifications")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "time_records",
        },
        async (payload) => {
          console.log("[v0] Cambio detectado en time_records:", payload)

          await updateSessionActivity()

          // Evitar notificaciones duplicadas (debounce de 2 segundos)
          const now = Date.now()
          if (now - lastNotificationTime < 2000) {
            console.log("[v0] Notificación ignorada (debounce)")
            return
          }
          setLastNotificationTime(now)

          try {
            // Obtener información del empleado
            const recordData = payload.new as any
            if (!recordData || !recordData.user_id) return

            // No notificar si el admin es quien fichó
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

            if (payload.eventType === "INSERT") {
              // Fichaje de entrada
              const time = new Date(recordData.clock_in_time).toLocaleTimeString("es-ES", {
                hour: "2-digit",
                minute: "2-digit",
              })
              await showAdminNotification(
                `✅ Fichaje de Entrada`,
                `${employeeName} ha fichado entrada en ${centerName} a las ${time}`,
              )
            } else if (payload.eventType === "UPDATE" && recordData.clock_out_time) {
              // Fichaje de salida
              const time = new Date(recordData.clock_out_time).toLocaleTimeString("es-ES", {
                hour: "2-digit",
                minute: "2-digit",
              })
              const hours = recordData.calculated_hours ? `${recordData.calculated_hours.toFixed(2)}h trabajadas` : ""
              await showAdminNotification(
                `🏁 Fichaje de Salida`,
                `${employeeName} ha fichado salida en ${centerName} a las ${time}. ${hours}`,
              )
            }
          } catch (error) {
            console.error("[v0] Error procesando notificación:", error)
          }
        },
      )
      .subscribe()

    // Solicitar permisos de notificación
    if ("Notification" in window && Notification.permission === "default") {
      Notification.requestPermission().then((permission) => {
        console.log("[v0] Permiso de notificación:", permission)
      })
    }
    // Solicitar permisos de notificaciones nativas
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
      supabase.removeChannel(channel)
    }
  }, [isEnabled, userId, lastNotificationTime])

  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={() => setIsEnabled(!isEnabled)}
      title={isEnabled ? "Desactivar notificaciones" : "Activar notificaciones"}
    >
      {isEnabled ? <Bell className="h-4 w-4 text-green-600" /> : <BellOff className="h-4 w-4 text-muted-foreground" />}
    </Button>
  )
}
