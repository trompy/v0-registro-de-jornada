"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"
import { createClient } from "@/lib/supabase/client"

export default function HomePage() {
  const router = useRouter()

  useEffect(() => {
    async function checkAuth() {
      console.log("[v0] ===== INICIO VERIFICACIÓN =====")
      const supabase = createClient()
      const {
        data: { user },
      } = await supabase.auth.getUser()

      console.log("[v0] Usuario:", user ? user.id : "NO HAY USUARIO")

      if (user) {
        const { data: profile, error } = await supabase.from("profiles").select("role").eq("id", user.id).single()

        console.log("[v0] Perfil completo:", JSON.stringify(profile))
        console.log("[v0] Error:", error)
        console.log("[v0] Rol exacto:", profile?.role, "Tipo:", typeof profile?.role)

        // Si el perfil no existe, redirigir a una página de error
        if (!profile || error) {
          console.log("[v0] ❌ Perfil no encontrado, redirigiendo a profile-deleted")
          router.push("/profile-deleted")
          return
        }

        const normalizedRole = profile.role?.toLowerCase().trim()
        console.log("[v0] Rol normalizado:", normalizedRole)

        // Redirect based on role
        if (normalizedRole === "admin") {
          console.log("[v0] ✅ Es ADMIN, redirigiendo a /admin")
          router.push("/admin")
        } else if (normalizedRole === "employee") {
          console.log("[v0] ✅ Es EMPLOYEE, redirigiendo a /employee")
          router.push("/employee")
        } else {
          console.log("[v0] ⚠️ Rol desconocido:", normalizedRole, "- redirigiendo a /employee por defecto")
          router.push("/employee")
        }
      } else {
        console.log("[v0] ❌ No hay usuario, redirigiendo a login")
        router.push("/login")
      }
      console.log("[v0] ===== FIN VERIFICACIÓN =====")
    }

    checkAuth()
  }, [router])

  return (
    <div className="flex min-h-screen items-center justify-center">
      <div className="text-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent mx-auto" />
        <p className="mt-4 text-muted-foreground">Cargando...</p>
      </div>
    </div>
  )
}
