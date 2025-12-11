"use client"

import { useEffect, useState } from "react"
import { Capacitor } from "@capacitor/core"
import { fcmNative } from "@/lib/fcm-native"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Bell, CheckCircle2, AlertCircle } from 'lucide-react'
import { createBrowserClient } from "@supabase/ssr"

export function FCMNativeInitializer() {
  const [isNative, setIsNative] = useState(false)
  const [isEnabled, setIsEnabled] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [statusMessage, setStatusMessage] = useState("")

  useEffect(() => {
    const checkPlatform = async () => {
      const native = Capacitor.isNativePlatform()
      setIsNative(native)
      
      if (native) {
        // Inicializar listeners
        await fcmNative.initialize()
        
        // Verificar si ya tenemos permisos y registrar automáticamente
        // Esto es clave para que funcione sin intervención del usuario si ya aceptó antes
        try {
           // @ts-ignore - Capacitor types might be missing checkPermissions
           const { PushNotifications } = await import("@capacitor/push-notifications")
           const permStatus = await PushNotifications.checkPermissions()
           
          if (permStatus.receive === 'granted') {
            await PushNotifications.register()
            setStatusMessage("Permisos ya concedidos. Registrando...")
            // Verificar si el token se guardó correctamente después de un breve delay
            setTimeout(async () => {
              try {
                const supabase = createBrowserClient(
                  process.env.NEXT_PUBLIC_SUPABASE_URL!,
                  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
                )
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
          }
        } catch (e) {
          console.error("Error checking permissions:", e)
        }
      }
    }

    checkPlatform()
  }, [])

  // Escuchar cambios de auth para re-registrar el token cuando el usuario hace login
  useEffect(() => {
    if (!isNative) return

    const supabase = createBrowserClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    )

    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (event === 'SIGNED_IN' && session?.user) {
        console.log("[v0] Usuario logueado en nativo, intentando registrar token FCM...")
        // Intentar guardar token pendiente si existe
        await fcmNative.retryPendingToken()
        
        // Si ya tenemos permisos, forzar el registro de nuevo para asegurar que se guarde con el usuario actual
        try {
           const { PushNotifications } = await import("@capacitor/push-notifications")
           const permStatus = await PushNotifications.checkPermissions()
           if (permStatus.receive === 'granted') {
             await PushNotifications.register()
           }
        } catch (e) {
          console.error("Error re-registering on auth change:", e)
        }
      }
    })

    // Escuchar evento cuando el token se guarda exitosamente
    const handleTokenSaved = () => {
      console.log("[v0] Token FCM guardado, actualizando estado...")
      setIsEnabled(true)
      setStatusMessage("Dispositivo registrado correctamente")
    }

    window.addEventListener('fcm-token-saved', handleTokenSaved)

    return () => {
      subscription.unsubscribe()
      window.removeEventListener('fcm-token-saved', handleTokenSaved)
    }
  }, [isNative])

  const handleEnableNotifications = async () => {
    setIsLoading(true)
    setStatusMessage("Solicitando permisos...")
    try {
      await fcmNative.initialize()

      const granted = await fcmNative.requestPermission()
      setIsEnabled(granted)

      if (granted) {
        setStatusMessage("¡Notificaciones activadas correctamente!")
        console.log("[v0] Notificaciones push nativas habilitadas")
        // Verificar si el token se guardó correctamente después de un breve delay
        setTimeout(async () => {
          try {
            const supabase = createBrowserClient(
              process.env.NEXT_PUBLIC_SUPABASE_URL!,
              process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
            )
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
      }
    } catch (error) {
      console.error("[v0] Error al habilitar notificaciones:", error)
      setStatusMessage("Error al activar. Inténtalo de nuevo.")
    } finally {
      setIsLoading(false)
    }
  }

  if (!isNative) {
    return null
  }

  return (
    <Card className="mb-6 border-blue-100 shadow-sm">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-lg">
          <Bell className="h-5 w-5 text-blue-600" />
          Notificaciones Push
        </CardTitle>
        <CardDescription>
          Estado: {isEnabled ? "Activo" : "Inactivo"}
        </CardDescription>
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
              <p className="text-xs text-center text-muted-foreground animate-pulse">
                {statusMessage}
              </p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
