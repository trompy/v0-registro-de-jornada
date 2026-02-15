"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Shield, Download, Eye, AlertCircle, Calendar, MapPin, Clock } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { toast } from "sonner"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { ScrollArea } from "@/components/ui/scroll-area"
import { GeolocationConsentModal } from "@/components/geolocation-consent-modal"
import { handleDownloadMyData } from "@/lib/data/download"

interface PrivacySectionProps {
  userId: string
  companyId: string
  onConsentChange?: () => void // Callback para notificar cambios
}

export function PrivacySection({ userId, companyId, onConsentChange }: PrivacySectionProps) {
  const [consentInfo, setConsentInfo] = useState<any>(null)
  const [consentLoading, setConsentLoading] = useState(true)
  const [auditLogs, setAuditLogs] = useState<any[]>([])
  const [loading, setLoading] = useState(false)
  const [showConsentModal, setShowConsentModal] = useState(false)

  useEffect(() => {
    fetchConsentInfo()
    fetchAuditLogs()
  }, [userId, companyId])

  const fetchConsentInfo = async () => {
    console.log("[v0] Fetching consent info for user:", userId, "company:", companyId)
    setConsentLoading(true)
    const supabase = createClient()
    const { data, error } = await supabase
      .from("geolocation_consents")
      .select("*")
      .eq("user_id", userId)
      .eq("company_id", companyId)
      .eq("valid", true)
      .single()

    console.log("[v0] Consent info result:", { data, error })
    setConsentInfo(data)
    setConsentLoading(false)
  }

  const fetchAuditLogs = async () => {
    const supabase = createClient()
    const { data } = await supabase
      .from("geolocation_consent_audit")
      .select("*")
      .eq("user_id", userId)
      .order("action_date", { ascending: false })
      .limit(10)

    setAuditLogs(data || [])
  }

  const handleRevokeConsent = async () => {
    if (!consentInfo?.consent_given) {
      toast.error("No hay consentimiento activo para revocar")
      return
    }

    if (!confirm("¿Estás seguro de revocar el consentimiento? Podrás fichar pero sin verificación de ubicación.")) {
      return
    }

    setLoading(true)
    try {
      console.log("[v0] Revocando consentimiento para user:", userId, "company:", companyId)
      const supabase = createClient()

      const { error: updateError } = await supabase
        .from("geolocation_consents")
        .update({
          valid: false,
          consent_revoked_date: new Date().toISOString(),
        })
        .eq("user_id", userId)
        .eq("company_id", companyId)
        .eq("valid", true)

      if (updateError) {
        console.error("[v0] Error al invalidar consentimiento anterior:", updateError)
        throw updateError
      }

      const { error: insertError } = await supabase.from("geolocation_consents").insert({
        user_id: userId,
        company_id: companyId,
        consent_given: false,
        consent_date: new Date().toISOString(),
        consent_method: "app_interface",
        valid: true,
        consent_text: "Usuario revocó el consentimiento de geolocalización",
      })

      if (insertError) {
        console.error("[v0] Error al crear registro de revocación:", insertError)
        throw insertError
      }

      console.log("[v0] Consentimiento revocado exitosamente")

      toast.success("Consentimiento revocado correctamente", {
        description: "Podrás fichar pero sin verificación de ubicación",
      })

      await fetchConsentInfo()
      await fetchAuditLogs()

      if (onConsentChange) {
        onConsentChange()
      }

      console.log("[v0] Datos refrescados después de revocación")
    } catch (error) {
      console.error("[v0] Error revocando consentimiento:", error)
      toast.error("Error al revocar el consentimiento")
    } finally {
      setLoading(false)
    }
  }

  const handleGrantConsent = () => {
    console.log("[v0] Mostrando modal para otorgar consentimiento")
    setShowConsentModal(true)
  }

  const handleConsentModalClose = async (granted: boolean) => {
    console.log("[v0] Cerrando modal, consentimiento otorgado:", granted)
    setShowConsentModal(false)

    await fetchConsentInfo()
    await fetchAuditLogs()

    if (granted && onConsentChange) {
      onConsentChange()
    }
  }

  const handleDownload = async () => {
    setLoading(true)
    await handleDownloadMyData(userId)
    setLoading(false)
  }

  return (
    <div className="space-y-6">
      {showConsentModal && (
        <GeolocationConsentModal
          userId={userId}
          companyId={companyId}
          onConsentGranted={() => handleConsentModalClose(true)}
          onConsentDenied={() => handleConsentModalClose(false)}
        />
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Shield className="h-5 w-5" />
            Mi Privacidad y Consentimientos
          </CardTitle>
          <CardDescription>Gestiona tus datos personales y consentimientos según RGPD</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {consentLoading ? (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
              <div className="flex items-start gap-3">
                <Shield className="h-5 w-5 text-slate-500 flex-shrink-0 mt-0.5" />
                <div className="flex-1">
                  <div className="font-semibold text-sm text-slate-900">Cargando consentimiento...</div>
                  <div className="mt-1 text-sm text-slate-700">Actualizando estado desde el servidor.</div>
                </div>
              </div>
            </div>
          ) : consentInfo && consentInfo.consent_given === true ? (
            <div className="rounded-lg border border-green-200 bg-green-50 p-4">
              <div className="flex items-start gap-3">
                <Shield className="h-5 w-5 text-green-600 flex-shrink-0 mt-0.5" />
                <div className="flex-1">
                  <div className="font-semibold text-sm text-green-900">Consentimiento Activo</div>
                  <div className="mt-2 space-y-1 text-sm text-green-700">
                    <div className="flex items-center gap-2">
                      <Calendar className="h-4 w-4" />
                      <span>Otorgado el: {new Date(consentInfo.consent_date).toLocaleDateString("es-ES")}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <MapPin className="h-4 w-4" />
                      <span>Tipo: Geolocalización GPS</span>
                    </div>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleRevokeConsent}
                    className="mt-3 bg-transparent"
                    disabled={loading}
                  >
                    Revocar Consentimiento
                  </Button>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-lg border border-orange-200 bg-orange-50 p-4">
              <div className="flex items-start gap-3">
                <AlertCircle className="h-5 w-5 text-orange-600 flex-shrink-0 mt-0.5" />
                <div className="flex-1">
                  <div className="font-semibold text-sm text-orange-900">Sin Consentimiento de Geolocalización</div>
                  <div className="mt-1 text-sm text-orange-700">
                    {consentInfo && consentInfo.consent_given === false
                      ? "Has rechazado el consentimiento de geolocalización."
                      : "No has otorgado consentimiento para geolocalización."}{" "}
                    Podrás fichar pero sin verificación de ubicación (sin GPS).
                  </div>
                  <Button variant="default" size="sm" onClick={handleGrantConsent} className="mt-3" disabled={loading}>
                    Otorgar Consentimiento
                  </Button>
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Mis Derechos (RGPD)</CardTitle>
          <CardDescription>Ejercita tus derechos sobre tus datos personales</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <Button
            variant="outline"
            className="w-full justify-start bg-transparent"
            onClick={handleDownload}
            disabled={loading}
          >
            <Download className="mr-2 h-4 w-4" />
            Descargar todos mis datos (Portabilidad)
          </Button>

          <Dialog>
            <DialogTrigger asChild>
              <Button variant="outline" className="w-full justify-start bg-transparent">
                <Eye className="mr-2 h-4 w-4" />
                Ver historial de accesos a mis datos
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl">
              <DialogHeader>
                <DialogTitle>Historial de Accesos</DialogTitle>
                <DialogDescription>
                  Registro de todas las acciones relacionadas con tus consentimientos
                </DialogDescription>
              </DialogHeader>
              <ScrollArea className="h-[400px] pr-4">
                <div className="space-y-3">
                  {auditLogs.length > 0 ? (
                    auditLogs.map((log) => (
                      <div key={log.id} className="rounded-lg border p-3">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <Clock className="h-4 w-4 text-muted-foreground" />
                            <span className="text-sm font-medium">
                              {log.action === "granted"
                                ? "Consentimiento otorgado"
                                : log.action === "revoked"
                                  ? "Consentimiento revocado"
                                  : log.action === "viewed"
                                    ? "Datos consultados"
                                    : log.action}
                            </span>
                          </div>
                          <span className="text-sm text-muted-foreground">
                            {new Date(log.action_date).toLocaleString("es-ES")}
                          </span>
                        </div>
                        {log.notes && <div className="mt-2 text-sm text-muted-foreground">{log.notes}</div>}
                      </div>
                    ))
                  ) : (
                    <div className="text-center text-sm text-muted-foreground py-8">No hay registros de auditoría</div>
                  )}
                </div>
              </ScrollArea>
            </DialogContent>
          </Dialog>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Política de Retención de Datos</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-sm text-muted-foreground space-y-2">
            <p>
              Según el <strong>Real Decreto-ley 8/2019</strong>, tus datos de jornada laboral se conservan durante{" "}
              <strong>4 años</strong> desde la fecha del registro.
            </p>
            <p>Pasado este período, puedes solicitar la eliminación de tus datos contactando con tu administrador.</p>
            <p className="pt-2 border-t">
              <strong>Datos conservados:</strong> Horarios de entrada/salida, ubicación al momento del fichaje, centro
              de trabajo, horas trabajadas.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
