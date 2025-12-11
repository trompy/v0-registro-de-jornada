"use client"

import { useEffect, useState } from "react"
import { createBrowserClient } from "@supabase/ssr"
import { requestFCMToken, saveFCMToken, onForegroundMessage, isFCMAvailable, requestFCMTokenNative, setupNativeNotificationListeners } from "@/lib/fcm-utils"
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
    const native = Capacitor.isNativePlatform()
    setIsNative(native)
    setFcmAvailable(isFCMAvailable())

    // Configurar listeners para Android nativo
    if (native) {
      setupNativeNotificationListeners()
    }

    // Verificar tokens existentes al cargar (siempre verificar primero en BD)
    const checkExistingTokens = async () => {
      try {
        const supabase = createBrowserClient(
          process.env.NEXT_PUBLIC_SUPABASE_URL!,
          process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        )

        const { data: { user } } = await supabase.auth.getUser()
        if (user) {
          const { data: tokens } = await supabase
            .from("fcm_tokens")
            .select("token")
            .eq("user_id", user.id)
            .eq("is_active", true)
            .limit(1)

          // El estado se basa en si hay tokens activos en la BD
          if (tokens && tokens.length > 0) {
            console.log("[v0] FCM: Token activo encontrado en BD, habilitando notificaciones")
            setIsEnabled(true)
          } else {
            console.log("[v0] FCM: No hay tokens activos en BD, deshabilitando notificaciones")
            setIsEnabled(false)
          }
        }
      } catch (error) {
        console.error("[v0] FCM: Error verificando tokens existentes:", error)
        // En caso de error, verificar permisos como fallback solo para web
        if (!native && "Notification" in window) {
          setIsEnabled(Notification.permission === "granted")
        }
      }
    }

    // Siempre verificar tokens en BD primero (tanto web como Android)
    checkExistingTokens()
    
    // Para web, también verificar permisos del navegador como referencia
    // pero el estado principal viene de la BD
    if (!native && "Notification" in window) {
      // Solo actualizar si no hay tokens en BD y el permiso está concedido
      // (esto es solo informativo, el estado real viene de la BD)
      console.log("[v0] FCM: Permiso del navegador:", Notification.permission)
    }
  }, [])

  const handleEnableNotifications = async () => {
    setIsLoading(true)
    try {
      if (Notification.permission === "denied") {
        toast.error("Notificaciones bloqueadas", {
          description:
            "Has bloqueado las notificaciones. Por favor, haz clic en el candado de la barra de direcciones y selecciona 'Permitir' para activarlas.",
          duration: 8000,
        })
        setIsLoading(false)
        return
      }

      // Obtener usuario actual
      const supabase = createBrowserClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      )

      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) {
        toast.error("Error: No hay sesión de usuario")
        return
      }

      // Obtener perfil del usuario
      const { data: profile } = await supabase.from("profiles").select("company_id").eq("id", user.id).single()

      if (!profile) {
        toast.error("Error: No se encontró el perfil")
        return
      }

      // Detección automática de plataforma
      let token: string | null = null
      if (isNative) {
        // Android nativo
        token = await requestFCMTokenNative()
        if (token === "pending-native-token") {
          // El token se guardará automáticamente cuando llegue
          setIsEnabled(true)
          toast.success("Notificaciones push activadas. El token se registrará automáticamente.")
          setIsLoading(false)
          return
        }
      } else {
        // Web
        token = await requestFCMToken()
      }

      if (!token) {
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
        return
      }

      // Guardar token en base de datos
      const saved = await saveFCMToken(user.id, profile.company_id, token)
      if (!saved) {
        toast.error("Error al guardar el token de notificaciones")
        setIsEnabled(false) // Asegurar que el estado refleje el error
        return
      }

      // Verificar que el token se guardó correctamente
      const { data: tokens } = await supabase
        .from("fcm_tokens")
        .select("token")
        .eq("user_id", user.id)
        .eq("is_active", true)
        .limit(1)

      if (tokens && tokens.length > 0) {
        console.log("[v0] FCM: Token guardado y verificado en BD")
        setIsEnabled(true)
      } else {
        console.error("[v0] FCM: Token no encontrado después de guardar")
        setIsEnabled(false)
        toast.error("Error: El token no se guardó correctamente")
        return
      }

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
      const supabase = createBrowserClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      )

      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) {
        toast.error("Error: No hay sesión de usuario")
        setIsLoading(false)
        return
      }

      // Eliminar todos los tokens FCM del usuario
      const { error } = await supabase.from("fcm_tokens").delete().eq("user_id", user.id)

      if (error) {
        console.error("[v0] FCM: Error al eliminar tokens:", error)
        toast.error("Error al desactivar notificaciones push")
        return
      }

      // Verificar que los tokens se eliminaron correctamente
      const { data: tokens } = await supabase
        .from("fcm_tokens")
        .select("token")
        .eq("user_id", user.id)
        .eq("is_active", true)
        .limit(1)

      if (!tokens || tokens.length === 0) {
        console.log("[v0] FCM: Tokens eliminados correctamente")
        setIsEnabled(false)
        toast.success("Notificaciones push desactivadas")
      } else {
        console.error("[v0] FCM: Aún hay tokens activos después de eliminar")
        setIsEnabled(true) // Mantener estado si no se eliminaron
        toast.error("Error: No se pudieron eliminar todos los tokens")
      }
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
        <p className="text-sm text-muted-foreground">
          Las notificaciones push no están disponibles en este navegador o no se ha configurado Firebase.
        </p>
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
