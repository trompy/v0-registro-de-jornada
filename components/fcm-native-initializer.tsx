"use client"

import { useEffect, useState } from "react"
import { Capacitor } from "@capacitor/core"
import { fcmNative } from "@/lib/fcm-native"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Bell, CheckCircle2, AlertCircle } from "lucide-react"
import { createClient } from "@/lib/supabase/client"

interface FCMNativeInitializerProps {
  mode?: "full" | "headless"
}

export function FCMNativeInitializer({ mode = "full" }: FCMNativeInitializerProps) {
  const [isNative, setIsNative] = useState(false)
  const [isEnabled, setIsEnabled] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [statusMessage, setStatusMessage] = useState("")

  console.log("[v0] FCMNativeInitializer - Inicializando con mode:", mode)

  useEffect(() => {
    console.log("[v0] FCMNativeInitializer - useEffect ejecutándose")

    const checkPlatform = async () => {
      const native = Capacitor.isNativePlatform()
      const platform = Capacitor.getPlatform()

      console.log("[v0] FCMNativeInitializer - Platform check:", {
        isNative: native,
        platform: platform,
      })

      setIsNative(native)

      if (native) {
        console.log("[v0] FCMNativeInitializer - Es plataforma nativa, inicializando...")

        // Inicializar listeners
        await fcmNative.initialize()
        console.log("[v0] FCMNativeInitializer - fcmNative.initialize() completado")

        // Verificar si ya tenemos permisos y registrar automáticamente
        try {
          const { PushNotifications } = await import("@capacitor/push-notifications")
          console.log("[v0] FCMNativeInitializer - PushNotifications importado")

          const permStatus = await PushNotifications.checkPermissions()
          console.log("[v0] FCMNativeInitializer - Estado de permisos:", JSON.stringify(permStatus))

          if (permStatus.receive === "granted") {
            console.log("[v0] FCMNativeInitializer - Permisos concedidos, registrando...")
            setIsEnabled(true)
            await PushNotifications.register()
            setStatusMessage("Permisos ya concedidos. Registrando...")
            // Verificar si el token se guardó correctamente después de un breve delay
            setTimeout(async () => {
              try {
                const supabase = createClient()
                const { data: { user } } = await supabase.auth.getUser()
                if (user) {
                  const { data: tokens } = await supabase
                    .from("fcm_tokens")
                    .select("token")
                    .eq("user_id", user.id)
                    .eq("is_active", true)
                    .limit(1)
                  if (tokens && tokens.length > 0) {
                    setIsEnabled(true)
                    setStatusMessage("Notificaciones activas")
                  }
                }
              } catch (e) {
                console.error("Error verificando token:", e)
              }
            }, 2000)
          } else if (permStatus.receive === "prompt" || permStatus.receive === "prompt-with-rationale") {
            // But usually better to let user click. However, if headless, we might want to trigger it if appropriate
            // For now, in headless mode, we won't force-prompt to avoid annoyance unless explicitly asked.
            // But user said "it doesn't ask". So maybe we SHOULD prompt once.

            // Let's try to request it automatically if in headless mode to ensure they get the popup
            if (mode === "headless") {
              console.log("[v0] FCMNativeInitializer - Solicitando permisos FCM automáticamente en modo headless...")
              const result = await PushNotifications.requestPermissions()
              if (result.receive === "granted") {
                await PushNotifications.register()
              }
            }
          }
        } catch (e) {
          console.error("Error checking permissions:", e)
        }
      }
    }

    checkPlatform()
  }, [mode])

  // Escuchar cambios de auth para re-registrar el token cuando el usuario hace login
  useEffect(() => {
    if (!isNative) return

    const supabase = createClient()

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, session) => {
      if ((event === "SIGNED_IN" || event === "INITIAL_SESSION") && session?.user) {
        console.log("[v0] FCMNativeInitializer - Usuario logueado en nativo, intentando registrar token FCM...")

        // Intentar guardar cualquier token pendiente primero
        await fcmNative.retrySaveToken()

        // Si ya tenemos permisos, forzar el registro de nuevo para asegurar que se guarde con el usuario actual
        try {
          const { PushNotifications } = await import("@capacitor/push-notifications")
          const permStatus = await PushNotifications.checkPermissions()
          if (permStatus.receive === "granted") {
            await PushNotifications.register()
          }
        } catch (e) {
          console.error("Error re-registering on auth change:", e)
        }
      }
    })

    return () => {
      subscription.unsubscribe()
    }
  }, [isNative])

  const handleEnableNotifications = async () => {
    console.log("[v0] FCMNativeInitializer - handleEnableNotifications llamado")
    setIsLoading(true)
    setStatusMessage("Solicitando permisos...")

    try {
      console.log("[v0] FCMNativeInitializer - Llamando a fcmNative.initialize()...")
      await fcmNative.initialize()
      console.log("[v0] FCMNativeInitializer - initialize completado")

      console.log("[v0] FCMNativeInitializer - Llamando a fcmNative.requestPermission()...")
      const granted = await fcmNative.requestPermission()
      console.log("[v0] FCMNativeInitializer - requestPermission resultado:", granted)

      setIsEnabled(granted)

      if (granted) {
        setStatusMessage("¡Notificaciones activadas correctamente!")
        console.log("[v0] Notificaciones push nativas habilitadas")
        // Verificar si el token se guardó correctamente después de un breve delay
        setTimeout(async () => {
          try {
            const supabase = createClient()
            const { data: { user } } = await supabase.auth.getUser()
            if (user) {
              const { data: tokens } = await supabase
                .from("fcm_tokens")
                .select("token")
                .eq("user_id", user.id)
                .eq("is_active", true)
                .limit(1)
              if (tokens && tokens.length > 0) {
                setIsEnabled(true)
                setStatusMessage("Dispositivo registrado correctamente")
              } else {
                setStatusMessage("Esperando registro del token...")
              }
            }
          } catch (e) {
            console.error("Error verificando token:", e)
          }
        }, 2000)
      } else {
        setStatusMessage("Permisos denegados. Ve a ajustes para activarlos.")
        console.log("[v0] FCMNativeInitializer - Permisos denegados por el usuario")
      }
    } catch (error) {
      console.error("[v0] FCMNativeInitializer - Error al habilitar notificaciones:", error)
      setStatusMessage("Error al activar. Inténtalo de nuevo.")
    } finally {
      setIsLoading(false)
    }
  }

  console.log("[v0] FCMNativeInitializer - Render con estado:", {
    isNative,
    mode,
    isEnabled,
    isLoading,
  })

  if (!isNative) {
    console.log("[v0] FCMNativeInitializer - No es nativo, retornando null")
    return null
  }

  if (mode === "headless") {
    console.log("[v0] FCMNativeInitializer - Modo headless, retornando null")
    return null
  }

  console.log("[v0] FCMNativeInitializer - Renderizando UI completa")

  return (
    <Card className="mb-6 border-blue-100 shadow-sm">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-lg">
          <Bell className="h-5 w-5 text-blue-600" />
          Notificaciones Push
        </CardTitle>
        <CardDescription>Estado: {isEnabled ? "Activo" : "Inactivo"}</CardDescription>
      </CardHeader>
      <CardContent>
        {isEnabled ? (
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2 p-3 bg-green-50 text-green-700 rounded-lg border border-green-100">
              <CheckCircle2 className="h-5 w-5 flex-shrink-0" />
              <span className="text-sm font-medium">Dispositivo registrado correctamente</span>
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Recibirás notificaciones cuando los empleados fichen, incluso con la app cerrada.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-start gap-2 p-3 bg-amber-50 text-amber-800 rounded-lg border border-amber-100">
              <AlertCircle className="h-5 w-5 flex-shrink-0 mt-0.5" />
              <p className="text-sm">
                Es necesario activar las notificaciones para recibir alertas de fichajes en este dispositivo.
              </p>
            </div>

            <Button
              onClick={handleEnableNotifications}
              disabled={isLoading}
              className="w-full bg-blue-600 hover:bg-blue-700"
            >
              {isLoading ? (
                "Activando..."
              ) : (
                <>
                  <Bell className="mr-2 h-4 w-4" />
                  Activar Notificaciones Ahora
                </>
              )}
            </Button>
            {statusMessage && (
              <p className="text-xs text-center text-muted-foreground animate-pulse">{statusMessage}</p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
