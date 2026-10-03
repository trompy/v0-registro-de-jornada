"use client"

import { useCompany } from "@/lib/company-context"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Building2, Check, ChevronDown } from "lucide-react"

export function CompanySwitcher() {
  const { selectedCompanyId, companies, setSelectedCompanyId, isLoading } = useCompany()

  if (isLoading) {
    return (
      <Button variant="outline" disabled className="gap-2 bg-transparent">
        <Building2 className="h-4 w-4" />
        <span>Cargando...</span>
      </Button>
    )
  }

  if (companies.length === 0) {
    return null
  }

  if (companies.length === 1) {
    return (
      <Button variant="outline" disabled className="gap-2 bg-transparent">
        <Building2 className="h-4 w-4" />
        <span className="hidden sm:inline">{companies[0].company_name}</span>
      </Button>
    )
  }

  const selectedCompany = companies.find((c) => c.id === selectedCompanyId)

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" className="gap-2 bg-transparent">
          <Building2 className="h-4 w-4" />
          <span className="hidden sm:inline">{selectedCompany?.company_name || "Seleccionar empresa"}</span>
          <ChevronDown className="h-4 w-4 opacity-50" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[200px]">
        <DropdownMenuLabel>Cambiar empresa</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {companies.map((company) => (
          <DropdownMenuItem key={company.id} onClick={() => setSelectedCompanyId(company.id)} className="gap-2">
            {company.id === selectedCompanyId && <Check className="h-4 w-4" />}
            <div className="flex-1">
              <div className="font-medium">{company.company_name}</div>
              <div className="text-xs text-muted-foreground capitalize">{company.role}</div>
            </div>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
