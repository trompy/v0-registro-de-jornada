"use client"

import { useEffect, useState } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import LocationService from "@/lib/native-location-service"
import { MapPin, Activity, AlertCircle, CheckCircle2 } from "lucide-react"
import { process } from "process"

interface NativeTrackingControllerProps {
  userId: string
  companyId: string
}

export function NativeTrackingController({ userId, companyId }: NativeTrackingControllerProps) {
  const [isTracking, setIsTracking] = useState(false)
  const [isConfigured, setIsConfigured] = useState(false)
  const [location, setLocation] = useState<{
    latitude: number
    longitude: number
    accuracy: number
  } | null>(null)
  const [isAtWork, setIsAtWork] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!userId || !companyId) {
      console.log("[v0] Esperando datos de usuario para configurar servicio...")
      return
    }

    const configureNativeService = async () => {
      try {
        const supabaseUrl = process.env.SUPABASE_SUPABASE_NEXT_PUBLIC_SUPABASE_URL || ""
        const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ""

        if (!supabaseUrl || !supabaseKey) {
          console.error("[v0] Faltan variables de entorno de Supabase")
          setError("Configuración de Supabase incompleta")
          return
        }

        console.log("[v0] Configurando servicio nativo con userId:", userId, "companyId:", companyId)

        await LocationService.configureService({
          userId,
          companyId,
          supabaseUrl,
          supabaseKey,
        })

        setIsConfigured(true)
        console.log("[v0] ✅ Servicio nativo configurado correctamente")
      } catch (err) {
        console.error("[v0] ❌ Error configurando servicio nativo:", err)
        setError("Error al configurar el servicio")
      }
    }

    configureNativeService()
  }, [userId, companyId])

  useEffect(() => {
    // Check location every 60 seconds (1 minute)
    const interval = setInterval(async () => {
      try {
        const loc = await LocationService.getLocation()
        setLocation(loc)

        const workStatus = await LocationService.isAtWorkCenter()
        setIsAtWork(workStatus.isAtWorkCenter)

        setError(null)
      } catch (err) {
        console.error("[v0] Error obteniendo ubicación:", err)
      }
    }, 60000)

    // Initial check
    LocationService.getLocation()
      .then((loc) => setLocation(loc))
      .catch(() => {})

    LocationService.isAtWorkCenter()
      .then((status) => setIsAtWork(status.isAtWorkCenter))
      .catch(() => {})

    return () => clearInterval(interval)
  }, [])

  const handleStartTracking = async () => {
    if (!isConfigured) {
      setError("El servicio no está configurado correctamente")
      return
    }

    try {
      await LocationService.startService()
      setIsTracking(true)
      setError(null)
      console.log("[v0] Servicio de ubicación nativo iniciado")
    } catch (err) {
      setError("Error al iniciar el servicio de ubicación")
      console.error("[v0] Error iniciando servicio:", err)
    }
  }

  const handleStopTracking = async () => {
    try {
      await LocationService.stopService()
      setIsTracking(false)
      setError(null)
      console.log("[v0] Servicio de ubicación nativo detenido")
    } catch (err) {
      setError("Error al detener el servicio de ubicación")
      console.error("[v0] Error deteniendo servicio:", err)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Activity className="h-5 w-5" />
          Fichaje Automático en Segundo Plano
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {error && (
          <div className="flex items-center gap-2 rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
            <AlertCircle className="h-4 w-4" />
            {error}
          </div>
        )}

        {isConfigured && (
          <div className="flex items-center gap-2 rounded-lg bg-green-500/10 p-3 text-sm text-green-600">
            <CheckCircle2 className="h-4 w-4" />
            Servicio configurado correctamente
          </div>
        )}

        <div className="flex items-center justify-between">
          <span className="text-sm font-medium">Estado del servicio:</span>
          <Badge variant={isTracking ? "default" : "secondary"}>{isTracking ? "Activo" : "Inactivo"}</Badge>
        </div>

        {location && (
          <div className="space-y-2 rounded-lg bg-muted p-3 text-sm">
            <div className="flex items-center gap-2">
              <MapPin className="h-4 w-4" />
              <span className="font-medium">Ubicación actual:</span>
            </div>
            <div className="ml-6 space-y-1 text-muted-foreground">
              <div>Lat: {location.latitude.toFixed(6)}</div>
              <div>Lon: {location.longitude.toFixed(6)}</div>
              <div>Precisión: ±{location.accuracy.toFixed(0)}m</div>
            </div>
          </div>
        )}

        <div className="flex items-center justify-between">
          <span className="text-sm font-medium">En centro de trabajo:</span>
          <Badge variant={isAtWork ? "default" : "outline"}>{isAtWork ? "Sí" : "No"}</Badge>
        </div>

        <div className="space-y-2 rounded-lg bg-blue-500/10 p-3 text-sm text-blue-600">
          <p className="font-medium">ℹ️ Funcionamiento:</p>
          <ul className="ml-4 list-disc space-y-1 text-xs">
            <li>El servicio funciona incluso con la app cerrada</li>
            <li>Ficha automáticamente al llegar al centro de trabajo</li>
            <li>Ficha salida al alejarse o al fin del turno</li>
            <li>Verifica ubicación cada 60 segundos</li>
          </ul>
        </div>

        <div className="flex gap-2">
          <Button onClick={handleStartTracking} disabled={isTracking || !isConfigured} className="flex-1">
            Iniciar Servicio
          </Button>
          <Button
            onClick={handleStopTracking}
            disabled={!isTracking}
            variant="outline"
            className="flex-1 bg-transparent"
          >
            Detener Servicio
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
