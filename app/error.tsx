"use client"

import { useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { AlertCircle } from "lucide-react"

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("[v0] Application error:", error)
  }, [error])

  const isMissingEnvVars = error.message.includes("Supabase environment variables")

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <div className="flex items-center gap-2">
            <AlertCircle className="h-5 w-5 text-destructive" />
            <CardTitle>Error de Configuración</CardTitle>
          </div>
          <CardDescription>
            {isMissingEnvVars ? "Faltan variables de entorno de Supabase" : "Ha ocurrido un error en la aplicación"}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {isMissingEnvVars ? (
            <div className="space-y-2 text-sm">
              <p>Las variables de entorno de Supabase no están configuradas correctamente.</p>
              <p className="font-medium">Variables requeridas:</p>
              <ul className="list-disc list-inside space-y-1 text-muted-foreground">
                <li>NEXT_PUBLIC_SUPABASE_URL</li>
                <li>NEXT_PUBLIC_SUPABASE_ANON_KEY</li>
              </ul>
              <p className="mt-4">
                Por favor, verifica la sección <strong>Connect</strong> en el panel lateral de v0 para configurar la
                integración de Supabase.
              </p>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">{error.message}</p>
          )}

          <Button onClick={reset} className="w-full">
            Reintentar
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}
