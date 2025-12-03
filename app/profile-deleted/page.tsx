"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"
import { createClient } from "@/lib/supabase/client"
import { Button } from "@/components/ui/button"
import { AlertCircle, LogOut } from "lucide-react"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"

export default function ProfileDeletedPage() {
  const router = useRouter()
  const supabase = createClient()

  const handleSignOut = async () => {
    await supabase.auth.signOut()
    router.push("/login")
  }

  // Auto sign out after 5 seconds
  useEffect(() => {
    const timer = setTimeout(() => {
      handleSignOut()
    }, 5000)

    return () => clearTimeout(timer)
  }, [])

  return (
    <div className="flex min-h-svh items-center justify-center bg-gradient-to-br from-red-50 via-background to-orange-50 p-6">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-red-100">
            <AlertCircle className="h-8 w-8 text-red-600" />
          </div>
          <h1 className="mt-6 text-2xl font-bold">Cuenta Eliminada</h1>
          <p className="mt-2 text-sm text-muted-foreground">Tu perfil ha sido eliminado de la base de datos</p>
        </div>

        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Acceso Denegado</AlertTitle>
          <AlertDescription>
            Tu cuenta de usuario ha sido eliminada por un administrador. Si crees que esto es un error, por favor
            contacta con el administrador de tu empresa.
          </AlertDescription>
        </Alert>

        <div className="space-y-3">
          <Button onClick={handleSignOut} className="w-full" size="lg">
            <LogOut className="mr-2 h-4 w-4" />
            Cerrar Sesión
          </Button>
          <p className="text-center text-xs text-muted-foreground">
            Serás desconectado automáticamente en 5 segundos...
          </p>
        </div>
      </div>
    </div>
  )
}
