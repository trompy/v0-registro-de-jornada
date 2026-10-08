"use client"

import { useEffect, useState } from "react"
import { startBackgroundTracking } from "@/lib/background-tracking"
import { requestNotificationPermission } from "@/lib/notification-utils"
import { requestAllPermissions } from "@/lib/permissions"
import { syncEffectiveScheduleToNative } from "@/lib/effective-schedule"

interface BackgroundTrackingInitializerProps {
  userId: string
  autoStart?: boolean
}

export function BackgroundTrackingInitializer({ userId, autoStart = true }: BackgroundTrackingInitializerProps) {
  const [isEnabled, setIsEnabled] = useState(false)

  useEffect(() => {
    if (!userId || !autoStart) return

    // Mantener fresco el caché semanal del horario efectivo en el servicio nativo
    // (antes solo se sincronizaba desde EffectiveScheduleToday, que no se renderizaba)
    syncEffectiveScheduleToNative(userId)

    const storageKey = `auto_clock_enabled_${userId}`

    if (typeof window !== "undefined") {
      const stored = window.localStorage.getItem(storageKey)
      if (stored !== "true") {
        setIsEnabled(false)
        return
      }
      setIsEnabled(true)
    }

    const initializeTracking = async () => {
      console.log("[v0] 🚀 Inicializando sistema de fichaje automático...")
      console.log("[v0] 📱 Este proceso configurará el tracking para que funcione en segundo plano")

      console.log("[v0] 1/4 Solicitando permisos de ubicación...")
      const permissionsGranted = await requestAllPermissions()

      if (!permissionsGranted) {
        console.error("[v0] ❌ No se pudieron obtener los permisos necesarios")
        alert("Para que el fichaje automático funcione, debes permitir todos los permisos solicitados.")
        return
      }

      console.log("[v0] 2/4 Solicitando permisos de notificación...")
      await requestNotificationPermission()

      console.log("[v0] 3/4 Procesando permisos...")
      await new Promise((resolve) => setTimeout(resolve, 1500))

      console.log("[v0] 4/4 Iniciando rastreo en segundo plano...")
      const started = await startBackgroundTracking(userId)
      if (!started) {
        console.error("[v0] ❌ No se pudo iniciar el rastreo en segundo plano")
        setIsEnabled(false)
        if (typeof window !== "undefined") {
          window.localStorage.removeItem(storageKey)
        }
        return
      }

      console.log("[v0] ✅ Permisos configurados correctamente")
      console.log("[v0] ℹ️ El fichaje automático está activo mediante el servicio nativo de Android")
      console.log("[v0] ℹ️ El sistema funcionará incluso con la app cerrada")
      console.log("[v0] ℹ️ Asegúrate de que la app no esté en la lista de optimización de batería")
    }

    const timer = setTimeout(() => {
      initializeTracking()
    }, 2000)

    return () => clearTimeout(timer)
  }, [userId, autoStart])

  if (!isEnabled) {
    return null
  }

  return (
    <div className="fixed bottom-4 right-4 bg-green-500 text-white px-3 py-2 rounded-full text-xs shadow-lg z-50 flex items-center gap-2">
      <div className="w-2 h-2 bg-white rounded-full animate-pulse" />
      <span>Fichaje automático activo</span>
    </div>
  )
}
