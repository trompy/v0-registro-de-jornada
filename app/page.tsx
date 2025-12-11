"use client"

import { useEffect, useState } from "react"
import { useRouter } from 'next/navigation'
import { createClient } from "@/lib/supabase/client"

export default function HomePage() {
  const router = useRouter()
  const [status, setStatus] = useState("Iniciando...")
  const [details, setDetails] = useState<string[]>([])

  useEffect(() => {
    async function checkAuth() {
      const logs: string[] = []

      try {
        logs.push("Conectando...")
        setDetails([...logs])

        const supabase = createClient()
        logs.push("✅ Cliente Supabase creado")
        setDetails([...logs])

        const timeoutPromise = new Promise((_, reject) => 
          setTimeout(() => reject(new Error("Timeout de conexión")), 10000)
        )

        logs.push("Verificando autenticación...")
        setDetails([...logs])

        const userPromise = supabase.auth.getUser()
        const {
          data: { user },
        } = (await Promise.race([userPromise, timeoutPromise])) as any

        if (!user) {
          logs.push("Redirigiendo a login...")
          setDetails([...logs])
          setStatus("Redirigiendo a login...")
          setTimeout(() => router.push("/login"), 500)
          return
        }

        logs.push(`Usuario: ${user.email}`)
        setDetails([...logs])

        logs.push("Obteniendo perfil...")
        setDetails([...logs])

        const profilePromise = supabase.from("profiles").select("role").eq("id", user.id).single()
        const { data: profile, error } = (await Promise.race([profilePromise, timeoutPromise])) as any

        if (!profile || error) {
          logs.push("Perfil no encontrado...")
          setDetails([...logs])
          setStatus("Redirigiendo...")
          setTimeout(() => router.push("/profile-deleted"), 500)
          return
        }

        const role = profile.role?.toLowerCase().trim()
        logs.push(`Rol: ${role}`)
        setDetails([...logs])

        setStatus(`Accediendo como ${role}...`)
        setTimeout(() => {
          if (role === "admin") {
            router.push("/admin")
          } else {
            router.push("/employee")
          }
        }, 500)
      } catch (err: any) {
        console.error("[v0] Error en verificación inicial:", err)
        setStatus("Iniciando sesión...")
        setTimeout(() => router.push("/login"), 500)
      }
    }

    checkAuth()
  }, [router])

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <div className="max-w-md w-full space-y-4">
        <div className="text-center">
          <div className="h-12 w-12 animate-spin rounded-full border-4 border-primary border-t-transparent mx-auto" />
          <p className="text-lg font-medium text-foreground">{status}</p>
        </div>

        {details.length > 0 && (
          <div className="bg-muted p-4 rounded-lg text-sm space-y-1 max-h-64 overflow-y-auto">
            {details.map((detail, i) => (
              <div key={i} className="font-mono text-xs">
                {detail}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
