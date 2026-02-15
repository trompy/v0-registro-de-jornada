"use client"

import { useEffect, useState } from "react"
import { Capacitor } from "@capacitor/core"
import { App } from "@capacitor/app"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Battery, CheckCircle2, AlertTriangle } from "lucide-react"

export function BatteryOptimizationGuide() {
  const storageKey = "battery_optimization_guide_dismissed"
  const [dismissed, setDismissed] = useState(false)

  useEffect(() => {
    if (typeof window === "undefined") return
    const stored = window.localStorage.getItem(storageKey)
    if (stored === "true") {
      setDismissed(true)
    }
  }, [storageKey])

  if (dismissed) return null

  const handleDismiss = () => {
    setDismissed(true)
    if (typeof window !== "undefined") {
      window.localStorage.setItem(storageKey, "true")
    }
  }

  const handleOpenSettings = async () => {
    try {
      if (typeof window !== "undefined" && (window as any).cordova?.plugins?.settings?.open) {
        await new Promise<void>((resolve, reject) => {
          ;(window as any).cordova.plugins.settings.open("application_details", resolve, reject)
        })
        return
      }

      if (Capacitor.isNativePlatform()) {
        await App.openUrl({ url: "app-settings:" })
        return
      }

      console.warn("[v0] Abrir configuración no disponible en web")
    } catch (error) {
      console.error("[v0] Error al abrir configuración:", error)
    }
  }

  return (
    <Card className="border-orange-200 bg-orange-50">
      <CardHeader>
        <div className="flex items-center gap-2">
          <Battery className="h-5 w-5 text-orange-600" />
          <CardTitle className="text-lg">Configuración Importante</CardTitle>
        </div>
        <CardDescription>
          Para que el fichaje automático funcione en segundo plano, necesitas desactivar la optimización de batería
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <Alert>
          <AlertTriangle className="h-4 w-4" />
          <AlertDescription>
            Android puede detener la app en segundo plano para ahorrar batería. Sigue estos pasos para evitarlo:
          </AlertDescription>
        </Alert>

        <div className="space-y-3 text-sm">
          <div className="flex gap-3">
            <div className="flex-shrink-0 w-6 h-6 rounded-full bg-orange-600 text-white flex items-center justify-center text-xs font-bold">
              1
            </div>
            <div>
              <p className="font-medium">Abre la Configuración de Android</p>
              <p className="text-muted-foreground">Configuración → Aplicaciones</p>
            </div>
          </div>

          <div className="flex gap-3">
            <div className="flex-shrink-0 w-6 h-6 rounded-full bg-orange-600 text-white flex items-center justify-center text-xs font-bold">
              2
            </div>
            <div>
              <p className="font-medium">Busca "Registro de Jornada"</p>
              <p className="text-muted-foreground">En la lista de aplicaciones instaladas</p>
            </div>
          </div>

          <div className="flex gap-3">
            <div className="flex-shrink-0 w-6 h-6 rounded-full bg-orange-600 text-white flex items-center justify-center text-xs font-bold">
              3
            </div>
            <div>
              <p className="font-medium">Ve a "Batería"</p>
              <p className="text-muted-foreground">Dentro de la información de la app</p>
            </div>
          </div>

          <div className="flex gap-3">
            <div className="flex-shrink-0 w-6 h-6 rounded-full bg-orange-600 text-white flex items-center justify-center text-xs font-bold">
              4
            </div>
            <div>
              <p className="font-medium">Selecciona "Sin restricciones"</p>
              <p className="text-muted-foreground">Esto permite que la app funcione en segundo plano</p>
            </div>
          </div>

          <div className="flex gap-3">
            <div className="flex-shrink-0 w-6 h-6 rounded-full bg-orange-600 text-white flex items-center justify-center text-xs font-bold">
              5
            </div>
            <div>
              <p className="font-medium">Verifica los permisos de ubicación</p>
              <p className="text-muted-foreground">Permisos → Ubicación → "Permitir siempre"</p>
            </div>
          </div>
        </div>

        <div className="flex gap-2 pt-2">
          <Button onClick={handleDismiss} variant="outline" size="sm" className="flex-1">
            Ya lo hice
          </Button>
          <Button onClick={handleOpenSettings} size="sm" className="flex-1">
            Abrir Configuración
          </Button>
        </div>

        <Alert className="bg-green-50 border-green-200">
          <CheckCircle2 className="h-4 w-4 text-green-600" />
          <AlertDescription className="text-green-800">
            Una vez configurado, el fichaje automático funcionará incluso con la app cerrada y al reiniciar el
            dispositivo.
          </AlertDescription>
        </Alert>
      </CardContent>
    </Card>
  )
}
