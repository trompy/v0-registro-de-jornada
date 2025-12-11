"use client"

import type React from "react"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { createClient } from "@/lib/supabase/client"
import { Building2, Upload, Loader2, Link, UserPlus, Copy, Check, Trash2 } from "lucide-react"
import Image from "next/image"

interface CompanySettings {
  id: string
  company_name: string
  logo_url: string | null
}

interface InvitationCode {
  id: string
  code: string
  created_at: string
  expires_at: string
  max_uses: number
  uses_count: number
  is_active: boolean
  role: string
}

interface CompanySettingsTabProps {
  settings: CompanySettings | null
}

export function CompanySettingsTab({ settings }: CompanySettingsTabProps) {
  const [companyName, setCompanyName] = useState(settings?.company_name || "Mi Empresa")
  const [logoUrl, setLogoUrl] = useState(settings?.logo_url || "")
  const [urlInput, setUrlInput] = useState(settings?.logo_url || "")
  const [isUploading, setIsUploading] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null)

  const [invitationCodes, setInvitationCodes] = useState<InvitationCode[]>([])
  const [isLoadingCodes, setIsLoadingCodes] = useState(false)
  const [isGenerating, setIsGenerating] = useState(false)
  const [copiedCode, setCopiedCode] = useState<string | null>(null)
  const [newCodeMaxUses, setNewCodeMaxUses] = useState(1)
  const [newCodeExpiryDays, setNewCodeExpiryDays] = useState(7)

  useEffect(() => {
    loadInvitationCodes()
  }, [])

  const loadInvitationCodes = async () => {
    setIsLoadingCodes(true)
    try {
      const supabase = createClient()
      const { data, error } = await supabase
        .from("invitation_codes")
        .select("*")
        .order("created_at", { ascending: false })

      if (error) throw error
      setInvitationCodes(data || [])
    } catch (error) {
      console.error("[v0] Error loading invitation codes:", error)
    } finally {
      setIsLoadingCodes(false)
    }
  }

  const generateInvitationCode = async () => {
    setIsGenerating(true)
    setMessage(null)

    try {
      const supabase = createClient()

      // Get current user's company_id
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) throw new Error("Usuario no autenticado")

      const { data: profile } = await supabase.from("profiles").select("company_id").eq("id", user.id).single()

      if (!profile?.company_id) throw new Error("No se encontró la empresa del usuario")

      // Generate code using database function
      const { data: codeData, error: codeError } = await supabase.rpc("generate_invitation_code")

      if (codeError) throw codeError

      const expiresAt = new Date()
      expiresAt.setDate(expiresAt.getDate() + newCodeExpiryDays)

      const { error: insertError } = await supabase.from("invitation_codes").insert({
        code: codeData,
        company_id: profile.company_id,
        created_by: user.id,
        expires_at: expiresAt.toISOString(),
        max_uses: newCodeMaxUses,
        role: "employee",
      })

      if (insertError) throw insertError

      setMessage({ type: "success", text: `Código de invitación generado: ${codeData}` })
      await loadInvitationCodes()
    } catch (error: any) {
      console.error("[v0] Error generating invitation code:", error)
      setMessage({ type: "error", text: error.message || "Error al generar código de invitación" })
    } finally {
      setIsGenerating(false)
    }
  }

  const copyToClipboard = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code)
      setCopiedCode(code)
      setTimeout(() => setCopiedCode(null), 2000)
    } catch (error) {
      console.error("[v0] Error copying to clipboard:", error)
    }
  }

  const deactivateCode = async (codeId: string) => {
    try {
      const supabase = createClient()
      const { error } = await supabase.from("invitation_codes").update({ is_active: false }).eq("id", codeId)

      if (error) throw error

      setMessage({ type: "success", text: "Código desactivado correctamente" })
      await loadInvitationCodes()
    } catch (error: any) {
      console.error("[v0] Error deactivating code:", error)
      setMessage({ type: "error", text: "Error al desactivar el código" })
    }
  }

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) {
      console.log("[v0] No file selected")
      return
    }

    console.log("[v0] File selected:", { name: file.name, type: file.type, size: file.size })

    if (!file.type.startsWith("image/")) {
      setMessage({ type: "error", text: "Por favor selecciona una imagen válida (JPG, PNG, SVG, etc.)" })
      return
    }

    if (file.size > 2 * 1024 * 1024) {
      setMessage({ type: "error", text: "La imagen debe ser menor a 2MB" })
      return
    }

    setIsUploading(true)
    setMessage(null)

    try {
      const supabase = createClient()

      // Verificar que el usuario esté autenticado
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) {
        throw new Error("Usuario no autenticado")
      }

      // Obtener company_id
      const { data: profile } = await supabase.from("profiles").select("company_id").eq("id", user.id).single()
      if (!profile?.company_id) {
        throw new Error("No se encontró la empresa del usuario")
      }

      const fileExt = file.name.split(".").pop() || "png"
      const fileName = `logo-${profile.company_id}-${Date.now()}.${fileExt}`
      const filePath = `company-logos/${fileName}`

      console.log("[v0] Attempting to upload to:", filePath)

      // Intentar subir al bucket "logos"
      let uploadError: any = null
      let uploadData: any = null
      let publicUrl: string | null = null

      try {
        const uploadResult = await supabase.storage.from("logos").upload(filePath, file, {
          cacheControl: "3600",
          upsert: true, // Cambiar a true para permitir sobrescribir
        })

        uploadError = uploadResult.error
        uploadData = uploadResult.data

        if (uploadError) {
          console.error("[v0] Storage upload error:", uploadError)
          
          // Si el error es que el bucket no existe, intentar con base64
          if (uploadError.message?.includes("Bucket not found") || uploadError.message?.includes("not found")) {
            console.log("[v0] Bucket not found, using base64 fallback")
            throw new Error("BUCKET_NOT_FOUND")
          }
          
          throw new Error(`Error al subir: ${uploadError.message}`)
        }

        const urlResult = supabase.storage.from("logos").getPublicUrl(filePath)
        publicUrl = urlResult.data.publicUrl
        console.log("[v0] Upload successful, public URL:", publicUrl)
      } catch (storageError: any) {
        // Si el bucket no existe, usar base64 como alternativa
        if (storageError.message === "BUCKET_NOT_FOUND" || storageError.message?.includes("Bucket not found")) {
          console.log("[v0] Using base64 fallback")
          
          // Convertir a base64
          const reader = new FileReader()
          const base64Promise = new Promise<string>((resolve, reject) => {
            reader.onload = () => {
              const result = reader.result as string
              resolve(result)
            }
            reader.onerror = reject
            reader.readAsDataURL(file)
          })

          const base64Url = await base64Promise
          publicUrl = base64Url
          console.log("[v0] Base64 conversion successful")
        } else {
          throw storageError
        }
      }

      if (!publicUrl) {
        throw new Error("No se pudo obtener la URL del logo")
      }

      setLogoUrl(publicUrl)
      setUrlInput(publicUrl)
      setMessage({ type: "success", text: "Logo subido correctamente" })
    } catch (error: any) {
      console.error("[v0] Error uploading logo:", error)
      const errorMessage = error.message || "Error desconocido"
      
      let userMessage = "Error al subir el logo. "
      if (errorMessage.includes("Bucket not found") || errorMessage.includes("not found")) {
        userMessage += "El bucket de almacenamiento no está configurado. Usa la pestaña 'URL' para pegar un enlace de imagen."
      } else if (errorMessage.includes("permission") || errorMessage.includes("Permission")) {
        userMessage += "No tienes permisos para subir archivos. Contacta al administrador."
      } else {
        userMessage += "Usa la pestaña 'URL' para pegar un enlace de imagen en su lugar."
      }
      
      setMessage({
        type: "error",
        text: userMessage,
      })
    } finally {
      setIsUploading(false)
      // Limpiar el input para permitir seleccionar el mismo archivo de nuevo
      if (e.target) {
        e.target.value = ""
      }
    }
  }

  const handleUseUrl = () => {
    if (!urlInput.trim()) {
      setMessage({ type: "error", text: "Por favor ingresa una URL válida" })
      return
    }
    setLogoUrl(urlInput)
    setMessage({ type: "success", text: "URL del logo actualizada" })
  }

  const handleSave = async () => {
    setIsSaving(true)
    setMessage(null)

    try {
      const supabase = createClient()

      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) throw new Error("Usuario no autenticado")

      const { data: profile } = await supabase.from("profiles").select("company_id").eq("id", user.id).single()

      if (!profile?.company_id) throw new Error("No se encontró la empresa del usuario")

      const { error } = await supabase
        .from("companies")
        .update({
          company_name: companyName,
          logo_url: logoUrl || null,
        })
        .eq("id", profile.company_id)

      if (error) throw error

      setMessage({ type: "success", text: "Configuración guardada correctamente" })

      setTimeout(() => {
        window.location.reload()
      }, 1000)
    } catch (error) {
      console.error("Error saving settings:", error)
      setMessage({ type: "error", text: "Error al guardar la configuración" })
    } finally {
      setIsSaving(false)
    }
  }

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString("es-ES", {
      year: "numeric",
      month: "short",
      day: "numeric",
    })
  }

  const isExpired = (dateString: string) => {
    return new Date(dateString) < new Date()
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Building2 className="h-5 w-5" />
            Configuración de Empresa
          </CardTitle>
          <CardDescription>Personaliza el nombre y logo de tu empresa</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Company Name */}
          <div className="space-y-2">
            <Label htmlFor="company-name">Nombre de la Empresa</Label>
            <Input
              id="company-name"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="Mi Empresa S.L."
            />
          </div>

          {/* Logo Upload/URL */}
          <div className="space-y-2">
            <Label>Logo de la Empresa</Label>

            {logoUrl && (
              <div className="relative h-32 w-32 overflow-hidden rounded-lg border bg-muted mb-4">
                <Image
                  src={logoUrl || "/placeholder.svg"}
                  alt="Logo de la empresa"
                  fill
                  className="object-contain p-2"
                />
              </div>
            )}

            <Tabs defaultValue="url" className="w-full">
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="url">
                  <Link className="mr-2 h-4 w-4" />
                  URL
                </TabsTrigger>
                <TabsTrigger value="upload">
                  <Upload className="mr-2 h-4 w-4" />
                  Subir Archivo
                </TabsTrigger>
              </TabsList>

              <TabsContent value="url" className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="logo-url">URL del Logo</Label>
                  <div className="flex gap-2">
                    <Input
                      id="logo-url"
                      type="url"
                      value={urlInput}
                      onChange={(e) => setUrlInput(e.target.value)}
                      placeholder="https://ejemplo.com/logo.png"
                    />
                    <Button type="button" onClick={handleUseUrl} variant="secondary">
                      Usar URL
                    </Button>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Pega la URL de tu logo desde cualquier servicio de hosting de imágenes
                  </p>
                </div>
              </TabsContent>

              <TabsContent value="upload" className="space-y-4">
                <div className="flex flex-col gap-4">
                  <div className="flex items-center gap-2">
                    <Input
                      id="logo-upload"
                      type="file"
                      accept="image/*"
                      onChange={handleLogoUpload}
                      disabled={isUploading}
                      className="hidden"
                      capture="environment"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      onClick={(e) => {
                        e.preventDefault()
                        const input = document.getElementById("logo-upload") as HTMLInputElement
                        if (input) {
                          input.click()
                        }
                      }}
                      disabled={isUploading}
                    >
                      {isUploading ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Subiendo...
                        </>
                      ) : (
                        <>
                          <Upload className="mr-2 h-4 w-4" />
                          {logoUrl ? "Cambiar Logo" : "Subir Logo"}
                        </>
                      )}
                    </Button>
                    {logoUrl && (
                      <Button
                        type="button"
                        variant="ghost"
                        onClick={() => {
                          setLogoUrl("")
                          setUrlInput("")
                        }}
                      >
                        Eliminar
                      </Button>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Formatos: JPG, PNG, SVG. Tamaño máximo: 2MB
                    <br />
                    Requiere crear el bucket "logos" en Supabase Storage
                  </p>
                </div>
              </TabsContent>
            </Tabs>
          </div>

          {/* Message */}
          {message && (
            <div
              className={`rounded-lg p-3 text-sm ${
                message.type === "success"
                  ? "bg-green-50 text-green-800 dark:bg-green-900/20 dark:text-green-400"
                  : "bg-red-50 text-red-800 dark:bg-red-900/20 dark:text-red-400"
              }`}
            >
              {message.text}
            </div>
          )}

          {/* Save Button */}
          <Button onClick={handleSave} disabled={isSaving || isUploading} className="w-full">
            {isSaving ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Guardando...
              </>
            ) : (
              "Guardar Cambios"
            )}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <UserPlus className="h-5 w-5" />
            Códigos de Invitación
          </CardTitle>
          <CardDescription>Genera códigos para que los empleados se unan a tu empresa</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Generate New Code */}
          <div className="space-y-4 rounded-lg border p-4">
            <h3 className="font-semibold">Generar Nuevo Código</h3>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="max-uses">Usos Máximos</Label>
                <Input
                  id="max-uses"
                  type="number"
                  min="1"
                  max="100"
                  value={newCodeMaxUses}
                  onChange={(e) => setNewCodeMaxUses(Number.parseInt(e.target.value))}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="expiry-days">Días de Validez</Label>
                <Input
                  id="expiry-days"
                  type="number"
                  min="1"
                  max="365"
                  value={newCodeExpiryDays}
                  onChange={(e) => setNewCodeExpiryDays(Number.parseInt(e.target.value))}
                />
              </div>
            </div>
            <Button onClick={generateInvitationCode} disabled={isGenerating} className="w-full">
              {isGenerating ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Generando...
                </>
              ) : (
                <>
                  <UserPlus className="mr-2 h-4 w-4" />
                  Generar Código
                </>
              )}
            </Button>
          </div>

          {/* Invitation Codes Table */}
          <div className="space-y-2">
            <h3 className="font-semibold">Códigos Activos</h3>
            {isLoadingCodes ? (
              <div className="flex items-center justify-center p-8">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              </div>
            ) : invitationCodes.length === 0 ? (
              <div className="rounded-lg border-2 border-dashed p-8 text-center">
                <UserPlus className="mx-auto h-12 w-12 text-muted-foreground" />
                <h3 className="mt-4 font-semibold">No hay códigos de invitación</h3>
                <p className="mt-2 text-sm text-muted-foreground">Genera tu primer código para invitar empleados</p>
              </div>
            ) : (
              <div className="rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Código</TableHead>
                      <TableHead>Estado</TableHead>
                      <TableHead>Usos</TableHead>
                      <TableHead>Expira</TableHead>
                      <TableHead>Acciones</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {invitationCodes.map((code) => (
                      <TableRow key={code.id}>
                        <TableCell className="font-mono font-semibold">{code.code}</TableCell>
                        <TableCell>
                          {!code.is_active ? (
                            <Badge variant="secondary">Inactivo</Badge>
                          ) : isExpired(code.expires_at) ? (
                            <Badge variant="destructive">Expirado</Badge>
                          ) : code.uses_count >= code.max_uses ? (
                            <Badge variant="secondary">Agotado</Badge>
                          ) : (
                            <Badge variant="default" className="bg-green-600">
                              Activo
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell>
                          {code.uses_count} / {code.max_uses}
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">{formatDate(code.expires_at)}</TableCell>
                        <TableCell>
                          <div className="flex gap-2">
                            <Button variant="outline" size="sm" onClick={() => copyToClipboard(code.code)}>
                              {copiedCode === code.code ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                            </Button>
                            {code.is_active && (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => deactivateCode(code.id)}
                                className="text-destructive hover:bg-destructive/10"
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
