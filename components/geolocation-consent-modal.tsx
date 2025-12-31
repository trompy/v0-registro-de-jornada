"use client"

import { useState } from "react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { MapPin, Shield, AlertTriangle, Info } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { toast } from "sonner"

interface GeolocationConsentModalProps {
  userId: string
  companyId: string
  onConsentGranted: () => void
  onConsentDenied: () => void
}

export function GeolocationConsentModal({
  userId,
  companyId,
  onConsentGranted,
  onConsentDenied,
}: GeolocationConsentModalProps) {
  const [understood, setUnderstood] = useState(false)
  const [loading, setLoading] = useState(false)

  const handleAccept = async () => {
    if (!understood) {
      toast.error("Debes leer y aceptar la información antes de continuar")
      return
    }

    setLoading(true)
    try {
      console.log("[v0] Usuario otorgando consentimiento...")
      const supabase = createClient()

      await supabase
        .from("geolocation_consents")
        .update({ valid: false })
        .eq("user_id", userId)
        .eq("company_id", companyId)
        .eq("valid", true)

      const { error } = await supabase.from("geolocation_consents").insert({
        user_id: userId,
        company_id: companyId,
        consent_given: true,
        consent_date: new Date().toISOString(),
        consent_method: "app_interface",
        valid: true,
        consent_text: CONSENT_TEXT_V1,
      })

      if (error) throw error

      await supabase.from("geolocation_consent_audit").insert({
        user_id: userId,
        action: "granted",
        notes: "Usuario aceptó consentimiento desde la aplicación móvil",
      })

      console.log("[v0] Consentimiento otorgado exitosamente")

      toast.success("Consentimiento registrado correctamente")
      onConsentGranted()
    } catch (error) {
      console.error("[v0] Error guardando consentimiento:", error)
      toast.error("Error al guardar el consentimiento")
    } finally {
      setLoading(false)
    }
  }

  const handleDeny = async () => {
    setLoading(true)
    try {
      console.log("[v0] Usuario rechazando consentimiento...")
      const supabase = createClient()

      const { error: consentError } = await supabase.from("geolocation_consents").insert({
        user_id: userId,
        company_id: companyId,
        consent_given: false, // El usuario rechazó
        consent_date: new Date().toISOString(),
        consent_method: "app_interface",
        valid: true, // Es un rechazo válido
        consent_text: "Usuario rechazó el consentimiento de geolocalización",
      })

      if (consentError) {
        console.error("[v0] Error al registrar rechazo:", consentError)
        throw consentError
      }

      // Auditar el rechazo
      await supabase.from("geolocation_consent_audit").insert({
        user_id: userId,
        action: "revoked",
        notes: "Usuario rechazó consentimiento de geolocalización desde la app",
      })

      console.log("[v0] Rechazo registrado exitosamente")

      toast.info("Has rechazado el uso de geolocalización", {
        description: "Podrás fichar, pero sin verificación de ubicación.",
      })

      onConsentDenied()
    } catch (error) {
      console.error("[v0] Error registrando rechazo:", error)
      toast.error("Error al registrar tu decisión")
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog open={true}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-xl">
            <Shield className="h-6 w-6 text-blue-600" />
            Consentimiento de Geolocalización
          </DialogTitle>
          <DialogDescription>
            Información sobre el uso de tu ubicación según la legislación española (RGPD y LOPD)
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          <div className="rounded-lg border border-blue-200 bg-blue-50 p-4">
            <div className="flex items-start gap-3">
              <Info className="h-5 w-5 text-blue-600 flex-shrink-0 mt-0.5" />
              <div className="text-sm text-blue-900">
                <p className="font-semibold mb-2">¿Por qué necesitamos tu ubicación?</p>
                <p>
                  Para cumplir con el <strong>Real Decreto-ley 8/2019</strong> sobre registro de jornada laboral,
                  necesitamos verificar que estás en tu centro de trabajo al momento de fichar entrada y salida.
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <h3 className="font-semibold flex items-center gap-2">
              <MapPin className="h-4 w-4" />
              ¿Qué datos de ubicación capturamos?
            </h3>
            <ul className="list-disc list-inside space-y-1 text-sm text-muted-foreground ml-6">
              <li>
                Coordenadas GPS (latitud y longitud) <strong>solo al momento de fichar</strong>
              </li>
              <li>Distancia calculada hasta tu centro de trabajo asignado</li>
              <li>Dirección aproximada (opcional, para tu referencia)</li>
              <li>
                <strong>NO hacemos seguimiento continuo de tu ubicación</strong>
              </li>
            </ul>
          </div>

          <div className="space-y-2">
            <h3 className="font-semibold">Finalidad del tratamiento de datos</h3>
            <ul className="list-disc list-inside space-y-1 text-sm text-muted-foreground ml-6">
              <li>Cumplimiento legal del registro de jornada laboral (obligatorio por ley)</li>
              <li>Verificar que te encuentras en el centro de trabajo asignado</li>
              <li>Prevención de fraude en el fichaje de horas</li>
              <li>Control de asistencia y puntualidad</li>
            </ul>
          </div>

          <div className="space-y-2">
            <h3 className="font-semibold">¿Quién tiene acceso a estos datos?</h3>
            <ul className="list-disc list-inside space-y-1 text-sm text-muted-foreground ml-6">
              <li>Tú mismo (puedes ver todos tus registros de ubicación)</li>
              <li>Administradores de tu empresa (para gestión de personal)</li>
              <li>Inspección de Trabajo (si lo solicitan legalmente)</li>
              <li>
                <strong>Nadie más tiene acceso a tu ubicación</strong>
              </li>
            </ul>
          </div>

          <div className="space-y-2">
            <h3 className="font-semibold">¿Cuánto tiempo se guardan?</h3>
            <p className="text-sm text-muted-foreground ml-6">
              Los datos de ubicación se conservan durante <strong>4 años</strong> (mínimo legal) desde la fecha del
              fichaje. Pasado este período, puedes solicitar su eliminación.
            </p>
          </div>

          <div className="space-y-2">
            <h3 className="font-semibold">Tus derechos (RGPD)</h3>
            <ul className="list-disc list-inside space-y-1 text-sm text-muted-foreground ml-6">
              <li>
                <strong>Acceso:</strong> Puedes ver todos tus datos de ubicación
              </li>
              <li>
                <strong>Rectificación:</strong> Puedes corregir datos incorrectos
              </li>
              <li>
                <strong>Portabilidad:</strong> Puedes descargar todos tus datos
              </li>
              <li>
                <strong>Limitación:</strong> Puedes solicitar restricción del tratamiento
              </li>
              <li>
                <strong>Revocación:</strong> Puedes retirar el consentimiento (pero no podrás usar el sistema de fichaje
                digital)
              </li>
            </ul>
          </div>

          <div className="rounded-lg border border-orange-200 bg-orange-50 p-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="h-5 w-5 text-orange-600 flex-shrink-0 mt-0.5" />
              <div className="text-sm text-orange-900">
                <p className="font-semibold mb-2">Importante</p>
                <p>
                  Si <strong>rechazas</strong> el consentimiento, podrás seguir fichando pero{" "}
                  <strong>sin verificación de ubicación GPS</strong>. Tu empresa podrá solicitar métodos alternativos de
                  validación de asistencia.
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-start space-x-3 pt-4">
            <Checkbox
              id="understood"
              checked={understood}
              onCheckedChange={(checked) => setUnderstood(checked === true)}
            />
            <label
              htmlFor="understood"
              className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
            >
              He leído y comprendo cómo se utilizarán mis datos de ubicación. Doy mi consentimiento informado para el
              tratamiento de estos datos según lo descrito anteriormente.
            </label>
          </div>
        </div>

        <DialogFooter className="flex-col sm:flex-row gap-2">
          <Button variant="outline" onClick={handleDeny} disabled={loading}>
            Rechazar
          </Button>
          <Button onClick={handleAccept} disabled={!understood || loading}>
            {loading ? "Guardando..." : "Aceptar y continuar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

const CONSENT_TEXT_V1 = `
CONSENTIMIENTO INFORMADO DE GEOLOCALIZACIÓN v1.0

El empleado autoriza expresamente el tratamiento de sus datos de ubicación GPS para:
1. Cumplimiento del Real Decreto-ley 8/2019 sobre registro de jornada laboral
2. Verificación de presencia en el centro de trabajo
3. Prevención de fraude en el fichaje

Datos capturados: Coordenadas GPS solo al momento de fichar entrada/salida
Conservación: 4 años mínimo (requisito legal)
Acceso: Empleado, administradores de empresa, Inspección de Trabajo
Derechos RGPD: Acceso, rectificación, portabilidad, limitación, revocación

El empleado puede revocar este consentimiento en cualquier momento, pero no podrá usar el sistema de fichaje digital.
`
