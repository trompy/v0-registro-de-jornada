"use client"

import { useEffect, useState } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { createBrowserClient } from "@supabase/ssr"
import { requestFCMToken, saveFCMToken } from "@/lib/fcm-utils"
import { toast } from "sonner"
import { Bell, RefreshCw } from "lucide-react"
import { checkFirebaseConfig } from "./actions"

export default function VerificarFirebasePage() {
  const [env, setEnv] = useState({
    apiKey: "",
    projectId: "",
    messagingSenderId: "",
    appId: "",
  })

  const [hasVapidKey, setHasVapidKey] = useState(false)

  const [browserSupport, setBrowserSupport] = useState({
    serviceWorker: false,
    pushManager: false,
    notification: false,
  })

  const [isRegistering, setIsRegistering] = useState(false)
  const [tokenCount, setTokenCount] = useState<number | null>(null)

  useEffect(() => {
    // Verificar variables de entorno usando Server Action
    const loadConfig = async () => {
      const config = await checkFirebaseConfig()

      setEnv({
        apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || "",
        projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "",
        messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || "",
        appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || "",
      })

      setHasVapidKey(config.hasVapidKey)

      console.log("[v0] Firebase Environment Variables:", config)
    }

    loadConfig()

    // Verificar soporte del navegador
    setBrowserSupport({
      serviceWorker: "serviceWorker" in navigator,
      pushManager: "PushManager" in window,
      notification: "Notification" in window,
    })

    checkTokenCount()
  }, [])

  const checkTokenCount = async () => {
    try {
      const supabase = createBrowserClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      )

      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) return

      const { count } = await supabase
        .from("fcm_tokens")
        .select("*", { count: "exact", head: true })
        .eq("user_id", user.id)
        .eq("is_active", true)

      setTokenCount(count || 0)
    } catch (error) {
      console.error("[v0] Error checking token count:", error)
    }
  }

  const handleRegisterToken = async () => {
    setIsRegistering(true)
    try {
      console.log("[v0] Starting token registration...")

      const supabase = createBrowserClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      )

      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) {
        toast.error("No hay sesión de usuario")
        return
      }

      const { data: profile } = await supabase.from("profiles").select("company_id").eq("id", user.id).single()

      if (!profile) {
        toast.error("No se encontró el perfil del usuario")
        return
      }

      console.log("[v0] Requesting FCM token...")
      const token = await requestFCMToken()

      if (!token) {
        if (Notification.permission === "denied") {
          toast.error("Permisos de notificaciones denegados", {
            description: "Debes permitir las notificaciones en la configuración del navegador.",
          })
        } else {
          toast.error("No se pudo obtener el token FCM")
        }
        return
      }

      console.log("[v0] Saving token to database...")
      const saved = await saveFCMToken(user.id, profile.company_id, token)

      if (saved) {
        toast.success("Token registrado correctamente!")
        await checkTokenCount()
      } else {
        toast.error("Error al guardar el token en la base de datos")
      }
    } catch (error) {
      console.error("[v0] Error registering token:", error)
      toast.error("Error al registrar el token")
    } finally {
      setIsRegistering(false)
    }
  }

  const isConfigured = env.apiKey && env.projectId && env.messagingSenderId && env.appId

  return (
    <div className="container mx-auto py-8 px-4">
      <h1 className="text-3xl font-bold mb-6">Verificación de Firebase</h1>

      <div className="grid gap-6 md:grid-cols-2">
        {/* Variables de Entorno */}
        <Card>
          <CardHeader>
            <CardTitle>Variables de Entorno</CardTitle>
            <CardDescription>Estado de las variables de Firebase</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm">API Key:</span>
              {env.apiKey ? (
                <Badge variant="default">Configurada ({env.apiKey.substring(0, 10)}...)</Badge>
              ) : (
                <Badge variant="destructive">Falta</Badge>
              )}
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm">Project ID:</span>
              {env.projectId ? (
                <Badge variant="default">Configurada ({env.projectId})</Badge>
              ) : (
                <Badge variant="destructive">Falta</Badge>
              )}
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm">Messaging Sender ID:</span>
              {env.messagingSenderId ? (
                <Badge variant="default">Configurada</Badge>
              ) : (
                <Badge variant="destructive">Falta</Badge>
              )}
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm">App ID:</span>
              {env.appId ? <Badge variant="default">Configurada</Badge> : <Badge variant="destructive">Falta</Badge>}
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm">VAPID Key:</span>
              {hasVapidKey ? <Badge variant="default">Configurada</Badge> : <Badge variant="destructive">Falta</Badge>}
            </div>
          </CardContent>
        </Card>

        {/* Soporte del Navegador */}
        <Card>
          <CardHeader>
            <CardTitle>Soporte del Navegador</CardTitle>
            <CardDescription>Capacidades para notificaciones push</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm">Service Worker:</span>
              {browserSupport.serviceWorker ? (
                <Badge variant="default">Soportado</Badge>
              ) : (
                <Badge variant="destructive">No soportado</Badge>
              )}
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm">Push Manager:</span>
              {browserSupport.pushManager ? (
                <Badge variant="default">Soportado</Badge>
              ) : (
                <Badge variant="destructive">No soportado</Badge>
              )}
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm">Notification API:</span>
              {browserSupport.notification ? (
                <Badge variant="default">Soportado</Badge>
              ) : (
                <Badge variant="destructive">No soportado</Badge>
              )}
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm">Permisos de Notificaciones:</span>
              {typeof window !== "undefined" && "Notification" in window ? (
                <Badge
                  variant={
                    Notification.permission === "granted"
                      ? "default"
                      : Notification.permission === "denied"
                        ? "destructive"
                        : "secondary"
                  }
                >
                  {Notification.permission === "granted"
                    ? "Concedidos"
                    : Notification.permission === "denied"
                      ? "Denegados"
                      : "No solicitados"}
                </Badge>
              ) : (
                <Badge variant="secondary">N/A</Badge>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {isConfigured && browserSupport.serviceWorker && (
        <Card className="mt-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Bell className="h-5 w-5" />
              Registro de Token FCM
            </CardTitle>
            <CardDescription>Para recibir notificaciones, debes registrar tu dispositivo</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium">Tokens registrados:</p>
                <p className="text-sm text-muted-foreground">
                  {tokenCount === null
                    ? "Verificando..."
                    : tokenCount === 0
                      ? "Ningún token registrado"
                      : `${tokenCount} token(s) activo(s)`}
                </p>
              </div>
              <Button onClick={handleRegisterToken} disabled={isRegistering} size="lg">
                {isRegistering ? (
                  <>
                    <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
                    Registrando...
                  </>
                ) : tokenCount === 0 ? (
                  <>
                    <Bell className="h-4 w-4 mr-2" />
                    Registrar Token
                  </>
                ) : (
                  <>
                    <RefreshCw className="h-4 w-4 mr-2" />
                    Actualizar Token
                  </>
                )}
              </Button>
            </div>
            {tokenCount === 0 && (
              <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
                <p className="text-sm text-amber-900 font-medium">⚠️ Sin token registrado</p>
                <p className="text-sm text-amber-800 mt-1">
                  No recibirás notificaciones hasta que registres tu dispositivo. Haz clic en el botón "Registrar Token"
                  arriba.
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Diagnóstico General</CardTitle>
        </CardHeader>
        <CardContent>
          {isConfigured && browserSupport.serviceWorker && browserSupport.notification ? (
            <div className="text-green-600">
              <p className="font-semibold">✓ Firebase está correctamente configurado</p>
              <p className="text-sm mt-2">
                Todas las variables de entorno están presentes y el navegador soporta notificaciones push.
              </p>
              {typeof window !== "undefined" && "Notification" in window && Notification.permission === "denied" && (
                <p className="text-orange-600 mt-3 text-sm">
                  ⚠️ Sin embargo, los permisos de notificaciones están denegados. Necesitas permitir las notificaciones
                  en la configuración del navegador.
                </p>
              )}
            </div>
          ) : (
            <div className="text-red-600">
              <p className="font-semibold">✗ Hay problemas con la configuración</p>
              <ul className="text-sm mt-2 space-y-1">
                {!isConfigured && <li>• Faltan variables de entorno de Firebase</li>}
                {!browserSupport.serviceWorker && <li>• El navegador no soporta Service Workers</li>}
                {!browserSupport.notification && <li>• El navegador no soporta la API de Notificaciones</li>}
              </ul>
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>¿Qué hacer ahora?</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          {!isConfigured && (
            <div>
              <p className="font-semibold">Configurar variables de entorno:</p>
              <ol className="list-decimal list-inside space-y-1 mt-2">
                <li>Ve al panel de Vercel → Tu proyecto → Settings → Environment Variables</li>
                <li>Verifica que todas las variables NEXT_PUBLIC_FIREBASE_* estén configuradas</li>
                <li>Redesplegar la aplicación para cargar las nuevas variables</li>
              </ol>
            </div>
          )}
          {typeof window !== "undefined" && "Notification" in window && Notification.permission === "denied" && (
            <div>
              <p className="font-semibold">Habilitar permisos de notificaciones:</p>
              <ol className="list-decimal list-inside space-y-1 mt-2">
                <li>Haz clic en el icono del candado en la barra de direcciones</li>
                <li>Busca "Notificaciones" y cámbialo a "Permitir"</li>
                <li>Recarga la página</li>
              </ol>
            </div>
          )}
          {isConfigured && browserSupport.serviceWorker && (
            <div>
              <p className="font-semibold text-green-600">Todo está correcto en el navegador web</p>
              <p className="mt-2">
                Para recibir notificaciones en Android, necesitas instalar la APK actualizada en tu dispositivo móvil.
              </p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
