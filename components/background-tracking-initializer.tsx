"use client"

import { useEffect, useState } from "react"
import { requestNotificationPermission } from "@/lib/notification-utils"
import { requestAllPermissions } from "@/lib/permissions"

interface BackgroundTrackingInitializerProps {
  userId: string
  autoStart?: boolean
}

export function BackgroundTrackingInitializer({ userId, autoStart = true }: BackgroundTrackingInitializerProps) {
  const [initStatus, setInitStatus] = useState<"idle" | "initializing" | "ready" | "error">("idle")

  useEffect(() => {
    if (!userId || !autoStart) return

    const initializeTracking = async () => {
      setInitStatus("initializing")
      console.log("[v0] 🚀 Inicializando sistema de fichaje automático...")
      console.log("[v0] 📱 Este proceso configurará el tracking para que funcione en segundo plano")

      try {
        console.log("[v0] 1/3 Solicitando todos los permisos necesarios...")
        const permissions = await requestAllPermissions()

        console.log("[v0] Resultado de permisos:", permissions)

        if (!permissions.location) {
          console.error("[v0] ❌ No se obtuvieron permisos de ubicación")
          alert(
            "Para que el fichaje automático funcione, debes permitir el acceso a la ubicación.\n\n" +
            "Por favor, permite el acceso a la ubicación cuando se solicite."
          )
          setInitStatus("error")
          return
        }

        if (!permissions.backgroundLocation) {
          console.warn("[v0] ⚠️ No se obtuvieron permisos de ubicación en segundo plano")
          alert(
            "IMPORTANTE: Para que el fichaje automático funcione cuando la app esté cerrada, necesitas:\n\n" +
            "1. Ir a Configuración > Aplicaciones > Registro de Jornada\n" +
            "2. Tocar en 'Permisos'\n" +
            "3. Tocar en 'Ubicación'\n" +
            "4. Seleccionar 'Permitir todo el tiempo'\n\n" +
            "Sin este permiso, el fichaje automático solo funcionará con la app abierta."
          )
        }

        console.log("[v0] 2/3 Verificando permisos de notificación...")
        await requestNotificationPermission()

        console.log("[v0] 3/3 Finalizando configuración...")
        await new Promise((resolve) => setTimeout(resolve, 1000))

        console.log("[v0] ✅ Sistema de fichaje automático configurado correctamente")
        console.log("[v0] ✅ El sistema funcionará incluso con la app cerrada (si se configuró 'Permitir todo el tiempo')")
        console.log("[v0] ℹ️ Asegúrate de que la app no esté en la lista de optimización de batería")

        setInitStatus("ready")
      } catch (error) {
        console.error("[v0] ❌ Error al inicializar tracking:", error)
        setInitStatus("error")
      }
    }

    const timer = setTimeout(() => {
      initializeTracking()
    }, 2000)

    return () => clearTimeout(timer)
  }, [userId, autoStart])

  if (initStatus === "idle" || initStatus === "initializing") {
    return (
      <div className="fixed bottom-4 right-4 bg-blue-500 text-white px-3 py-2 rounded-full text-xs shadow-lg z-50 flex items-center gap-2">
        <div className="w-2 h-2 bg-white rounded-full animate-pulse" />
        <span>Configurando fichaje automático...</span>
      </div>
    )
  }

  if (initStatus === "error") {
    return (
      <div className="fixed bottom-4 right-4 bg-red-500 text-white px-3 py-2 rounded-full text-xs shadow-lg z-50 flex items-center gap-2">
        <div className="w-2 h-2 bg-white rounded-full" />
        <span>Error en fichaje automático</span>
      </div>
    )
  }

  return (
    <div className="fixed bottom-4 right-4 bg-green-500 text-white px-3 py-2 rounded-full text-xs shadow-lg z-50 flex items-center gap-2">
      <div className="w-2 h-2 bg-white rounded-full animate-pulse" />
      <span>Fichaje automático activo</span>
    </div>
  )
}
