"use client"

import { useEffect, useRef } from "react"
import { shouldSendReminder, sendWhatsAppReminder } from "@/lib/whatsapp-utils"

interface WhatsAppReminderMonitorProps {
  userId: string
  companyId: string
}

export function WhatsAppReminderMonitor({ userId, companyId }: WhatsAppReminderMonitorProps) {
  const lastCheckRef = useRef<string>("")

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

      if (result.should && result.phoneNumber && result.employeeName && result.workCenterName) {
        console.log("[v0] ✅ Enviando recordatorio de WhatsApp")
        const whatsappUrl = await sendWhatsAppReminder(result.phoneNumber, result.employeeName, result.workCenterName)
        console.log("[v0] URL de WhatsApp:", whatsappUrl)

        // Abrir WhatsApp en una nueva pestaña
        window.open(whatsappUrl, "_blank")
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
