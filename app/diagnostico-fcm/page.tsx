"use client"

import { useEffect, useState } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { CheckCircle2, XCircle, AlertTriangle, RefreshCw } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { Capacitor } from "@capacitor/core"

export default function DiagnosticoFCM() {
  const [diagnostico, setDiagnostico] = useState<any>(null)
  const [loading, setLoading] = useState(false)

  const ejecutarDiagnostico = async () => {
    setLoading(true)
    const supabase = createClient()
    const resultado: any = {}

    // 1. Verificar plataforma
    resultado.plataforma = {
      esNativo: Capacitor.isNativePlatform(),
      plataforma: Capacitor.getPlatform(),
    }

    // 2. Verificar sesión
    const {
      data: { user },
    } = await supabase.auth.getUser()
    resultado.sesion = {
      conectado: !!user,
      userId: user?.id,
      email: user?.email,
    }

    if (user) {
      // 3. Verificar perfil
      const { data: profile } = await supabase.from("profiles").select("*").eq("id", user.id).single()
      resultado.perfil = {
        existe: !!profile,
        rol: profile?.role,
        companyId: profile?.company_id,
      }

      // 4. Verificar tokens FCM
      const { data: tokens, count } = await supabase
        .from("fcm_tokens")
        .select("*", { count: "exact" })
        .eq("user_id", user.id)

      resultado.tokens = {
        cantidad: count || 0,
        tokens: tokens?.map((t) => ({
          id: t.id,
          device_type: t.device_type,
          is_active: t.is_active,
          created_at: t.created_at,
          token_preview: t.token.substring(0, 30) + "...",
        })),
      }

      // 5. Verificar si hay administradores con tokens en la empresa
      if (profile?.company_id) {
        const { data: adminTokens, count: adminCount } = await supabase
          .from("fcm_tokens")
          .select("*, profiles!inner(role)", { count: "exact" })
          .eq("profiles.company_id", profile.company_id)
          .eq("profiles.role", "admin")
          .eq("is_active", true)

        resultado.adminTokens = {
          cantidad: adminCount || 0,
          hayAdmins: (adminCount || 0) > 0,
        }
      }
    }

    // 6. Verificar Edge Function
    try {
      const response = await fetch("https://hvprrajzvzsgmrfitmbb.supabase.co/functions/v1/send-fcm-notification", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ test: true }),
      })
      resultado.edgeFunction = {
        accesible: response.ok || response.status === 401, // 401 es normal sin auth
        status: response.status,
      }
    } catch (e) {
      resultado.edgeFunction = {
        accesible: false,
        error: String(e),
      }
    }

    setDiagnostico(resultado)
    setLoading(false)
  }

  useEffect(() => {
    ejecutarDiagnostico()
  }, [])

  const StatusIcon = ({ ok }: { ok: boolean }) =>
    ok ? <CheckCircle2 className="h-5 w-5 text-green-600" /> : <XCircle className="h-5 w-5 text-red-600" />

  return (
    <div className="container max-w-4xl py-8">
      <div className="mb-6">
        <h1 className="text-3xl font-bold mb-2">Diagnóstico de Notificaciones FCM</h1>
        <p className="text-muted-foreground">Verifica el estado del sistema de notificaciones push</p>
      </div>

      <Button onClick={ejecutarDiagnostico} disabled={loading} className="mb-6">
        <RefreshCw className={`mr-2 h-4 w-4 ${loading ? "animate-spin" : ""}`} />
        {loading ? "Ejecutando..." : "Actualizar Diagnóstico"}
      </Button>

      {diagnostico && (
        <div className="space-y-4">
          {/* Plataforma */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <StatusIcon ok={diagnostico.plataforma.esNativo} />
                Plataforma
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <div className="grid grid-cols-2 gap-2 text-sm">
                <span className="font-medium">Es nativo:</span>
                <span>{diagnostico.plataforma.esNativo ? "Sí (Android/iOS)" : "No (Navegador web)"}</span>
                <span className="font-medium">Plataforma:</span>
                <span>{diagnostico.plataforma.plataforma}</span>
              </div>
              {!diagnostico.plataforma.esNativo && (
                <Alert>
                  <AlertTriangle className="h-4 w-4" />
                  <AlertDescription>
                    Estás usando la versión web. Para recibir notificaciones en Android, debes instalar la APK y
                    sincronizar con: <code className="bg-muted px-1">npx cap sync android</code>
                  </AlertDescription>
                </Alert>
              )}
            </CardContent>
          </Card>

          {/* Sesión */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <StatusIcon ok={diagnostico.sesion.conectado} />
                Sesión de Usuario
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <div className="grid grid-cols-2 gap-2 text-sm">
                <span className="font-medium">Conectado:</span>
                <span>{diagnostico.sesion.conectado ? "Sí" : "No"}</span>
                {diagnostico.sesion.email && (
                  <>
                    <span className="font-medium">Email:</span>
                    <span>{diagnostico.sesion.email}</span>
                  </>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Tokens FCM */}
          {diagnostico.sesion.conectado && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <StatusIcon ok={diagnostico.tokens.cantidad > 0} />
                  Tokens FCM Registrados
                </CardTitle>
                <CardDescription>Dispositivos registrados para recibir notificaciones</CardDescription>
              </CardHeader>
              <CardContent>
                {diagnostico.tokens.cantidad === 0 ? (
                  <Alert>
                    <AlertTriangle className="h-4 w-4" />
                    <AlertDescription>
                      No hay tokens registrados. Este dispositivo NO recibirá notificaciones. Para solucionarlo:
                      <ol className="list-decimal ml-4 mt-2 space-y-1">
                        <li>Instala la APK en tu móvil</li>
                        <li>Abre la app y permite las notificaciones cuando te lo pida</li>
                        <li>Vuelve a abrir este diagnóstico para verificar</li>
                      </ol>
                    </AlertDescription>
                  </Alert>
                ) : (
                  <div className="space-y-2">
                    <p className="text-sm text-green-600 font-medium">
                      ✓ {diagnostico.tokens.cantidad} dispositivo(s) registrado(s)
                    </p>
                    {diagnostico.tokens.tokens?.map((token: any, i: number) => (
                      <div key={i} className="text-xs bg-muted p-2 rounded">
                        <div>Tipo: {token.device_type}</div>
                        <div>Activo: {token.is_active ? "Sí" : "No"}</div>
                        <div>Token: {token.token_preview}</div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Tokens de Administradores */}
          {diagnostico.adminTokens && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <StatusIcon ok={diagnostico.adminTokens.hayAdmins} />
                  Administradores con Notificaciones
                </CardTitle>
                <CardDescription>Administradores que pueden recibir alertas de fichajes</CardDescription>
              </CardHeader>
              <CardContent>
                {diagnostico.adminTokens.hayAdmins ? (
                  <p className="text-sm text-green-600">
                    ✓ Hay {diagnostico.adminTokens.cantidad} administrador(es) con notificaciones activas
                  </p>
                ) : (
                  <Alert>
                    <AlertTriangle className="h-4 w-4" />
                    <AlertDescription>
                      Ningún administrador tiene notificaciones activas. Los fichajes NO enviarán alertas.
                    </AlertDescription>
                  </Alert>
                )}
              </CardContent>
            </Card>
          )}

          {/* Edge Function */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <StatusIcon ok={diagnostico.edgeFunction.accesible} />
                Edge Function (Servidor)
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-sm">
                <span className="font-medium">Estado:</span>{" "}
                {diagnostico.edgeFunction.accesible ? `Activa (${diagnostico.edgeFunction.status})` : "No accesible"}
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  )
}
