"use client"

import { createContext, useContext, useState, useEffect, type ReactNode } from "react"
import { createClient } from "@/lib/supabase/client"

interface CompanyContextType {
  selectedCompanyId: string | null
  companies: Array<{ id: string; company_name: string; role: string }>
  setSelectedCompanyId: (companyId: string) => void
  isLoading: boolean
}

const CompanyContext = createContext<CompanyContextType | undefined>(undefined)

export function CompanyProvider({ children }: { children: ReactNode }) {
  const [selectedCompanyId, setSelectedCompanyIdState] = useState<string | null>(null)
  const [companies, setCompanies] = useState<Array<{ id: string; company_name: string; role: string }>>([])
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    loadUserCompanies()
  }, [])

  async function loadUserCompanies() {
    try {
      const supabase = createClient()

      // Agregar timeout para evitar carga infinita
      const timeoutPromise = new Promise((_, reject) => 
        setTimeout(() => reject(new Error("Timeout cargando empresas")), 15000)
      )

      const userPromise = supabase.auth.getUser()
      const {
        data: { user },
        error: userError
      } = await Promise.race([userPromise, timeoutPromise]) as any

      if (userError) {
        console.error("[v0] Error obteniendo usuario:", userError)
        setIsLoading(false)
        return
      }

      if (!user) {
        console.log("[v0] No hay usuario autenticado")
        setIsLoading(false)
        return
      }

      const profilesPromise = supabase
        .from("profiles")
        .select("company_id, role, companies!inner(id, company_name)")
        .eq("id", user.id)
        .eq("is_active", true)

      const { data: profiles, error } = await Promise.race([
        profilesPromise,
        timeoutPromise
      ]) as any

      if (error) {
        console.error("[v0] Error cargando empresas del usuario:", error)
        setIsLoading(false)
        return
      }

      if (!profiles || profiles.length === 0) {
        console.log("[v0] No se encontraron perfiles activos para el usuario")
        setIsLoading(false)
        return
      }

      const userCompanies = profiles.map((p: any) => ({
        id: p.company_id,
        company_name: p.companies?.company_name || "Empresa sin nombre",
        role: p.role,
      }))

      setCompanies(userCompanies)

      const savedCompanyId = localStorage.getItem("selectedCompanyId")
      const companyExists = userCompanies.find((c) => c.id === savedCompanyId)

      if (savedCompanyId && companyExists) {
        setSelectedCompanyIdState(savedCompanyId)
      } else if (userCompanies.length > 0) {
        setSelectedCompanyIdState(userCompanies[0].id)
        localStorage.setItem("selectedCompanyId", userCompanies[0].id)
      }

      setIsLoading(false)
    } catch (error: any) {
      console.error("[v0] Error en loadUserCompanies:", error)
      // Asegurar que siempre se quite el loading, incluso si hay error
      setIsLoading(false)
      
      // Si es un error de timeout, intentar recargar después de un momento
      if (error?.message?.includes("Timeout")) {
        console.log("[v0] Timeout detectado, reintentando en 2 segundos...")
        setTimeout(() => {
          loadUserCompanies()
        }, 2000)
      }
    }
  }

  const setSelectedCompanyId = (companyId: string) => {
    setSelectedCompanyIdState(companyId)
    localStorage.setItem("selectedCompanyId", companyId)
    window.location.href = window.location.pathname
  }

  return (
    <CompanyContext.Provider value={{ selectedCompanyId, companies, setSelectedCompanyId, isLoading }}>
      {children}
    </CompanyContext.Provider>
  )
}

export function useCompany() {
  const context = useContext(CompanyContext)
  if (context === undefined) {
    throw new Error("useCompany debe usarse dentro de un CompanyProvider")
  }
  return context
}
