"use client"

import { createContext, useContext, useState, useEffect, type ReactNode } from "react"
import { createClient } from "@/lib/supabase/client"
import { useRouter } from "next/navigation"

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
  const router = useRouter()

  useEffect(() => {
    loadUserCompanies()
  }, [])

  async function loadUserCompanies() {
    try {
      const supabase = createClient()

      const {
        data: { user },
      } = await supabase.auth.getUser()

      if (!user) {
        setIsLoading(false)
        return
      }

      const { data: profiles, error } = await supabase
        .from("profiles")
        .select("company_id, role, companies!inner(id, company_name)")
        .eq("id", user.id)
        .eq("is_active", true)

      if (error) {
        console.error("[v0] Error cargando empresas del usuario:", error)
        setIsLoading(false)
        return
      }

      if (!profiles || profiles.length === 0) {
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
    } catch (error) {
      console.error("[v0] Error en loadUserCompanies:", error)
      setIsLoading(false)
    }
  }

  const setSelectedCompanyId = (companyId: string) => {
    setSelectedCompanyIdState(companyId)
    localStorage.setItem("selectedCompanyId", companyId)
    router.refresh()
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
