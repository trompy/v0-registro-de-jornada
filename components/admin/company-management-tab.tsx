"use client"

import { useState, useEffect } from "react"
import { createClient } from "@/lib/supabase/client"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { useToast } from "@/hooks/use-toast"
import { Loader2, Building2 } from "lucide-react"

interface CompanyManagementTabProps {
  companyId?: string | null
}

export function CompanyManagementTab({ companyId }: CompanyManagementTabProps) {
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [companyData, setCompanyData] = useState<any>(null)
  const [companyName, setCompanyName] = useState("")
  const { toast } = useToast()
  const supabase = createClient()

  useEffect(() => {
    if (companyId) {
      loadCompany()
    }
  }, [companyId])

  async function loadCompany() {
    try {
      setLoading(true)
      const { data, error } = await supabase.from("companies").select("*").eq("id", companyId).single()

      if (error) throw error

      setCompanyData(data)
      setCompanyName(data.company_name || "")
    } catch (error: any) {
      console.error("Error loading company:", error)
      toast({
        title: "Error",
        description: "No se pudo cargar la información de la empresa",
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }

  async function handleSave() {
    try {
      setSaving(true)

      if (!companyName.trim()) {
        toast({
          title: "Campo requerido",
          description: "Por favor ingresa el nombre de la empresa",
          variant: "destructive",
        })
        return
      }

      const { error } = await supabase.from("companies").update({ company_name: companyName }).eq("id", companyId)

      if (error) throw error

      toast({
        title: "Guardado",
        description: "La información de la empresa ha sido actualizada",
      })

      loadCompany()
    } catch (error: any) {
      console.error("Error saving company:", error)
      toast({
        title: "Error",
        description: "No se pudo guardar la información de la empresa",
        variant: "destructive",
      })
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Building2 className="h-5 w-5" />
            Información de la Empresa
          </CardTitle>
          <CardDescription>Administra la información básica de tu empresa</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="company-name">Nombre de la empresa</Label>
            <Input
              id="company-name"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="Nombre de tu empresa"
            />
          </div>

          <div className="bg-gray-50 dark:bg-gray-900 border rounded-lg p-4">
            <h4 className="font-medium mb-2">Información del sistema</h4>
            <div className="space-y-1 text-sm text-muted-foreground">
              <p>ID de empresa: {companyData?.id}</p>
              <p>
                Fecha de creación:{" "}
                {companyData?.created_at ? new Date(companyData.created_at).toLocaleDateString("es-ES") : "N/A"}
              </p>
            </div>
          </div>

          <Button onClick={handleSave} disabled={saving} className="w-full">
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Guardar cambios
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}
