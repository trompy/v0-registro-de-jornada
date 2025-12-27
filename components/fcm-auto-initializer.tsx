"use client"

import { useEffect, useRef } from "react"
import { createClient } from "@/lib/supabase/client"
import { requestFCMToken, saveFCMToken, onForegroundMessage, isFCMAvailable } from "@/lib/fcm-utils"
import { toast } from "sonner"
import { Capacitor } from "@capacitor/core"

export function FCMAutoInitializer() {
  const hasInitialized = useRef(false)

  useEffect(() => {
    // Solo ejecutar en el navegador web, no en la app nativa
    if (Capacitor.isNativePlatform()) {
      return
    }

    // Solo inicializar una vez
    if (hasInitialized.current) {
      return
    }

    const initializeFCM = async () => {
      try {
        console.log("[v0] FCM Auto Initializer: Iniciando...")

        // Verificar si FCM está disponible
        if (!isFCMAvailable()) {
          console.log("[v0] FCM Auto Initializer: FCM no disponible")
          return
        }

        // Obtener usuario actual
        const supabase = createClient()
        const {
          data: { user },
        } = await supabase.auth.getUser()

        if (!user) {
          console.log("[v0] FCM Auto Initializer: No hay usuario logueado")
          return
        }

        // Obtener perfil del usuario
        const { data: profile } = await supabase.from("profiles").select("company_id, role").eq("id", user.id).single()

        if (!profile) {
          console.log("[v0] FCM Auto Initializer: No se encontró perfil")
          return
        }

        // Verificar si ya tenemos permisos de notificaciones
        if ("Notification" in window && Notification.permission === "granted") {
          console.log("[v0] FCM Auto Initializer: Permisos ya concedidos, registrando token...")

          // Obtener el token FCM
          const token = await requestFCMToken()

          if (token) {
            // Guardar token en base de datos
            const saved = await saveFCMToken(user.id, profile.company_id, token)

            if (saved) {
              console.log("[v0] FCM Auto Initializer: Token registrado automáticamente")

              await onForegroundMessage((payload) => {
                const title = payload.notification?.title || "Nueva notificación"
                const body = payload.notification?.body || ""

                toast(title, {
                  description: body,
                  duration: 5000,
                })

                // Mostrar notificación del navegador si la app está en background
                if (document.hidden && Notification.permission === "granted") {
                  new Notification(title, {
                    body,
                    icon: "/icon-192x192.png",
                    badge: "/icon-192x192.png",
                  })
                }
              })
            } else {
              console.error("[v0] FCM Auto Initializer: Error al guardar token")
            }
          } else {
            console.log("[v0] FCM Auto Initializer: No se pudo obtener token")
          }
        } else if ("Notification" in window && Notification.permission === "default") {
          console.log(
            "[v0] FCM Auto Initializer: Permisos no concedidos aún. El usuario debe activar manualmente las notificaciones.",
          )
        } else {
          console.log("[v0] FCM Auto Initializer: Notificaciones bloqueadas por el usuario")
        }

        hasInitialized.current = true
      } catch (error) {
        console.error("[v0] FCM Auto Initializer: Error:", error)
      }
    }

    // Ejecutar después de un pequeño delay para asegurar que el usuario esté completamente cargado
    const timer = setTimeout(initializeFCM, 1000)

    return () => clearTimeout(timer)
  }, [])

  // Este componente no renderiza nada visible
  return null
}
