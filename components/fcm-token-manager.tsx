"use client"

import { useEffect, useState } from "react"
<<<<<<< HEAD
import { createClient } from "@/lib/supabase/client"
import { requestFCMToken, saveFCMToken, onForegroundMessage, isFCMAvailable, requestFCMTokenNative, setupNativeNotificationListeners } from "@/lib/fcm-utils"
=======
import { createBrowserClient } from "@supabase/ssr"
import { requestFCMToken, saveFCMToken, onForegroundMessage, isFCMAvailable } from "@/lib/fcm-utils"
>>>>>>> 4779636e86a1b22d071f01533b35ea29bc7c2732
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Bell, BellOff } from "lucide-react"
import { toast } from "sonner"
import { Capacitor } from "@capacitor/core"

export function FCMTokenManager() {
  const [isEnabled, setIsEnabled] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [fcmAvailable, setFcmAvailable] = useState(false)
  const [isNative, setIsNative] = useState(false)

  useEffect(() => {
    setFcmAvailable(isFCMAvailable())
    setIsNative(Capacitor.isNativePlatform())

    if (!Capacitor.isNativePlatform() && "Notification" in window) {
      setIsEnabled(Notification.permission === "granted")
    }

<<<<<<< HEAD
    // Verificar tokens existentes al cargar (siempre verificar primero en BD)
    const checkExistingTokens = async () => {
      try {
        const supabase = createClient()
=======
    checkExistingToken()
>>>>>>> 4779636e86a1b22d071f01533b35ea29bc7c2732

    if (isEnabled) {
      setupForegroundListener()
    }
  }, [])

  const setupForegroundListener = async () => {
    try {
      await onForegroundMessage((payload) => {
        const title = payload.notification?.title || "Nueva notificación"
        const body = payload.notification?.body || ""

        toast(title, {
          description: body,
          duration: 5000,
        })

        if (!isNative && document.hidden && Notification.permission === "granted") {
          new Notification(title, {
            body,
            icon: "/icon-192x192.png",
            badge: "/icon-192x192.png",
          })
        }
      })
      console.log("[v0] FCM: Listener de primer plano configurado")
    } catch (error) {
      console.error("[v0] FCM: Error configurando listener:", error)
    }
  }

  const checkExistingToken = async () => {
    try {
      const supabase = createBrowserClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      )

      const {
        data: { user },
      } = await supabase.auth.getUser()

      if (!user) return

      const { data: tokens } = await supabase
        .from("fcm_tokens")
        .select("*")
        .eq("user_id", user.id)
        .eq("is_active", true)
        .limit(1)

      if (tokens && tokens.length > 0) {
        console.log("[v0] FCM: Token existente encontrado")
        setIsEnabled(true)
      }
    } catch (error) {
      console.error("[v0] FCM: Error verificando token existente:", error)
    }
  }

  const handleEnableNotifications = async () => {
    setIsLoading(true)
    try {
      if (!isNative && Notification.permission === "denied") {
        toast.error("Notificaciones bloqueadas", {
          description:
            "Has bloqueado las notificaciones. Por favor, haz clic en el candado de la barra de direcciones y selecciona 'Permitir' para activarlas.",
          duration: 8000,
        })
        setIsLoading(false)
        return
      }

<<<<<<< HEAD
      // Obtener usuario actual
      const supabase = createClient()
=======
      const supabase = createBrowserClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      )
>>>>>>> 4779636e86a1b22d071f01533b35ea29bc7c2732

      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) {
        toast.error("Error: No hay sesión de usuario")
        return
      }

      const { data: profile } = await supabase.from("profiles").select("company_id").eq("id", user.id).single()

      if (!profile) {
        toast.error("Error: No se encontró el perfil")
        return
      }

      console.log("[v0] FCM: Solicitando token...")
      const token = await requestFCMToken()

      if (!token) {
        if (isNative) {
          toast.error("No se pudo obtener el token de notificaciones", {
            description: "Verifica que hayas permitido las notificaciones en la configuración de la app.",
          })
        } else {
          if (Notification.permission === "denied") {
            toast.error("Permiso denegado", {
              description:
                "Debes permitir las notificaciones en tu navegador. Haz clic en el candado de la barra de direcciones.",
              duration: 8000,
            })
          } else {
            toast.error("No se pudo obtener el token de notificaciones", {
              description: "Verifica tu conexión a internet o intenta recargar la página.",
            })
          }
        }
        return
      }

      console.log("[v0] FCM: Token obtenido, guardando...")
      const saved = await saveFCMToken(user.id, profile.company_id, token)
      if (!saved) {
        toast.error("Error al guardar el token de notificaciones")
        return
      }

      console.log("[v0] FCM: Token guardado, configurando listener...")
      await setupForegroundListener()

      setIsEnabled(true)
      toast.success("Notificaciones push activadas correctamente")
    } catch (error) {
      console.error("[v0] FCM: Error al activar notificaciones:", error)
      toast.error("Error al activar notificaciones push")
    } finally {
      setIsLoading(false)
    }
  }

  const handleDisableNotifications = async () => {
    setIsLoading(true)
    try {
      const supabase = createClient()

      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) {
        toast.error("Error: No hay sesión de usuario")
        return
      }

      await supabase.from("fcm_tokens").delete().eq("user_id", user.id)

      setIsEnabled(false)
      toast.success("Notificaciones push desactivadas")
    } catch (error) {
      console.error("[v0] FCM: Error al desactivar notificaciones:", error)
      toast.error("Error al desactivar notificaciones push")
    } finally {
      setIsLoading(false)
    }
  }

  if (!fcmAvailable) {
    return (
      <Card className="p-4 bg-muted">
        <div className="space-y-2">
          <p className="text-sm font-medium text-foreground">Notificaciones Push no disponibles</p>
          <p className="text-xs text-muted-foreground">Posibles razones:</p>
          <ul className="text-xs text-muted-foreground space-y-1 ml-4 list-disc">
            <li>Faltan variables de entorno de Firebase (NEXT_PUBLIC_FIREBASE_API_KEY, etc.)</li>
            <li>El navegador no soporta notificaciones push</li>
            <li>Estás usando HTTP en lugar de HTTPS</li>
          </ul>
          <p className="text-xs text-muted-foreground mt-2">Revisa la consola del navegador (F12) para más detalles.</p>
        </div>
      </Card>
    )
  }

  return (
    <Card className="p-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          {isEnabled ? (
            <Bell className="h-5 w-5 text-green-500" />
          ) : (
            <BellOff className="h-5 w-5 text-muted-foreground" />
          )}
          <div>
            <h3 className="font-semibold">Notificaciones Push {isNative ? "(Android)" : "(Web)"}</h3>
            <p className="text-sm text-muted-foreground">
              {isEnabled
                ? "Recibirás notificaciones incluso con la app cerrada"
                : "Activa para recibir notificaciones en tiempo real"}
            </p>
          </div>
        </div>
        <Button
          onClick={isEnabled ? handleDisableNotifications : handleEnableNotifications}
          disabled={isLoading}
          variant={isEnabled ? "destructive" : "default"}
        >
          {isLoading ? "Procesando..." : isEnabled ? "Desactivar" : "Activar"}
        </Button>
      </div>
    </Card>
  )
}
