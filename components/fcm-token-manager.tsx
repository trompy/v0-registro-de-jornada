"use client"

import { useEffect, useState } from "react"
import { createBrowserClient } from "@supabase/ssr"
import { Capacitor } from "@capacitor/core"
import { initializeFCM, requestFCMToken, saveFCMToken, onForegroundMessage, isFCMAvailable } from "@/lib/fcm-utils"
import { fcmNative } from "@/lib/fcm-native"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Bell, BellOff } from "lucide-react"
import { toast } from "sonner"

export function FCMTokenManager() {
  const [isEnabled, setIsEnabled] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [fcmAvailable, setFcmAvailable] = useState(false)

  useEffect(() => {
    const init = async () => {
      const isNative = Capacitor.isNativePlatform()
      
      if (isNative) {
        // En Android, verificar permisos de Capacitor
        try {
          const { PushNotifications } = await import("@capacitor/push-notifications")
          const permStatus = await PushNotifications.checkPermissions()
          setFcmAvailable(true) // En Android siempre está disponible si Capacitor está configurado
          setIsEnabled(permStatus.receive === "granted")
          
          // Inicializar el servicio nativo
          await fcmNative.initialize()
          
          // Configurar listener para notificaciones recibidas
          fcmNative.onNotificationReceived((notification) => {
            toast(notification.title || "Nueva notificación", {
              description: notification.body || "",
              duration: 5000,
            })
          })
        } catch (error) {
          console.error("[v0] FCM: Error inicializando nativo:", error)
          setFcmAvailable(false)
        }
      } else {
        // En web, usar Firebase Web Push
        setFcmAvailable(isFCMAvailable())

        // Verificar si ya hay permiso de notificaciones
        if ("Notification" in window) {
          setIsEnabled(Notification.permission === "granted")
        }

        // Inicializar FCM y configurar listener
        await initializeFCM()

        // Configurar listener para mensajes en primer plano
        const unsubscribe = await onForegroundMessage((payload) => {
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
      }
    }

    init()
  }, [])

  const handleEnableNotifications = async () => {
    setIsLoading(true)
    try {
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

      // Verificar si estamos en Android/Capacitor
      const isNative = Capacitor.isNativePlatform()
      
      if (isNative) {
        // En Android, usar Capacitor Push Notifications
        console.log("[v0] FCM: Inicializando notificaciones nativas...")
        
        // Inicializar el servicio nativo
        await fcmNative.initialize()
        
        // Solicitar permisos y registrar
        const granted = await fcmNative.requestPermission()
        
        if (!granted) {
          toast.error("Permisos de notificaciones denegados")
          return
        }
        
        // El token se guardará automáticamente en el listener de registro
        // Esperar un momento para que se registre
        await new Promise(resolve => setTimeout(resolve, 2000))
        
        setIsEnabled(true)
        toast.success("Notificaciones push activadas correctamente")
      } else {
        // En web, usar Firebase Web Push
        // Solicitar token FCM
        const token = await requestFCMToken()
        if (!token) {
          toast.error("No se pudo obtener el token de notificaciones")
          return
        }

        // Guardar token en base de datos
        const saved = await saveFCMToken(user.id, profile.company_id, token)
        if (!saved) {
          toast.error("Error al guardar el token de notificaciones")
          return
        }

        setIsEnabled(true)
        toast.success("Notificaciones push activadas correctamente")
      }
    } catch (error) {
      console.error("[v0] FCM: Error al activar notificaciones:", error)
      toast.error("Error al activar notificaciones push: " + (error as Error).message)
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
            <h3 className="font-semibold">Notificaciones Push</h3>
            <p className="text-sm text-muted-foreground">
              {isEnabled
                ? "Recibirás notificaciones incluso con la app cerrada"
                : "Activa para recibir notificaciones en tiempo real"}
            </p>
          </div>
        </div>
        {!isEnabled && (
          <Button onClick={handleEnableNotifications} disabled={isLoading}>
            {isLoading ? "Activando..." : "Activar"}
          </Button>
        )}
      </div>
    </Card>
  )
}
