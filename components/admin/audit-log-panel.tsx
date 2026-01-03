"use client"

import { useEffect, useState } from "react"
import { createClient } from "@/lib/supabase/client"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Shield, Clock, Users, FileEdit, DollarSign, Calendar, AlertTriangle, CheckCircle, Loader2 } from "lucide-react"

interface AuditLogPanelProps {
  companyId: string
}

export function AuditLogPanel({ companyId }: AuditLogPanelProps) {
  const supabase = createClient()
  const [loading, setLoading] = useState(true)
  const [dateFrom, setDateFrom] = useState("")
  const [dateTo, setDateTo] = useState("")

  const [stats, setStats] = useState({
    totalEmployees: 0,
    activeRecords: 0,
    pendingCorrections: 0,
    pendingOvertimeApprovals: 0,
    totalOvertimeHours: 0,
    lateArrivals: 0,
    earlyDepartures: 0,
  })

  const [recentActivities, setRecentActivities] = useState<any[]>([])

  useEffect(() => {
    loadAuditData()
  }, [companyId, dateFrom, dateTo])

  const loadAuditData = async () => {
    try {
      setLoading(true)

      // Stats básicos
      const { count: employeeCount } = await supabase
        .from("profiles")
        .select("*", { count: "exact", head: true })
        .eq("company_id", companyId)
        .eq("is_active", true)

      const { count: activeRecordCount } = await supabase
        .from("time_records")
        .select("*", { count: "exact", head: true })
        .eq("company_id", companyId)
        .is("clock_out_time", null)

      const { count: pendingCorrectionsCount } = await supabase
        .from("correction_requests")
        .select("*", { count: "exact", head: true })
        .eq("company_id", companyId)
        .eq("status", "pending")

      const { count: pendingOvertimeCount } = await supabase
        .from("overtime_records")
        .select("*", { count: "exact", head: true })
        .eq("company_id", companyId)
        .eq("status", "pending")

      // Calcular horas extras totales
      const { data: overtimeData } = await supabase
        .from("overtime_records")
        .select("overtime_hours")
        .eq("company_id", companyId)
        .eq("status", "approved")

      const totalOvertime = overtimeData?.reduce((sum, record) => sum + (record.overtime_hours || 0), 0) || 0

      setStats({
        totalEmployees: employeeCount || 0,
        activeRecords: activeRecordCount || 0,
        pendingCorrections: pendingCorrectionsCount || 0,
        pendingOvertimeApprovals: pendingOvertimeCount || 0,
        totalOvertimeHours: totalOvertime,
        lateArrivals: 0,
        earlyDepartures: 0,
      })

      const startDate = dateFrom
        ? new Date(dateFrom)
        : (() => {
            const date = new Date()
            date.setMonth(date.getMonth() - 1)
            return date
          })()

      const endDate = dateTo ? new Date(dateTo) : new Date()
      endDate.setHours(23, 59, 59, 999) // Incluir todo el día final

      console.log("[v0] Cargando actividad reciente desde:", startDate.toISOString(), "hasta:", endDate.toISOString())

      const activities = []

      // Correcciones recientes
      const correctionsQuery = supabase
        .from("correction_requests")
        .select("*")
        .eq("company_id", companyId)
        .gte("created_at", startDate.toISOString())
        .lte("created_at", endDate.toISOString())
        .order("created_at", { ascending: false })
        .limit(20)

      const { data: corrections } = await correctionsQuery

      // Obtener perfiles de usuarios de correcciones
      const correctionUserIds = corrections?.map((c) => c.user_id).filter(Boolean) || []
      const { data: correctionProfiles } =
        correctionUserIds.length > 0
          ? await supabase.from("profiles").select("id, full_name").in("id", correctionUserIds)
          : { data: [] }

      const correctionProfileMap = new Map(correctionProfiles?.map((p) => [p.id, p]) || [])

      corrections?.forEach((correction) => {
        const profile = correctionProfileMap.get(correction.user_id)
        activities.push({
          type: "correction",
          status: correction.status,
          user: profile?.full_name || "Usuario",
          date: correction.created_at,
          description: `Solicitud de corrección de fichaje`,
        })
      })

      // Horas extras recientes
      const overtimeQuery = supabase
        .from("overtime_records")
        .select("*")
        .eq("company_id", companyId)
        .gte("created_at", startDate.toISOString())
        .lte("created_at", endDate.toISOString())
        .order("created_at", { ascending: false })
        .limit(20)

      const { data: overtime } = await overtimeQuery

      // Obtener perfiles de usuarios de horas extras
      const overtimeUserIds = overtime?.map((o) => o.user_id).filter(Boolean) || []
      const { data: overtimeProfiles } =
        overtimeUserIds.length > 0
          ? await supabase.from("profiles").select("id, full_name").in("id", overtimeUserIds)
          : { data: [] }

      const overtimeProfileMap = new Map(overtimeProfiles?.map((p) => [p.id, p]) || [])

      overtime?.forEach((ot) => {
        const profile = overtimeProfileMap.get(ot.user_id)
        activities.push({
          type: "overtime",
          status: ot.status,
          user: profile?.full_name || "Usuario",
          date: ot.created_at,
          description: `${ot.overtime_hours.toFixed(1)}h extras trabajadas`,
        })
      })

      const timeRecordsQuery = supabase
        .from("time_records")
        .select("*")
        .eq("company_id", companyId)
        .gte("created_at", startDate.toISOString())
        .lte("created_at", endDate.toISOString())
        .order("created_at", { ascending: false })
        .limit(20)

      const { data: timeRecords } = await timeRecordsQuery

      // Obtener perfiles de usuarios de fichajes
      const timeRecordUserIds = timeRecords?.map((tr) => tr.user_id).filter(Boolean) || []
      const { data: timeRecordProfiles } =
        timeRecordUserIds.length > 0
          ? await supabase.from("profiles").select("id, full_name").in("id", timeRecordUserIds)
          : { data: [] }

      const timeRecordProfileMap = new Map(timeRecordProfiles?.map((p) => [p.id, p]) || [])

      timeRecords?.forEach((record) => {
        const profile = timeRecordProfileMap.get(record.user_id)
        const type = record.clock_out_time ? "clock_out" : "clock_in"
        const description = record.clock_out_time
          ? `Fichaje de salida ${new Date(record.clock_out_time).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })}`
          : `Fichaje de entrada ${new Date(record.clock_in_time).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })}`

        activities.push({
          type,
          status: "completed",
          user: profile?.full_name || "Usuario",
          date: record.clock_out_time || record.clock_in_time,
          description,
        })
      })

      console.log("[v0] Total actividades cargadas:", activities.length)

      // Ordenar por fecha
      activities.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())

      setRecentActivities(activities.slice(0, 30))
    } catch (error) {
      console.error("[v0] Error cargando datos de auditoría:", error)
    } finally {
      setLoading(false)
    }
  }

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString("es-ES", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    })
  }

  const formatHours = (hours: number) => {
    const h = Math.floor(hours)
    const m = Math.round((hours - h) * 60)
    return `${h}h ${m}m`
  }

  const getActivityIcon = (type: string) => {
    switch (type) {
      case "correction":
        return <FileEdit className="h-4 w-4" />
      case "overtime":
        return <DollarSign className="h-4 w-4" />
      case "vacation":
        return <Calendar className="h-4 w-4" />
      case "clock_in":
        return <Clock className="h-4 w-4 text-green-600" />
      case "clock_out":
        return <Clock className="h-4 w-4 text-blue-600" />
      default:
        return <Clock className="h-4 w-4" />
    }
  }

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "approved":
        return (
          <Badge variant="outline" className="bg-green-50 text-green-800 border-green-200">
            <CheckCircle className="h-3 w-3 mr-1" />
            Aprobada
          </Badge>
        )
      case "rejected":
        return (
          <Badge variant="outline" className="bg-red-50 text-red-800 border-red-200">
            <AlertTriangle className="h-3 w-3 mr-1" />
            Rechazada
          </Badge>
        )
      case "pending":
        return (
          <Badge variant="outline" className="bg-yellow-50 text-yellow-800 border-yellow-200">
            <Clock className="h-3 w-3 mr-1" />
            Pendiente
          </Badge>
        )
      case "completed":
        return (
          <Badge variant="outline" className="bg-blue-50 text-blue-800 border-blue-200">
            <CheckCircle className="h-3 w-3 mr-1" />
            Completado
          </Badge>
        )
      default:
        return <Badge variant="secondary">{status}</Badge>
    }
  }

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
      <Card className="bg-gradient-to-br from-blue-50 to-purple-50">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Shield className="h-6 w-6 text-blue-600" />
            Panel de Auditoría y Supervisión
          </CardTitle>
          <CardDescription>Vista completa de todas las operaciones del sistema</CardDescription>
        </CardHeader>
      </Card>

      {/* Estadísticas Generales */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Empleados Activos</p>
                <p className="text-2xl font-bold">{stats.totalEmployees}</p>
              </div>
              <Users className="h-8 w-8 text-blue-500" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Fichajes Activos</p>
                <p className="text-2xl font-bold text-orange-600">{stats.activeRecords}</p>
              </div>
              <Clock className="h-8 w-8 text-orange-500" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Correcciones Pendientes</p>
                <p className="text-2xl font-bold text-yellow-600">{stats.pendingCorrections}</p>
              </div>
              <FileEdit className="h-8 w-8 text-yellow-500" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">H. Extras Pendientes</p>
                <p className="text-2xl font-bold text-purple-600">{stats.pendingOvertimeApprovals}</p>
              </div>
              <DollarSign className="h-8 w-8 text-purple-500" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Horas Extraordinarias */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <DollarSign className="h-5 w-5 text-green-600" />
            Resumen de Horas Extraordinarias
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 border rounded-lg bg-green-50">
              <p className="text-sm text-muted-foreground">Total Horas Extras Aprobadas</p>
              <p className="text-3xl font-bold text-green-600">{formatHours(stats.totalOvertimeHours)}</p>
            </div>
            <div className="p-4 border rounded-lg bg-yellow-50">
              <p className="text-sm text-muted-foreground">Pendientes de Aprobación</p>
              <p className="text-3xl font-bold text-yellow-600">{stats.pendingOvertimeApprovals}</p>
            </div>
            <div className="p-4 border rounded-lg bg-blue-50">
              <p className="text-sm text-muted-foreground">Promedio Mensual</p>
              <p className="text-3xl font-bold text-blue-600">{formatHours(stats.totalOvertimeHours / 12)}</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Actividad Reciente */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Clock className="h-5 w-5 text-blue-600" />
                Actividad Reciente del Sistema
              </CardTitle>
              <CardDescription>Últimas acciones y operaciones</CardDescription>
            </div>
            <div className="flex gap-2">
              <div>
                <Label className="text-xs">Desde</Label>
                <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="h-8" />
              </div>
              <div>
                <Label className="text-xs">Hasta</Label>
                <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="h-8" />
              </div>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {recentActivities.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">No hay actividad reciente</div>
          ) : (
            <div className="space-y-3">
              {recentActivities.map((activity, index) => (
                <div key={index} className="flex items-start gap-3 p-3 border rounded-lg hover:bg-accent/50">
                  <div className="mt-1">{getActivityIcon(activity.type)}</div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="font-medium text-sm">{activity.user}</p>
                      {getStatusBadge(activity.status)}
                    </div>
                    <p className="text-sm text-muted-foreground">{activity.description}</p>
                    <p className="text-xs text-muted-foreground mt-1">{formatDate(activity.date)}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Alertas y Recomendaciones */}
      <Card className="border-orange-200 bg-orange-50/50">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-orange-900">
            <AlertTriangle className="h-5 w-5" />
            Alertas y Recomendaciones
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {stats.pendingCorrections > 0 && (
            <div className="flex items-start gap-2 p-3 bg-yellow-50 border border-yellow-200 rounded-lg">
              <AlertTriangle className="h-4 w-4 text-yellow-600 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-yellow-900">
                  Hay {stats.pendingCorrections} solicitudes de corrección pendientes
                </p>
                <p className="text-xs text-yellow-700">Revisa y procesa las correcciones pendientes</p>
              </div>
            </div>
          )}

          {stats.pendingOvertimeApprovals > 0 && (
            <div className="flex items-start gap-2 p-3 bg-purple-50 border border-purple-200 rounded-lg">
              <Clock className="h-4 w-4 text-purple-600 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-purple-900">
                  Hay {stats.pendingOvertimeApprovals} horas extras pendientes de aprobación
                </p>
                <p className="text-xs text-purple-700">Aprueba o rechaza las horas extraordinarias</p>
              </div>
            </div>
          )}

          {stats.pendingCorrections === 0 && stats.pendingOvertimeApprovals === 0 && (
            <div className="flex items-start gap-2 p-3 bg-green-50 border border-green-200 rounded-lg">
              <CheckCircle className="h-4 w-4 text-green-600 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-green-900">Todo al día</p>
                <p className="text-xs text-green-700">No hay solicitudes pendientes de revisión</p>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
