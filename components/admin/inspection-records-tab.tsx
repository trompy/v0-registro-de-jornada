"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import {
  Clipboard,
  Download,
  FileText,
  Users,
  Clock,
  MapPin,
  AlertCircle,
  CheckCircle,
  FileSpreadsheet,
} from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { useToast } from "@/hooks/use-toast"

interface InspectionRecordsTabProps {
  companyId: string
  adminId: string
}

interface InspectionData {
  timeRecords: any[]
  correctionRequests: any[]
  overtimeRecords: any[]
  employees: any[]
  workCenters: any[]
  companyInfo: any
}

export function InspectionRecordsTab({ companyId, adminId }: InspectionRecordsTabProps) {
  const supabase = createClient()
  const { toast } = useToast()
  const [data, setData] = useState<InspectionData>({
    timeRecords: [],
    correctionRequests: [],
    overtimeRecords: [],
    employees: [],
    workCenters: [],
    companyInfo: null,
  })
  const [loading, setLoading] = useState(true)
  const [dateFrom, setDateFrom] = useState("")
  const [dateTo, setDateTo] = useState("")
  const [selectedEmployee, setSelectedEmployee] = useState<string>("all")
  const [isExporting, setIsExporting] = useState(false)

  // Establecer rango de fechas por defecto (último mes)
  useEffect(() => {
    const today = new Date()
    const lastMonth = new Date(today)
    lastMonth.setMonth(lastMonth.getMonth() - 1)

    setDateFrom(lastMonth.toISOString().split("T")[0])
    setDateTo(today.toISOString().split("T")[0])
  }, [])

  useEffect(() => {
    if (dateFrom && dateTo) {
      loadInspectionData()
    }
  }, [companyId, dateFrom, dateTo, selectedEmployee])

  const loadInspectionData = async () => {
    setLoading(true)
    try {
      console.log("[v0] Cargando datos de inspección para:", companyId)

      // Obtener información de la empresa
      const { data: company } = await supabase.from("companies").select("*").eq("id", companyId).single()

      // Obtener empleados
      const { data: employees } = await supabase
        .from("profiles")
        .select("*")
        .eq("company_id", companyId)
        .eq("is_active", true)

      // Obtener centros de trabajo
      const { data: workCenters } = await supabase.from("work_centers").select("*").eq("company_id", companyId)

      // Construir query de time_records con filtros
      let timeRecordsQuery = supabase
        .from("time_records")
        .select("*")
        .eq("company_id", companyId)
        .gte("clock_in_time", `${dateFrom}T00:00:00`)
        .lte("clock_in_time", `${dateTo}T23:59:59`)
        .order("clock_in_time", { ascending: false })

      if (selectedEmployee !== "all") {
        timeRecordsQuery = timeRecordsQuery.eq("user_id", selectedEmployee)
      }

      const { data: timeRecords, error: timeError } = await timeRecordsQuery

      if (timeError) throw timeError

      // Obtener datos de los empleados para los registros
      const userIds = [...new Set(timeRecords?.map((r) => r.user_id) || [])]
      const { data: userProfiles } = await supabase.from("profiles").select("id, full_name, email").in("id", userIds)

      // Crear un mapa de perfiles y centros de trabajo
      const profilesMap = new Map(userProfiles?.map((p) => [p.id, p]) || [])
      const workCentersMap = new Map(workCenters?.map((wc) => [wc.id, wc]) || [])

      // Añadir información de perfil y centro de trabajo a los registros
      const enrichedTimeRecords =
        timeRecords?.map((record) => ({
          ...record,
          profiles: profilesMap.get(record.user_id),
          work_centers: record.work_center_id ? workCentersMap.get(record.work_center_id) : null,
        })) || []

      // Obtener solicitudes de corrección
      let correctionsQuery = supabase
        .from("time_record_correction_requests")
        .select("*")
        .eq("company_id", companyId)
        .gte("created_at", `${dateFrom}T00:00:00`)
        .lte("created_at", `${dateTo}T23:59:59`)
        .order("created_at", { ascending: false })

      if (selectedEmployee !== "all") {
        correctionsQuery = correctionsQuery.eq("user_id", selectedEmployee)
      }

      const { data: corrections } = await correctionsQuery

      // Enriquecer correcciones con perfiles
      const correctionUserIds = [...new Set(corrections?.map((c) => c.user_id) || [])]
      const { data: correctionProfiles } = await supabase
        .from("profiles")
        .select("id, full_name, email")
        .in("id", correctionUserIds)

      const correctionProfilesMap = new Map(correctionProfiles?.map((p) => [p.id, p]) || [])
      const enrichedCorrections =
        corrections?.map((c) => ({
          ...c,
          profiles: correctionProfilesMap.get(c.user_id),
        })) || []

      // Obtener registros de horas extras
      let overtimeQuery = supabase
        .from("overtime_records")
        .select("*")
        .eq("company_id", companyId)
        .gte("date", dateFrom)
        .lte("date", dateTo)
        .order("date", { ascending: false })

      if (selectedEmployee !== "all") {
        overtimeQuery = overtimeQuery.eq("user_id", selectedEmployee)
      }

      const { data: overtime } = await overtimeQuery

      // Enriquecer overtime con perfiles
      const overtimeUserIds = [...new Set(overtime?.map((o) => o.user_id) || [])]
      const { data: overtimeProfiles } = await supabase
        .from("profiles")
        .select("id, full_name, email")
        .in("id", overtimeUserIds)

      const overtimeProfilesMap = new Map(overtimeProfiles?.map((p) => [p.id, p]) || [])
      const enrichedOvertime =
        overtime?.map((o) => ({
          ...o,
          profiles: overtimeProfilesMap.get(o.user_id),
        })) || []

      setData({
        timeRecords: enrichedTimeRecords,
        correctionRequests: enrichedCorrections,
        overtimeRecords: enrichedOvertime,
        employees: employees || [],
        workCenters: workCenters || [],
        companyInfo: company,
      })

      console.log("[v0] Datos de inspección cargados:", {
        timeRecords: enrichedTimeRecords.length,
        corrections: enrichedCorrections.length,
        overtime: enrichedOvertime.length,
      })
    } catch (error) {
      console.error("[v0] Error cargando datos de inspección:", error)
      toast({
        title: "Error",
        description: "No se pudieron cargar los datos de inspección",
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }

  const handleExportInspectionReport = async () => {
    setIsExporting(true)
    try {
      const headers = [
        "Fecha",
        "Empleado",
        "Email",
        "Centro de Trabajo",
        "Tipo Turno",
        "Entrada Mañana",
        "Salida Mañana",
        "Entrada Tarde",
        "Salida Tarde",
        "Tiempo Pausa (min)",
        "Horas Trabajadas",
        "Dirección Entrada",
        "Dirección Salida",
        "GPS Consentimiento",
        "Horas Extras",
        "Estado",
      ]

      const rows = data.timeRecords.map((record) => {
        const clockIn = new Date(record.clock_in_time)
        const clockOut = record.clock_out_time ? new Date(record.clock_out_time) : null
        const afternoonIn = record.afternoon_clock_in_time ? new Date(record.afternoon_clock_in_time) : null
        const afternoonOut = record.afternoon_clock_out_time ? new Date(record.afternoon_clock_out_time) : null
        const hours = record.calculated_hours || record.total_hours || 0
        const isSplitShift = afternoonIn || afternoonOut

        return [
          clockIn.toLocaleDateString("es-ES"),
          record.profiles?.full_name || "N/A",
          record.profiles?.email || "N/A",
          record.work_centers?.name || "N/A",
          isSplitShift ? "Partido" : "Continuo",
          clockIn.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" }),
          clockOut
            ? clockOut.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })
            : isSplitShift
              ? "Pendiente"
              : "En curso",
          afternoonIn ? afternoonIn.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" }) : "-",
          afternoonOut
            ? afternoonOut.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })
            : isSplitShift
              ? "Pendiente"
              : "-",
          record.break_minutes || 0,
          `${Math.floor(hours)}h ${Math.round((hours % 1) * 60)}m`,
          record.clock_in_address || "No disponible",
          record.clock_out_address || (afternoonOut && record.afternoon_clock_out_address) || "No disponible",
          record.geolocation_consent_given ? "Sí" : "No",
          data.overtimeRecords.find((o) => o.time_record_id === record.id)?.overtime_hours || 0,
          clockOut && (!isSplitShift || afternoonOut) ? "Completo" : "En curso",
        ]
      })

      const csvContent = [headers, ...rows].map((row) => row.map((cell) => `"${cell}"`).join(",")).join("\n")

      const blob = new Blob(["\ufeff" + csvContent], { type: "text/csv;charset=utf-8;" })
      const link = document.createElement("a")
      const url = URL.createObjectURL(blob)

      const fileName = `informe_inspeccion_trabajo_${data.companyInfo?.company_name || "empresa"}_${dateFrom}_${dateTo}.csv`

      link.setAttribute("href", url)
      link.setAttribute("download", fileName)
      link.style.visibility = "hidden"
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)

      toast({
        title: "Informe generado",
        description: `Se ha descargado el informe de inspección: ${fileName}`,
      })
    } catch (error) {
      console.error("[v0] Error generando informe:", error)
      toast({
        title: "Error",
        description: "No se pudo generar el informe de inspección",
        variant: "destructive",
      })
    } finally {
      setIsExporting(false)
    }
  }

  const handleExportCompleteReport = async () => {
    setIsExporting(true)
    try {
      // Generar informe completo incluyendo correcciones y horas extras
      const sections = [
        // Sección 1: Información de la empresa
        ["=== INFORMACIÓN DE LA EMPRESA ==="],
        [`Nombre: ${data.companyInfo?.company_name || "N/A"}`],
        [`CIF: ${data.companyInfo?.company_cif || "N/A"}`],
        [`Fecha del informe: ${new Date().toLocaleDateString("es-ES")}`],
        [`Período: ${dateFrom} a ${dateTo}`],
        [""],

        // Sección 2: Registros de jornada con turnos partidos
        ["=== REGISTROS DE JORNADA ==="],
        [
          "Fecha",
          "Empleado",
          "Centro",
          "Tipo",
          "Entrada Mañana",
          "Salida Mañana",
          "Entrada Tarde",
          "Salida Tarde",
          "Pausa (min)",
          "Horas",
          "GPS",
        ],
        ...data.timeRecords.map((r) => {
          const clockIn = new Date(r.clock_in_time)
          const clockOut = r.clock_out_time ? new Date(r.clock_out_time) : null
          const afternoonIn = r.afternoon_clock_in_time ? new Date(r.afternoon_clock_in_time) : null
          const afternoonOut = r.afternoon_clock_out_time ? new Date(r.afternoon_clock_out_time) : null
          const hours = r.calculated_hours || r.total_hours || 0
          const isSplitShift = afternoonIn || afternoonOut

          return [
            clockIn.toLocaleDateString("es-ES"),
            r.profiles?.full_name || "N/A",
            r.work_centers?.name || "N/A",
            isSplitShift ? "Partido" : "Continuo",
            clockIn.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" }),
            clockOut
              ? clockOut.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })
              : isSplitShift
                ? "Pendiente"
                : "En curso",
            afternoonIn ? afternoonIn.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" }) : "-",
            afternoonOut
              ? afternoonOut.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })
              : isSplitShift
                ? "Pendiente"
                : "-",
            r.break_minutes || 0,
            `${Math.floor(hours)}h ${Math.round((hours % 1) * 60)}m`,
            r.geolocation_consent_given ? "Sí" : "No",
          ]
        }),
        [""],

        // Sección 3: Correcciones de registros
        ["=== SOLICITUDES DE CORRECCIÓN ==="],
        ["Fecha", "Empleado", "Tipo", "Motivo", "Estado"],
        ...data.correctionRequests.map((c) => [
          new Date(c.created_at).toLocaleDateString("es-ES"),
          c.profiles?.full_name || "N/A",
          c.correction_type || "N/A",
          c.reason || "N/A",
          c.status === "approved" ? "Aprobada" : c.status === "rejected" ? "Rechazada" : "Pendiente",
        ]),
        [""],

        // Sección 4: Horas extraordinarias
        ["=== HORAS EXTRAORDINARIAS ==="],
        ["Fecha", "Empleado", "Horas Regulares", "Horas Extras", "Extras Diurnas", "Extras Nocturnas", "Estado"],
        ...data.overtimeRecords.map((o) => [
          o.date,
          o.profiles?.full_name || "N/A",
          o.regular_hours?.toString() || "0",
          o.overtime_hours?.toString() || "0",
          o.daytime_overtime?.toString() || "0",
          o.nighttime_overtime?.toString() || "0",
          o.status === "approved" ? "Aprobada" : o.status === "rejected" ? "Rechazada" : "Pendiente",
        ]),
        [""],

        // Sección 5: Resumen
        ["=== RESUMEN ESTADÍSTICO ==="],
        [`Total de empleados: ${data.employees.length}`],
        [`Total de registros de jornada: ${data.timeRecords.length}`],
        [`Registros con GPS: ${data.timeRecords.filter((r) => r.geolocation_consent_given).length}`],
        [`Solicitudes de corrección: ${data.correctionRequests.length}`],
        [`Registros de horas extras: ${data.overtimeRecords.length}`],
        [
          `Total horas extras: ${data.overtimeRecords.reduce((sum, o) => sum + (o.overtime_hours || 0), 0).toFixed(2)}h`,
        ],
      ]

      const csvContent = sections.map((row) => row.map((cell) => `"${cell}"`).join(",")).join("\n")

      const blob = new Blob(["\ufeff" + csvContent], { type: "text/csv;charset=utf-8;" })
      const link = document.createElement("a")
      const url = URL.createObjectURL(blob)

      const fileName = `informe_completo_inspeccion_${data.companyInfo?.company_name || "empresa"}_${dateFrom}_${dateTo}.csv`

      link.setAttribute("href", url)
      link.setAttribute("download", fileName)
      link.style.visibility = "hidden"
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)

      toast({
        title: "Informe completo generado",
        description: `Se ha descargado el informe completo: ${fileName}`,
      })
    } catch (error) {
      console.error("[v0] Error generando informe completo:", error)
      toast({
        title: "Error",
        description: "No se pudo generar el informe completo",
        variant: "destructive",
      })
    } finally {
      setIsExporting(false)
    }
  }

  const formatLocalDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString("es-ES", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    })
  }

  const formatLocalTime = (dateString: string) => {
    return new Date(dateString).toLocaleTimeString("es-ES", {
      hour: "2-digit",
      minute: "2-digit",
    })
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="text-center space-y-3">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
          <p className="text-muted-foreground">Cargando datos de inspección...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header con información legal */}
      <Card className="border-blue-200 bg-blue-50/50">
        <CardHeader>
          <div className="flex items-start gap-3">
            <div className="p-2 bg-blue-100 rounded-lg">
              <Clipboard className="h-6 w-6 text-blue-600" />
            </div>
            <div className="flex-1">
              <CardTitle className="text-xl text-blue-900">Registros para Inspección de Trabajo</CardTitle>
              <CardDescription className="text-blue-700 mt-2">
                Documentación completa conforme al Real Decreto 1561/1995 y la Ley de Infracciones y Sanciones del Orden
                Social (LISOS). Este informe contiene todos los registros de jornada, correcciones y horas
                extraordinarias requeridos por ley.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
      </Card>

      {/* Filtros y controles de exportación */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-green-600" />
            Filtros y Exportación
          </CardTitle>
          <CardDescription>Selecciona el período y empleado para generar informes</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 md:grid-cols-4">
            <div className="space-y-2">
              <Label htmlFor="employee-filter">Empleado</Label>
              <select
                id="employee-filter"
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                value={selectedEmployee}
                onChange={(e) => setSelectedEmployee(e.target.value)}
              >
                <option value="all">Todos los empleados</option>
                {data.employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.full_name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="date-from">Fecha desde</Label>
              <Input id="date-from" type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="date-to">Fecha hasta</Label>
              <Input id="date-to" type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Exportar</Label>
              <div className="flex gap-2">
                <Button
                  onClick={handleExportInspectionReport}
                  disabled={isExporting || data.timeRecords.length === 0}
                  className="flex-1 bg-green-600 hover:bg-green-700"
                >
                  <FileSpreadsheet className="mr-2 h-4 w-4" />
                  {isExporting ? "..." : "Básico"}
                </Button>
                <Button
                  onClick={handleExportCompleteReport}
                  disabled={isExporting || data.timeRecords.length === 0}
                  variant="outline"
                  className="flex-1 bg-transparent"
                >
                  <Download className="mr-2 h-4 w-4" />
                  {isExporting ? "..." : "Completo"}
                </Button>
              </div>
            </div>
          </div>

          <div className="mt-4 p-3 bg-amber-50 border border-amber-200 rounded-md">
            <div className="flex items-start gap-2">
              <AlertCircle className="h-5 w-5 text-amber-600 flex-shrink-0 mt-0.5" />
              <div className="text-sm text-amber-800">
                <p className="font-semibold mb-1">Nota legal importante:</p>
                <p>
                  Los informes generados cumplen con los requisitos legales españoles. El informe{" "}
                  <strong>Básico</strong> contiene los registros de jornada. El informe <strong>Completo</strong>{" "}
                  incluye correcciones, horas extras y resumen estadístico.
                </p>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Estadísticas generales */}
      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardContent className="p-6">
            <div className="flex items-center gap-3">
              <Users className="h-8 w-8 text-blue-500" />
              <div>
                <p className="text-2xl font-bold">{data.employees.length}</p>
                <p className="text-sm text-muted-foreground">Empleados</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center gap-3">
              <Clock className="h-8 w-8 text-green-500" />
              <div>
                <p className="text-2xl font-bold">{data.timeRecords.length}</p>
                <p className="text-sm text-muted-foreground">Registros de Jornada</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center gap-3">
              <FileText className="h-8 w-8 text-orange-500" />
              <div>
                <p className="text-2xl font-bold">{data.correctionRequests.length}</p>
                <p className="text-sm text-muted-foreground">Correcciones</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center gap-3">
              <AlertCircle className="h-8 w-8 text-purple-500" />
              <div>
                <p className="text-2xl font-bold">{data.overtimeRecords.length}</p>
                <p className="text-sm text-muted-foreground">Horas Extras</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Vista previa de registros de jornada */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Clock className="h-5 w-5 text-blue-600" />
            Vista Previa de Registros ({data.timeRecords.length})
          </CardTitle>
          <CardDescription>Primeros registros del período seleccionado</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {data.timeRecords.slice(0, 10).map((record) => {
              const clockIn = new Date(record.clock_in_time)
              const clockOut = record.clock_out_time ? new Date(record.clock_out_time) : null
              const afternoonIn = record.afternoon_clock_in_time ? new Date(record.afternoon_clock_in_time) : null
              const afternoonOut = record.afternoon_clock_out_time ? new Date(record.afternoon_clock_out_time) : null
              const hours = record.calculated_hours || record.total_hours || 0
              const isSplitShift = afternoonIn || afternoonOut

              return (
                <div key={record.id} className="p-4 border rounded-lg hover:bg-muted/50 transition-colors">
                  <div className="flex items-start justify-between">
                    <div className="space-y-2 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold">{record.profiles?.full_name || "Sin nombre"}</span>
                        <Badge variant="outline" className="text-xs">
                          {isSplitShift ? "Turno Partido" : "Turno Continuo"}
                        </Badge>
                      </div>
                      <div className="text-sm text-muted-foreground space-y-1">
                        <div className="flex items-center gap-2">
                          <MapPin className="h-3 w-3" />
                          {record.work_centers?.name || "Centro no especificado"}
                        </div>
                        <div className="flex items-center gap-4">
                          <span className="font-medium">Mañana:</span>
                          <span>
                            {formatLocalTime(record.clock_in_time)} -{" "}
                            {clockOut ? formatLocalTime(record.clock_out_time) : "En curso"}
                          </span>
                        </div>
                        {isSplitShift && (
                          <>
                            <div className="flex items-center gap-4">
                              <span className="font-medium">Tarde:</span>
                              <span>
                                {afternoonIn ? formatLocalTime(record.afternoon_clock_in_time) : "Pendiente"} -{" "}
                                {afternoonOut ? formatLocalTime(record.afternoon_clock_out_time) : "Pendiente"}
                              </span>
                            </div>
                            {record.break_minutes > 0 && (
                              <div className="flex items-center gap-2 text-amber-600">
                                <Clock className="h-3 w-3" />
                                <span>Pausa: {record.break_minutes} minutos</span>
                              </div>
                            )}
                          </>
                        )}
                        <div className="flex items-center gap-2">
                          <CheckCircle className="h-3 w-3 text-green-600" />
                          Total trabajado: {Math.floor(hours)}h {Math.round((hours % 1) * 60)}m
                        </div>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-medium">{formatLocalDate(record.clock_in_time)}</p>
                      {record.geolocation_consent_given && (
                        <Badge variant="secondary" className="mt-2 text-xs">
                          <MapPin className="h-3 w-3 mr-1" />
                          GPS
                        </Badge>
                      )}
                    </div>
                  </div>
                </div>
              )
            })}
            {data.timeRecords.length === 0 && (
              <div className="text-center py-8 text-muted-foreground">
                No hay registros de jornada en el período seleccionado
              </div>
            )}
            {data.timeRecords.length > 10 && (
              <p className="text-sm text-muted-foreground text-center pt-2">
                Mostrando 10 de {data.timeRecords.length} registros. Exporta el informe para ver todos.
              </p>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Información de cumplimiento legal */}
      <Card className="border-green-200 bg-green-50/50">
        <CardHeader>
          <div className="flex items-start gap-3">
            <CheckCircle className="h-6 w-6 text-green-600 flex-shrink-0" />
            <div>
              <CardTitle className="text-green-900">Cumplimiento Normativo</CardTitle>
              <CardDescription className="text-green-700 mt-2">
                Esta aplicación cumple con la normativa española sobre registro de jornada:
              </CardDescription>
              <ul className="mt-3 space-y-2 text-sm text-green-800">
                <li className="flex items-start gap-2">
                  <CheckCircle className="h-4 w-4 flex-shrink-0 mt-0.5" />
                  <span>
                    <strong>Real Decreto-ley 8/2019:</strong> Registro diario de jornada obligatorio
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle className="h-4 w-4 flex-shrink-0 mt-0.5" />
                  <span>
                    <strong>Conservación:</strong> Los registros se conservan durante 4 años
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle className="h-4 w-4 flex-shrink-0 mt-0.5" />
                  <span>
                    <strong>Accesibilidad:</strong> Disponible para trabajadores, representantes e Inspección de Trabajo
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle className="h-4 w-4 flex-shrink-0 mt-0.5" />
                  <span>
                    <strong>Trazabilidad:</strong> Registro de correcciones y modificaciones con auditoría completa
                  </span>
                </li>
              </ul>
            </div>
          </div>
        </CardHeader>
      </Card>
    </div>
  )
}
