"use client"

import { useEffect, useState } from "react"
import { createClient } from "@/lib/supabase/client"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { useRouter } from "next/navigation"

export default function QuienSoyPage() {
  const router = useRouter()
  const [userData, setUserData] = useState<any>(null)
  const [tokens, setTokens] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    loadUserData()
  }, [])

  async function loadUserData() {
    try {
      const supabase = createClient()

      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser()

      if (userError) {
        throw userError
      }

      if (user) {
        const { data: profile, error: profileError } = await supabase
          .from("profiles")
          .select("*")
          .eq("id", user.id)
          .single()

        if (profileError) {
          throw profileError
        }

        const { data: userTokens, error: tokensError } = await supabase
          .from("fcm_tokens")
          .select("*")
          .eq("user_id", user.id)
          .eq("is_active", true)

        if (tokensError) {
          console.error("Error obteniendo tokens:", tokensError)
        }

        setUserData({ ...user, ...profile })
        setTokens(userTokens || [])
      }
    } catch (err: any) {
      console.error("Error cargando datos:", err)
      setError(err.message || "Error desconocido")
    } finally {
      setLoading(false)
    }
  }

  if (loading) {
    return (
      <div className="container mx-auto p-6">
        <Card>
          <CardContent className="p-6">
            <div className="flex items-center gap-2">
              <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" />
              <span>Cargando datos de usuario...</span>
            </div>
          </CardContent>
        </Card>
      </div>
    )
  }

  if (error) {
    return (
      <div className="container mx-auto p-6">
        <Card>
          <CardContent className="p-6">
            <div className="space-y-4">
              <p className="text-red-600">Error: {error}</p>
              <Button onClick={loadUserData}>Reintentar</Button>
            </div>
          </CardContent>
        </Card>
      </div>
    )
  }

  if (!userData) {
    return (
      <div className="container mx-auto p-6">
        <Card>
          <CardContent className="p-6">
            <div className="space-y-4">
              <p>No has iniciado sesión</p>
              <Button onClick={() => router.push("/login")}>Ir al Login</Button>
            </div>
          </CardContent>
        </Card>
      </div>
    )
  }

  const shouldReceiveNotifications = userData.role === "admin" && tokens.length > 0

  return (
    <div className="container mx-auto p-6 space-y-6">
      <h1 className="text-3xl font-bold">¿Quién Soy?</h1>

      <Card>
        <CardHeader>
          <CardTitle>Información de Usuario</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <p className="text-sm text-muted-foreground">Nombre Completo</p>
              <p className="text-2xl font-bold">{userData.full_name}</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Email</p>
              <p className="text-lg">{userData.email}</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Rol</p>
              <Badge variant={userData.role === "admin" ? "default" : "secondary"} className="text-lg">
                {userData.role === "admin" ? "ADMINISTRADOR" : "EMPLEADO"}
              </Badge>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">ID de Usuario</p>
              <p className="text-xs font-mono">{userData.id}</p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Estado de Notificaciones</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">Tokens FCM Registrados:</span>
              <Badge variant={tokens.length > 0 ? "default" : "destructive"}>{tokens.length}</Badge>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">¿Debería recibir notificaciones de fichajes?</span>
              <Badge variant={shouldReceiveNotifications ? "default" : "secondary"}>
                {shouldReceiveNotifications ? "SÍ" : "NO"}
              </Badge>
            </div>
          </div>

          {userData.role === "employee" && (
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
              <p className="text-sm text-blue-900">
                <strong>Empleados NO reciben notificaciones de fichajes.</strong> Solo los administradores reciben
                alertas cuando un empleado ficha entrada o salida.
              </p>
            </div>
          )}

          {userData.role === "admin" && tokens.length === 0 && (
            <div className="bg-orange-50 border border-orange-200 rounded-lg p-4">
              <p className="text-sm text-orange-900">
                <strong>No tienes tokens FCM registrados.</strong> Ve a la página /verificar-firebase y haz clic en
                "Registrar Token" para empezar a recibir notificaciones.
              </p>
              <Button onClick={() => router.push("/verificar-firebase")} className="mt-2">
                Ir a Verificar Firebase
              </Button>
            </div>
          )}

          {userData.role === "admin" && tokens.length > 0 && (
            <div className="bg-green-50 border border-green-200 rounded-lg p-4">
              <p className="text-sm text-green-900">
                <strong>¡Todo configurado correctamente!</strong> Recibirás notificaciones cuando los empleados de tu
                empresa fichen.
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      {tokens.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Detalles de Tokens</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {tokens.map((token, index) => (
                <div key={token.id} className="border rounded p-3 space-y-1">
                  <div className="flex justify-between items-center">
                    <span className="text-sm font-medium">Token {index + 1}</span>
                    <Badge variant="outline">{token.device_type || "web"}</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground font-mono break-all">{token.token.substring(0, 50)}...</p>
                  <p className="text-xs text-muted-foreground">
                    Registrado: {new Date(token.created_at).toLocaleString("es-ES")}
                  </p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      <div className="flex gap-2">
        <Button onClick={() => router.push("/")}>Volver al Inicio</Button>
        <Button variant="outline" onClick={loadUserData}>
          Recargar Datos
        </Button>
      </div>
    </div>
  )
}
