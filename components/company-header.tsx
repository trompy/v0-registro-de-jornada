"use client"

import { useEffect, useState } from "react"
import { createClient } from "@/lib/supabase/client"
import Image from "next/image"

interface CompanyInfo {
  company_name: string
  logo_url: string | null
}

export function CompanyHeader() {
  const [companyInfo, setCompanyInfo] = useState<CompanyInfo | null>(null)

  useEffect(() => {
    loadCompanyInfo()
  }, [])

  const loadCompanyInfo = async () => {
    try {
      const supabase = createClient()

      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) return

      const { data: profile } = await supabase.from("profiles").select("company_id").eq("id", user.id).single()

      if (!profile?.company_id) return

      const { data: company } = await supabase
        .from("companies")
        .select("company_name, logo_url")
        .eq("id", profile.company_id)
        .single()

      if (company) {
        setCompanyInfo(company)
      }
    } catch (error) {
      console.error("[v0] Error loading company info:", error)
    }
  }

  if (!companyInfo?.logo_url && !companyInfo?.company_name) return null

  return (
    <div className="flex items-center gap-3 border-b bg-background px-4 py-3 md:px-6">
      {companyInfo.logo_url && (
        <div className="relative h-10 w-10 overflow-hidden rounded-md">
          <Image
            src={companyInfo.logo_url || "/placeholder.svg"}
            alt={companyInfo.company_name || "Logo de la empresa"}
            fill
            className="object-contain"
          />
        </div>
      )}
      {companyInfo.company_name && (
        <h1 className="text-lg font-semibold text-foreground">{companyInfo.company_name}</h1>
      )}
    </div>
  )
}
