"use client"

import { useEffect, useState } from "react"
import { createClient } from "@/lib/supabase/client"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Label } from "@/components/ui/label"
import { CheckCircle, XCircle, DollarSign, CalendarIcon, Loader2 } from "lucide-react"
import { Alert, AlertDescription } from "@/components/ui/alert"

interface OvertimeRecord {
  id: string
  date: string
  user_id: string
  regular_hours: number
  overtime_hours: number
  daytime_overtime: number
  nighttime_overtime: number
  overtime_type: string
  reason: string | null
  status: string
  compensation_type: string | null
  compensation_rate: number
  profiles: {
    full_name: string
    email: string
  }
}

interface OvertimeManagementTabProps {
  companyId: string
  adminId: string
}

export function OvertimeManagementTab({ companyId, adminId }: OvertimeManagementTabProps) {
  const supabase = createClient()
  const [loading, setLoading] = useState(true)
  const [overtimeRecords, setOvertimeRecords] = useState<OvertimeRecord[]>([])
  const [pendingRecords, setPendingRecords] = useState<OvertimeRecord[]>([])
  const [approvedRecords, setApprovedRecords] = useState<OvertimeRecord[]>([])
  const [processing, setProcessing] = useState<string | null>(null)
  const [policy, setPolicy] = useState<any>(null)

  useEffect(() => {
    loadData()
  }, [companyId])

  const loadData = async () => {
    try {
      setLoading(true)

      // Cargar política de horas extras
      const { data: policyData } = await supabase
        .from("overtime_policies")
        .select("*")
        .eq("company_id", companyId)
        .single()

      setPolicy(policyData)

      // Cargar registros de horas extras sin la relación directa
      const { data: records, error } = await supabase
        .from("overtime_records")
        .select("*")
        .eq("company_id", companyId)
        .order("date", { ascending: false })

      if (error) throw error

      // Obtener información de los usuarios desde profiles
      if (records && records.length > 0) {
        const userIds = [...new Set(records.map((r) => r.user_id))]
        const { data: profiles } = await supabase.from("profiles").select("id, full_name, email").in("id", userIds)

        // Combinar los datos
        const recordsWithProfiles = records.map((record) => ({
          ...record,
          profiles: profiles?.find((p) => p.id === record.user_id) || {
            full_name: "Usuario desconocido",
            email: "",
          },
        }))

        setOvertimeRecords(recordsWithProfiles as OvertimeRecord[])
        setPendingRecords(recordsWithProfiles.filter((r) => r.status === "pending") as OvertimeRecord[])
        setApprovedRecords(recordsWithProfiles.filter((r) => r.status === "approved") as OvertimeRecord[])
      } else {
        setOvertimeRecords([])
        setPendingRecords([])
        setApprovedRecords([])
      }
    } catch (error) {
      console.error("[v0] Error cargando datos de horas extras:", error)
    } finally {
      setLoading(false)
    }
  }

  const handleApprove = async (recordId: string, compensationType: string) => {
    try {
      setProcessing(recordId)

      const { error } = await supabase
        .from("overtime_records")
        .update({
          status: "approved",
          compensation_type: compensationType,
          approved_by: adminId,
          approved_at: new Date().toISOString(),
        })
        .eq("id", recordId)

      if (error) throw error

      await loadData()
    } catch (error) {
      console.error("[v0] Error aprobando horas extras:", error)
      alert("Error al aprobar las horas extras")
    } finally {
      setProcessing(null)
    }
  }

  const handleReject = async (recordId: string, reason: string) => {
    try {
      setProcessing(recordId)

      const { error } = await supabase
        .from("overtime_records")
        .update({
          status: "rejected",
          rejection_reason: reason,
          approved_by: adminId,
          approved_at: new Date().toISOString(),
        })
        .eq("id", recordId)

      if (error) throw error

      await loadData()
    } catch (error) {
      console.error("[v0] Error rechazando horas extras:", error)
      alert("Error al rechazar las horas extras")
    } finally {
      setProcessing(null)
    }
  }

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString("es-ES", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    })
  }

  const formatHours = (hours: number) => {
    const h = Math.floor(hours)
    const m = Math.round((hours - h) * 60)
    return `${h}h ${m}m`
  }

  const calculateCompensation = (record: OvertimeRecord) => {
    const daytimeValue = record.daytime_overtime * (policy?.daytime_overtime_rate || 1.5)
    const nighttimeValue = record.nighttime_overtime * (policy?.nighttime_overtime_rate || 1.75)
    return daytimeValue + nighttimeValue
  }

  const totalPendingHours = pendingRecords.reduce((sum, r) => sum + r.overtime_hours, 0)
  const totalApprovedHours = approvedRecords.reduce((sum, r) => sum + r.overtime_hours, 0)

  if (loading) {
    return (
      <Card>
        <CardContent className="p-6 flex items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-6">
      {!policy && (
        <Alert>
          <AlertDescription>
            No hay política de horas extras configurada. Las horas extras se detectarán automáticamente pero no se
            aplicarán tasas de compensación.
          </AlertDescription>
        </Alert>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="pb-3">
            <CardDescription>Pendientes de Aprobación</CardDescription>
            <CardTitle className="text-3xl flex items-center gap-2">
              {formatHours(totalPendingHours)}
              <Badge variant="outline" className="text-sm">
                {pendingRecords.length}
              </Badge>
            </CardTitle>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardDescription>Aprobadas Este Mes</CardDescription>
            <CardTitle className="text-3xl text-green-600">{formatHours(totalApprovedHours)}</CardTitle>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardDescription>Valor Compensatorio</CardDescription>
            <CardTitle className="text-3xl text-blue-600">
              {formatHours(approvedRecords.reduce((sum, r) => sum + calculateCompensation(r), 0))}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Tabs defaultValue="pending">
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="pending">Pendientes ({pendingRecords.length})</TabsTrigger>
          <TabsTrigger value="approved">Aprobadas ({approvedRecords.length})</TabsTrigger>
          <TabsTrigger value="all">Todas ({overtimeRecords.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="pending" className="space-y-4 mt-4">
          {pendingRecords.length === 0 ? (
            <Card>
              <CardContent className="p-6 text-center text-muted-foreground">
                No hay horas extras pendientes de aprobación
              </CardContent>
            </Card>
          ) : (
            pendingRecords.map((record) => (
              <Card key={record.id}>
                <CardContent className="p-6">
                  <div className="space-y-4">
                    <div className="flex items-start justify-between">
                      <div>
                        <h3 className="font-semibold text-lg">{record.profiles.full_name}</h3>
                        <p className="text-sm text-muted-foreground">{record.profiles.email}</p>
                        <p className="text-sm text-muted-foreground mt-1">{formatDate(record.date)}</p>
                      </div>
                      <Badge variant="outline" className="bg-yellow-50 text-yellow-800 border-yellow-200">
                        Pendiente
                      </Badge>
                    </div>

                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 p-4 bg-muted/50 rounded-lg">
                      <div>
                        <p className="text-xs text-muted-foreground">Horas Regulares</p>
                        <p className="text-lg font-semibold">{formatHours(record.regular_hours)}</p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">Horas Extras Total</p>
                        <p className="text-lg font-semibold text-orange-600">{formatHours(record.overtime_hours)}</p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">Diurnas</p>
                        <p className="text-lg font-semibold text-blue-600">{formatHours(record.daytime_overtime)}</p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">Nocturnas</p>
                        <p className="text-lg font-semibold text-purple-600">
                          {formatHours(record.nighttime_overtime)}
                        </p>
                      </div>
                    </div>

                    {record.reason && (
                      <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg">
                        <p className="text-sm font-medium text-blue-900">Motivo:</p>
                        <p className="text-sm text-blue-700">{record.reason}</p>
                      </div>
                    )}

                    <div className="space-y-3">
                      <Label>Tipo de Compensación</Label>
                      <Select
                        defaultValue="payment"
                        onValueChange={(value) => {
                          const selectElement = document.getElementById(`comp-${record.id}`) as HTMLSelectElement
                          if (selectElement) selectElement.value = value
                        }}
                      >
                        <SelectTrigger id={`comp-${record.id}`}>
                          <SelectValue placeholder="Seleccionar compensación" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="payment">Pago en Nómina</SelectItem>
                          <SelectItem value="time_off">Descanso Compensatorio</SelectItem>
                        </SelectContent>
                      </Select>

                      <div className="flex gap-2">
                        <Button
                          onClick={() => {
                            const selectElement = document.getElementById(`comp-${record.id}`) as HTMLSelectElement
                            const compensationType = selectElement?.value || "payment"
                            handleApprove(record.id, compensationType)
                          }}
                          disabled={processing === record.id}
                          className="flex-1"
                        >
                          <CheckCircle className="mr-2 h-4 w-4" />
                          Aprobar
                        </Button>
                        <Button
                          variant="outline"
                          onClick={() => {
                            const reason = prompt("Razón del rechazo:")
                            if (reason) handleReject(record.id, reason)
                          }}
                          disabled={processing === record.id}
                          className="flex-1"
                        >
                          <XCircle className="mr-2 h-4 w-4" />
                          Rechazar
                        </Button>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>

        <TabsContent value="approved" className="space-y-4 mt-4">
          {approvedRecords.length === 0 ? (
            <Card>
              <CardContent className="p-6 text-center text-muted-foreground">No hay horas extras aprobadas</CardContent>
            </Card>
          ) : (
            approvedRecords.map((record) => (
              <Card key={record.id}>
                <CardContent className="p-6">
                  <div className="space-y-4">
                    <div className="flex items-start justify-between">
                      <div>
                        <h3 className="font-semibold text-lg">{record.profiles.full_name}</h3>
                        <p className="text-sm text-muted-foreground">{formatDate(record.date)}</p>
                      </div>
                      <div className="flex flex-col items-end gap-2">
                        <Badge variant="outline" className="bg-green-50 text-green-800 border-green-200">
                          Aprobada
                        </Badge>
                        {record.compensation_type && (
                          <Badge variant="secondary" className="text-xs">
                            {record.compensation_type === "payment" ? (
                              <>
                                <DollarSign className="h-3 w-3 mr-1" />
                                Pago
                              </>
                            ) : (
                              <>
                                <CalendarIcon className="h-3 w-3 mr-1" />
                                Descanso
                              </>
                            )}
                          </Badge>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 p-4 bg-muted/50 rounded-lg">
                      <div>
                        <p className="text-xs text-muted-foreground">Horas Extras</p>
                        <p className="text-lg font-semibold text-orange-600">{formatHours(record.overtime_hours)}</p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">Diurnas</p>
                        <p className="text-lg font-semibold">{formatHours(record.daytime_overtime)}</p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">Nocturnas</p>
                        <p className="text-lg font-semibold">{formatHours(record.nighttime_overtime)}</p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">Valor Compensatorio</p>
                        <p className="text-lg font-semibold text-green-600">
                          {formatHours(calculateCompensation(record))}
                        </p>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>

        <TabsContent value="all" className="space-y-4 mt-4">
          {overtimeRecords.map((record) => (
            <Card key={record.id}>
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-semibold">{record.profiles.full_name}</p>
                    <p className="text-sm text-muted-foreground">{formatDate(record.date)}</p>
                  </div>
                  <div className="flex items-center gap-4">
                    <div className="text-right">
                      <p className="text-sm text-muted-foreground">Horas Extras</p>
                      <p className="font-semibold text-orange-600">{formatHours(record.overtime_hours)}</p>
                    </div>
                    <Badge
                      variant="outline"
                      className={
                        record.status === "approved"
                          ? "bg-green-50 text-green-800 border-green-200"
                          : record.status === "rejected"
                            ? "bg-red-50 text-red-800 border-red-200"
                            : "bg-yellow-50 text-yellow-800 border-yellow-200"
                      }
                    >
                      {record.status === "approved"
                        ? "Aprobada"
                        : record.status === "rejected"
                          ? "Rechazada"
                          : "Pendiente"}
                    </Badge>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </TabsContent>
      </Tabs>
    </div>
  )
}
