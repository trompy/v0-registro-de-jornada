"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { MapPin, Bell, Clock, CheckCircle2, AlertCircle } from "lucide-react"
import { requestAllPermissions } from "@/lib/permissions"

export function OnboardingPermissions() {
  const [isVisible, setIsVisible] = useState(false)
  const [currentStep, setCurrentStep] = useState(0)
  const [permissions, setPermissions] = useState({
    location: false,
    backgroundLocation: false,
    notifications: false,
  })

  useEffect(() => {
    // Verificar si ya se mostró el onboarding
    const hasSeenOnboarding = localStorage.getItem("hasSeenOnboarding")
    if (!hasSeenOnboarding) {
      setIsVisible(true)
    }
  }, [])

  const steps = [
    {
      icon: MapPin,
      title: "Ubicación",
      description: "Necesitamos acceso a tu ubicación para:",
      features: [
        "Fichar automáticamente cuando llegues al trabajo",
        "Verificar que estás en el centro de trabajo",
        "Registrar tu ubicación en cada fichaje",
      ],
      permission: "location",
    },
    {
      icon: Clock,
      title: "Ubicación en Segundo Plano",
      description: "Necesitamos acceso a tu ubicación todo el tiempo para:",
      features: [
        "Fichar automáticamente incluso con la app cerrada",
        "Seguir tu ubicación durante tu jornada laboral",
        "Funcionar en segundo plano sin interrupciones",
      ],
      permission: "backgroundLocation",
    },
    {
      icon: Bell,
      title: "Notificaciones",
      description: "Necesitamos enviar notificaciones para:",
      features: [
        "Recordarte fichar cuando llegues al trabajo",
        "Notificarte cuando se fiche automáticamente",
        "Alertarte sobre cambios en tu horario",
      ],
      permission: "notifications",
    },
  ]

  const handleRequestPermissions = async () => {
    console.log("[v0] Solicitando permisos desde onboarding...")
    const result = await requestAllPermissions()
    setPermissions(result)

    // Si todos los permisos fueron concedidos, marcar onboarding como completado
    if (result.location && result.notifications) {
      localStorage.setItem("hasSeenOnboarding", "true")
      setTimeout(() => {
        setIsVisible(false)
      }, 2000)
    } else {
      // Mostrar mensaje de error específico
      if (!result.notifications) {
        alert(
          "Las notificaciones están bloqueadas. Por favor, habilítalas en la configuración de tu navegador (icono del candado en la barra de direcciones) para recibir recordatorios.",
        )
      } else {
        alert(
          "Algunos permisos no fueron concedidos. La aplicación puede no funcionar correctamente. Puedes activarlos más tarde desde la configuración de tu dispositivo.",
        )
      }
    }
  }

  const handleSkip = () => {
    localStorage.setItem("hasSeenOnboarding", "true")
    setIsVisible(false)
  }

  if (!isVisible) return null

  const currentStepData = steps[currentStep]
  const Icon = currentStepData.icon
  const allPermissionsGranted = permissions.location && permissions.notifications

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <div className="flex items-center gap-3 mb-2">
            <div className="p-3 bg-primary/10 rounded-full">
              <Icon className="h-6 w-6 text-primary" />
            </div>
            <div className="flex-1">
              <CardTitle>{currentStepData.title}</CardTitle>
              <CardDescription>
                Paso {currentStep + 1} de {steps.length}
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">{currentStepData.description}</p>

          <ul className="space-y-2">
            {currentStepData.features.map((feature, index) => (
              <li key={index} className="flex items-start gap-2 text-sm">
                <CheckCircle2 className="h-4 w-4 text-green-500 mt-0.5 flex-shrink-0" />
                <span>{feature}</span>
              </li>
            ))}
          </ul>

          {allPermissionsGranted && (
            <div className="flex items-center gap-2 p-3 bg-green-50 border border-green-200 rounded-lg">
              <CheckCircle2 className="h-5 w-5 text-green-600" />
              <p className="text-sm text-green-700 font-medium">Todos los permisos concedidos</p>
            </div>
          )}

          {!allPermissionsGranted && permissions.location === false && currentStep === steps.length - 1 && (
            <div className="flex items-start gap-2 p-3 bg-amber-50 border border-amber-200 rounded-lg">
              <AlertCircle className="h-5 w-5 text-amber-600 mt-0.5 flex-shrink-0" />
              <p className="text-sm text-amber-700">
                Algunos permisos no fueron concedidos. Puedes activarlos más tarde desde la configuración de tu
                dispositivo.
              </p>
            </div>
          )}

          <div className="flex gap-2 pt-4">
            {currentStep < steps.length - 1 ? (
              <>
                <Button variant="outline" onClick={handleSkip} className="flex-1 bg-transparent">
                  Omitir
                </Button>
                <Button onClick={() => setCurrentStep(currentStep + 1)} className="flex-1">
                  Siguiente
                </Button>
              </>
            ) : (
              <>
                <Button variant="outline" onClick={handleSkip} className="flex-1 bg-transparent">
                  Omitir
                </Button>
                <Button onClick={handleRequestPermissions} className="flex-1" disabled={allPermissionsGranted}>
                  {allPermissionsGranted ? "Completado" : "Conceder Permisos"}
                </Button>
              </>
            )}
          </div>

          <div className="flex justify-center gap-1 pt-2">
            {steps.map((_, index) => (
              <div
                key={index}
                className={`h-1.5 rounded-full transition-all ${
                  index === currentStep ? "w-8 bg-primary" : "w-1.5 bg-muted"
                }`}
              />
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
