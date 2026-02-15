"use client"

import { useEffect, useRef } from "react"
import { App } from "@capacitor/app"
import { Capacitor } from "@capacitor/core"
import { toast } from "sonner"
import { shouldSendReminder, sendWhatsAppReminder } from "@/lib/whatsapp-utils"
import { showClockNotification } from "@/lib/notification-utils"

interface WhatsAppReminderMonitorProps {
  userId: string
  companyId: string
}

export function WhatsAppReminderMonitor({ userId, companyId }: WhatsAppReminderMonitorProps) {
  const lastCheckRef = useRef<string>("")
  const lastSentRef = useRef<string>("")
  const lastNoticeRef = useRef<string>("")

  useEffect(() => {
    console.log("[v0] WhatsAppReminderMonitor montado")
    console.log("[v0] userId:", userId)
    console.log("[v0] companyId:", companyId)

    const checkReminder = async () => {
      const now = new Date()
      const checkKey = `${now.getHours()}:${Math.floor(now.getMinutes() / 5)}`

      // Solo verificar cada 5 minutos
      if (lastCheckRef.current === checkKey) {
        return
      }

      lastCheckRef.current = checkKey

      console.log("[v0] Verificando si debe enviar recordatorio...")
      const result = await shouldSendReminder(userId, companyId)
      console.log("[v0] Resultado de verificación:", result)

      if (result.should && result.shift && result.phoneNumber && result.employeeName && result.workCenterName) {
        const todayKey = new Date().toISOString().split("T")[0]
        const sentKey = `whatsapp_reminder_sent_${userId}_${todayKey}_${result.shift}`
        const lastSent = typeof window !== "undefined" ? window.localStorage.getItem(sentKey) : null

        if (lastSentRef.current === sentKey || lastSent === "true") {
          console.log("[v0] ℹ️ Recordatorio ya enviado para este turno")
          if (lastNoticeRef.current !== sentKey) {
            toast.info("Recordatorio ya enviado", {
              description: "Ya se envió el recordatorio de este turno.",
              duration: 4000,
            })
            lastNoticeRef.current = sentKey
          }
          return
        }

        console.log("[v0] ✅ Enviando recordatorio de WhatsApp")
        await showClockNotification(
          "⏰ Recordatorio WhatsApp",
          `Es la hora de fichar en ${result.workCenterName}.`,
        )
        const whatsappUrl = await sendWhatsAppReminder(result.phoneNumber, result.employeeName, result.workCenterName)
        console.log("[v0] URL de WhatsApp:", whatsappUrl)

        // Abrir WhatsApp con el manejador adecuado
        let opened = false
        try {
          if (Capacitor.isNativePlatform()) {
            await App.openUrl({ url: whatsappUrl })
            opened = true
          } else {
            const win = window.open(whatsappUrl, "_blank")
            opened = Boolean(win)
          }
        } catch (error) {
          console.error("[v0] Error al abrir WhatsApp:", error)
          opened = false
        }

        if (!opened) {
          toast.error("No se pudo abrir WhatsApp", {
            description: "Revisa que WhatsApp esté instalado o permite ventanas emergentes.",
            duration: 5000,
          })
        }

        lastSentRef.current = sentKey
        if (typeof window !== "undefined") {
          window.localStorage.setItem(sentKey, "true")
        }
      } else {
        console.log("[v0] ❌ No se debe enviar recordatorio en este momento")
      }
    }

    // Verificar inmediatamente
    checkReminder()

    // Verificar cada minuto
    const interval = setInterval(checkReminder, 60000)

    return () => clearInterval(interval)
  }, [userId, companyId])

  return null
}
