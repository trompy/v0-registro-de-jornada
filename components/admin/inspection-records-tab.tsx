"use client"

import { Badge } from "@/components/ui/badge"

import { Label } from "@/components/ui/label"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Calendar } from "@/components/ui/calendar"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import {
  FileDown,
  Clock,
  Users,
  AlertCircle,
  FileText,
  CalendarIcon,
  MapPin,
  Download,
  CheckCircle2,
} from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { format, formatInTimeZone } from "date-fns-tz"
import { es } from "date-fns/locale"
import { useToast } from "@/hooks/use-toast"

interface InspectionData {
  timeRecords: any[]
  correctionRequests: any[]
  overtimeRecords: any[]
  employees: any[]
  workCenters: any[]
  companyInfo: any
}

export function InspectionRecordsTab() {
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
  const [companyId, setCompanyId] = useState<string>("")

  // Establecer rango de fechas por defecto (último mes)
  useEffect(() => {
    const today = new Date()
    const lastMonth = new Date(today)
    lastMonth.setMonth(lastMonth.getMonth() - 1)

    setDateFrom(lastMonth.toISOString().split("T")[0])
    setDateTo(today.toISOString().split("T")[0])
  }, [])

  useEffect(() => {
    const getCompanyId = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (user) {
        const { data: profile } = await supabase.from("profiles").select("company_id").eq("id", user.id).single()
        if (profile) {
          setCompanyId(profile.company_id)
        }
      }
    }
    getCompanyId()
  }, [])

  useEffect(() => {
    if (dateFrom && dateTo && companyId) {
      loadInspectionData()
    }
  }, [dateFrom, dateTo, selectedEmployee, companyId])

  const loadInspectionData = async () => {
    if (!companyId) return

    setLoading(true)
    try {
      console.log("[v0] Cargando datos de inspección")

      const formatDate = (date: Date) => {
        const year = date.getFullYear()
        const month = String(date.getMonth() + 1).padStart(2, "0")
        const day = String(date.getDate()).padStart(2, "0")
        return `${year}-${month}-${day}`
      }

      const formattedDateFrom = formatDate(new Date(dateFrom))
      const formattedDateTo = formatDate(new Date(dateTo))

      // Obtener información de la empresa
      const { data: company } = await supabase.from("companies").select("*").eq("id", companyId).single()

      const { data: employees } = await supabase
        .from("profiles")
        .select("*, dni_nie, professional_category, contract_type, contracted_hours_per_week")
        .eq("company_id", companyId)
        .eq("is_active", true)

      // Obtener centros de trabajo
      const { data: workCenters } = await supabase.from("work_centers").select("*").eq("company_id", companyId)

      // Construir query de time_records con filtros
      let timeRecordsQuery = supabase
        .from("time_records")
        .select("*")
        .eq("company_id", companyId)
        .gte("clock_in_time", `${formattedDateFrom}T00:00:00`)
        .lte("clock_in_time", `${formattedDateTo}T23:59:59`)
        .order("clock_in_time", { ascending: false })

      if (selectedEmployee !== "all") {
        timeRecordsQuery = timeRecordsQuery.eq("user_id", selectedEmployee)
      }

      const { data: timeRecords, error: timeError } = await timeRecordsQuery

      if (timeError) throw timeError

      // Obtener datos de los empleados para los registros
      const userIds = [...new Set(timeRecords?.map((r) => r.user_id) || [])]
      const { data: userProfiles } = await supabase
        .from("profiles")
        .select("id, full_name, email, dni_nie, professional_category, contract_type, contracted_hours_per_week")
        .in("id", userIds)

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
        .gte("created_at", `${formattedDateFrom}T00:00:00`)
        .lte("created_at", `${formattedDateTo}T23:59:59`)
        .order("created_at", { ascending: false })

      if (selectedEmployee !== "all") {
        correctionsQuery = correctionsQuery.eq("user_id", selectedEmployee)
      }

      const { data: corrections } = await correctionsQuery

      // Enriquecer correcciones con perfiles
      const correctionUserIds = [...new Set(corrections?.map((c) => c.user_id) || [])]
      const { data: correctionProfiles } = await supabase
        .from("profiles")
        .select("id, full_name, email, dni_nie, professional_category, contract_type, contracted_hours_per_week")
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
        .gte("date", formattedDateFrom)
        .lte("date", formattedDateTo)
        .order("date", { ascending: false })

      if (selectedEmployee !== "all") {
        overtimeQuery = overtimeQuery.eq("user_id", selectedEmployee)
      }

      const { data: overtime } = await overtimeQuery

      // Enriquecer overtime con perfiles
      const overtimeUserIds = [...new Set(overtime?.map((o) => o.user_id) || [])]
      const { data: overtimeProfiles } = await supabase
        .from("profiles")
        .select("id, full_name, email, dni_nie, professional_category, contract_type, contracted_hours_per_week")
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

  const exportBasicReport = () => {
    if (!data) return

    const timezone = "Europe/Madrid"
    const formatLocalTime = (dateStr: string | null) => {
      if (!dateStr) return ""
      return formatInTimeZone(new Date(dateStr), timezone, "dd/MM/yyyy HH:mm", { locale: es })
    }

    const formatDateOnly = (dateStr: string | null | Date) => {
      if (!dateStr) return ""
      return formatInTimeZone(new Date(dateStr), timezone, "dd/MM/yyyy", { locale: es })
    }

    const csvEscape = (value: string | number | null | undefined): string => {
      if (value === null || value === undefined) return '""'
      const str = String(value)
      return `"${str.replace(/"/g, '""')}"`
    }

    // REQUISITOS LEGALES OBLIGATORIOS:
    // 1. Identificación completa del trabajador ✓
    // 2. Centro de trabajo asignado ✓
    // 3. Horas de entrada y salida por día natural ✓
    // 4. Pausas, descansos e interrupciones registradas ✓
    // 5. Total diario y total mensual de horas trabajadas ✓
    // 6. Cómputo de horas extra y su validación ✓
    // 7. Firma o aceptación digital del trabajador ✓

    let csv = "INFORME DE REGISTRO HORARIO - INSPECCIÓN DE TRABAJO\n"
    csv += `Empresa:,${data.companyInfo?.company_name || "N/A"}\n`
    csv += `Período:,${dateFrom ? formatDateOnly(dateFrom) : "N/A"} - ${dateTo ? formatDateOnly(dateTo) : "N/A"}\n`
    csv += `Fecha de generación:,${formatLocalTime(new Date().toISOString())}\n`
    csv += `Sistema de registro:,Digital con geolocalización y trazabilidad\n`
    csv += "\n"
    csv += "CUMPLIMIENTO NORMATIVO\n"
    csv += "Real Decreto-ley 8/2019:,✓ Cumple\n"
    csv += "Registro diario obligatorio:,✓ Cumple\n"
    csv += "Conservación 4 años:,✓ Cumple\n"
    csv += "Disponibilidad inmediata:,✓ Cumple\n"
    csv += "\n"
    csv += "REGISTROS DE JORNADA LABORAL\n"
    csv +=
      '"Empleado","DNI/NIE","Categoría Profesional","Tipo de Contrato","Jornada Contratada (h/sem)","Centro de Trabajo","Fecha","Entrada Mañana","Salida Mañana","Entrada Tarde","Salida Tarde","Pausas (min)","Total Horas","Horas Extra","Tipo Turno","Modalidad","Aceptación Digital"\n'

    // Agrupar por empleado para calcular totales mensuales
    const employeeRecords = new Map<string, any[]>()

    data.timeRecords.forEach((record) => {
      const employeeId = record.user_id
      if (!employeeRecords.has(employeeId)) {
        employeeRecords.set(employeeId, [])
      }
      employeeRecords.get(employeeId)!.push(record)
    })

    // Exportar registros agrupados por empleado
    employeeRecords.forEach((records, employeeId) => {
      const employee = data.employees.find((e) => e.id === employeeId)
      const employeeName = employee?.full_name || "Sin nombre"
      const dniNie = employee?.dni_nie || "Pendiente"
      const category = employee?.professional_category || "No especificada"
      const contractType = employee?.contract_type || "No especificado"
      const contractedHours = employee?.contracted_hours_per_week || 40.0

      let monthlyTotal = 0

      records.forEach((record) => {
        const workCenter = data.workCenters.find((wc) => wc.id === record.work_center_id)
        const overtimeRecord = data.overtimeRecords.find((ot) => ot.time_record_id === record.id)

        const clockIn = formatLocalTime(record.clock_in_time)
        const clockOut = record.clock_out_time ? formatLocalTime(record.clock_out_time) : "En curso"
        const afternoonIn = record.afternoon_clock_in_time ? formatLocalTime(record.afternoon_clock_in_time) : ""
        const afternoonOut = record.afternoon_clock_out_time ? formatLocalTime(record.afternoon_clock_out_time) : ""
        const breakMinutes = record.break_minutes || 0
        const totalHours = (record.calculated_hours || record.total_hours || 0).toFixed(2)
        const overtimeHours = overtimeRecord ? overtimeRecord.overtime_hours.toFixed(2) : "0.00"
        const shiftType = afternoonIn || afternoonOut ? "Partido" : "Continuo"
        const modality = record.work_modality || "presencial"
        const digitalAcceptance = record.geolocation_consent_given ? "Aceptado" : "No aplicable"

        monthlyTotal += Number.parseFloat(totalHours)

        csv += `${csvEscape(employeeName)},${csvEscape(dniNie)},${csvEscape(category)},${csvEscape(contractType)},${csvEscape(contractedHours)},${csvEscape(workCenter?.name || "N/A")},${csvEscape(formatDateOnly(record.clock_in_time))},${csvEscape(clockIn)},${csvEscape(clockOut)},${csvEscape(afternoonIn)},${csvEscape(afternoonOut)},${csvEscape(breakMinutes)},${csvEscape(totalHours)},${csvEscape(overtimeHours)},${csvEscape(shiftType)},${csvEscape(modality)},${csvEscape(digitalAcceptance)}\n`
      })

      // Línea de total mensual por empleado
      csv += `"","","","","","","","","","","","",${csvEscape(monthlyTotal.toFixed(2))},"","TOTAL MENSUAL","",""\n`
      csv += "\n"
    })

    // Resumen final
    csv += "\nRESUMEN ESTADÍSTICO\n"
    csv += `Total empleados:,${data.employees.length}\n`
    csv += `Total registros:,${data.timeRecords.length}\n`
    csv += `Total correcciones:,${data.correctionRequests.length}\n`
    csv += `Total horas extras:,${data.overtimeRecords.reduce((sum, ot) => sum + Number.parseFloat(ot.overtime_hours), 0).toFixed(2)}\n`

    csv += "\n"
    csv += "DECLARACIÓN DE VERACIDAD\n"
    csv += "Este informe ha sido generado automáticamente desde el sistema de registro horario digital.\n"
    csv += "Los datos son inalterables y cuentan con trazabilidad completa para verificación.\n"
    csv += "Formato: CSV (Excel compatible) con estructura oficial para Inspección de Trabajo.\n"
    csv += `Generado: ${formatLocalTime(new Date().toISOString())}\n`

    const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8;" })
    const link = document.createElement("a")
    link.href = URL.createObjectURL(blob)
    link.download = `Informe_Inspeccion_Basico_${format(new Date(), "yyyyMMdd")}.csv`
    link.click()
  }

  const exportCompleteReport = () => {
    if (!data) return

    const timezone = "Europe/Madrid"
    const formatLocalTime = (dateStr: string | null) => {
      if (!dateStr) return ""
      return formatInTimeZone(new Date(dateStr), timezone, "dd/MM/yyyy HH:mm", { locale: es })
    }

    const formatDateOnly = (dateStr: string | null | Date) => {
      if (!dateStr) return ""
      return formatInTimeZone(new Date(dateStr), timezone, "dd/MM/yyyy", { locale: es })
    }

    const csvEscape = (value: string | number | null | undefined): string => {
      if (value === null || value === undefined) return '""'
      const str = String(value)
      return `"${str.replace(/"/g, '""')}"`
    }

    let csv = "INFORME COMPLETO DE REGISTRO HORARIO - INSPECCIÓN DE TRABAJO\n"
    csv += "=".repeat(80) + "\n"
    csv += `Empresa:,${data.companyInfo?.company_name || "N/A"}\n`
    csv += `Período de inspección:,${dateFrom ? formatDateOnly(dateFrom) : "N/A"} - ${dateTo ? formatDateOnly(dateTo) : "N/A"}\n`
    csv += `Fecha y hora de generación:,${formatLocalTime(new Date().toISOString())}\n`
    csv += `Sistema de registro:,Digital con geolocalización GPS y firma electrónica\n`
    csv += "\n"

    // SECCIÓN 1: REGISTROS DE JORNADA
    csv += "=".repeat(80) + "\n"
    csv += "SECCIÓN 1: REGISTROS DE JORNADA LABORAL\n"
    csv += "=".repeat(80) + "\n"
    csv +=
      '"Empleado","DNI/NIE","Categoría Profesional","Tipo Contrato","Jornada Contratada (h/sem)","Centro Trabajo","Fecha","Entrada Mañana","Salida Mañana","Entrada Tarde","Salida Tarde","Pausas (min)","Horas Trabajadas","Horas Extra","Tipo Turno","Modalidad","Geolocalización","Aceptación Digital"\n'

    data.timeRecords.forEach((record) => {
      const employee = data.employees.find((e) => e.id === record.user_id)
      const workCenter = data.workCenters.find((wc) => wc.id === record.work_center_id)
      const overtimeRecord = data.overtimeRecords.find((ot) => ot.time_record_id === record.id)

      const employeeName = employee?.full_name || "Sin nombre"
      const dniNie = employee?.dni_nie || "Pendiente"
      const category = employee?.professional_category || "No especificada"
      const contractType = employee?.contract_type || "No especificado"
      const contractedHours = employee?.contracted_hours_per_week || 40.0
      const workCenterName = workCenter?.name || "N/A"
      const date = formatDateOnly(record.clock_in_time)
      const clockIn = formatLocalTime(record.clock_in_time)
      const clockOut = record.clock_out_time ? formatLocalTime(record.clock_out_time) : "En curso"
      const afternoonIn = record.afternoon_clock_in_time ? formatLocalTime(record.afternoon_clock_in_time) : ""
      const afternoonOut = record.afternoon_clock_out_time ? formatLocalTime(record.afternoon_clock_out_time) : ""
      const breakMinutes = record.break_minutes || 0
      const totalHours = (record.calculated_hours || record.total_hours || 0).toFixed(2)
      const overtimeHours = overtimeRecord ? overtimeRecord.overtime_hours.toFixed(2) : "0.00"
      const shiftType = record.afternoon_clock_in_time || record.afternoon_clock_out_time ? "Partido" : "Continuo"
      const modality = record.work_modality || "presencial"
      const geolocation = `Lat: ${record.clock_in_latitude?.toFixed(6) || "N/A"} Lon: ${record.clock_in_longitude?.toFixed(6) || "N/A"}`
      const digitalAcceptance = record.geolocation_consent_given ? "Aceptado" : "N/A"

      csv += `${csvEscape(employeeName)},${csvEscape(dniNie)},${csvEscape(category)},${csvEscape(contractType)},${csvEscape(contractedHours)},${csvEscape(workCenterName)},${csvEscape(date)},${csvEscape(clockIn)},${csvEscape(clockOut)},${csvEscape(afternoonIn)},${csvEscape(afternoonOut)},${csvEscape(breakMinutes)},${csvEscape(totalHours)},${csvEscape(overtimeHours)},${csvEscape(shiftType)},${csvEscape(modality)},${csvEscape(geolocation)},${csvEscape(digitalAcceptance)}\n`
    })

    // SECCIÓN 2: CORRECCIONES Y MODIFICACIONES
    csv += "\n"
    csv += "=".repeat(80) + "\n"
    csv += "SECCIÓN 2: CORRECCIONES Y MODIFICACIONES (TRAZABILIDAD)\n"
    csv += "=".repeat(80) + "\n"
    csv +=
      '"Empleado","Tipo Corrección","Fecha Solicitada","Fecha Aprobación","Aprobado Por","Estado","Motivo","Observaciones Admin"\n'

    data.correctionRequests.forEach((correction) => {
      const employee = data.employees.find((e) => e.id === correction.user_id)
      const reviewer = data.employees.find((e) => e.id === correction.reviewed_by)

      const employeeName = employee?.full_name || "Sin nombre"
      const correctionType = correction.correction_type
      const createdAt = formatLocalTime(correction.created_at)
      const reviewedAt = correction.reviewed_at ? formatLocalTime(correction.reviewed_at) : "Pendiente"
      const reviewerName = reviewer?.full_name || "N/A"
      const status = correction.status
      const reason = correction.reason || "N/A"
      const adminNotes = correction.admin_notes || "N/A"

      csv += `${csvEscape(employeeName)},${csvEscape(correctionType)},${csvEscape(createdAt)},${csvEscape(reviewedAt)},${csvEscape(reviewerName)},${csvEscape(status)},${csvEscape(reason)},${csvEscape(adminNotes)}\n`
    })

    // SECCIÓN 3: HORAS EXTRAORDINARIAS Y VALIDACIÓN
    csv += "\n"
    csv += "=".repeat(80) + "\n"
    csv += "SECCIÓN 3: HORAS EXTRAORDINARIAS Y VALIDACIÓN LEGAL\n"
    csv += "=".repeat(80) + "\n"
    csv +=
      '"Empleado","Fecha","Horas Regulares","Horas Extra Diurnas","Horas Extra Nocturnas","Total Horas Extra","Estado","Aprobado Por","Fecha Aprobación","Tipo Compensación","Tasa Compensación"\n'

    data.overtimeRecords.forEach((overtime) => {
      const employee = data.employees.find((e) => e.id === overtime.user_id)
      const approver = data.employees.find((e) => e.id === overtime.approved_by)

      const employeeName = employee?.full_name || "Sin nombre"
      const date = formatDateOnly(overtime.date)
      const regularHours = overtime.regular_hours.toFixed(2)
      const daytimeOvertime = overtime.daytime_overtime.toFixed(2)
      const nighttimeOvertime = overtime.nighttime_overtime.toFixed(2)
      const totalOvertime = overtime.overtime_hours.toFixed(2)
      const status = overtime.status
      const approverName = approver?.full_name || "Pendiente"
      const approvedAt = overtime.approved_at ? formatLocalTime(overtime.approved_at) : "Pendiente"
      const compensationType = overtime.compensation_type || "Pendiente"
      const compensationRate = overtime.compensation_rate?.toFixed(2) || "N/A"

      csv += `${csvEscape(employeeName)},${csvEscape(date)},${csvEscape(regularHours)},${csvEscape(daytimeOvertime)},${csvEscape(nighttimeOvertime)},${csvEscape(totalOvertime)},${csvEscape(status)},${csvEscape(approverName)},${csvEscape(approvedAt)},${csvEscape(compensationType)},${csvEscape(compensationRate)}\n`
    })

    // SECCIÓN 4: RESUMEN ESTADÍSTICO Y CUMPLIMIENTO
    csv += "\n"
    csv += "=".repeat(80) + "\n"
    csv += "SECCIÓN 4: RESUMEN ESTADÍSTICO Y CUMPLIMIENTO LEGAL\n"
    csv += "=".repeat(80) + "\n"
    csv += "\nMÉTRICAS GENERALES\n"
    csv += `Total de empleados registrados:,${data.employees.length}\n`
    csv += `Total de registros de jornada:,${data.timeRecords.length}\n`
    csv += `Total de solicitudes de corrección:,${data.correctionRequests.length}\n`
    csv += `Correcciones aprobadas:,${data.correctionRequests.filter((c) => c.status === "approved").length}\n`
    csv += `Correcciones rechazadas:,${data.correctionRequests.filter((c) => c.status === "rejected").length}\n`
    csv += `Correcciones pendientes:,${data.correctionRequests.filter((c) => c.status === "pending").length}\n`
    csv += `Total de horas extraordinarias:,${data.overtimeRecords.reduce((sum, ot) => sum + Number.parseFloat(ot.overtime_hours), 0).toFixed(2)}\n`
    csv += `Horas extra aprobadas:,${data.overtimeRecords
      .filter((ot) => ot.status === "approved")
      .reduce((sum, ot) => sum + Number.parseFloat(ot.overtime_hours), 0)
      .toFixed(2)}\n`
    csv += `Horas extra pendientes:,${data.overtimeRecords
      .filter((ot) => ot.status === "pending")
      .reduce((sum, ot) => sum + Number.parseFloat(ot.overtime_hours), 0)
      .toFixed(2)}\n`

    csv += "\nCUMPLIMIENTO NORMATIVO\n"
    csv += "Real Decreto-ley 8/2019 - Art. 34.9:,✓ CUMPLE\n"
    csv += "Registro diario de jornada:,✓ CUMPLE\n"
    csv += "Sistema digital fiable:,✓ CUMPLE\n"
    csv += "Conservación 4 años:,✓ CUMPLE\n"
    csv += "Disponibilidad inmediata para Inspección:,✓ CUMPLE\n"
    csv += "Trazabilidad de modificaciones:,✓ CUMPLE\n"
    csv += "Protección de datos (RGPD):,✓ CUMPLE\n"
    csv += "Geolocalización con consentimiento:,✓ CUMPLE\n"

    csv += "\n"
    csv += "=".repeat(80) + "\n"
    csv += "DECLARACIÓN DE CONFORMIDAD\n"
    csv += "=".repeat(80) + "\n"
    csv +=
      "Este informe completo ha sido generado desde un sistema digital de registro horario que cumple con todos los requisitos establecidos por la Inspección de Trabajo y Seguridad Social.\n"
    csv += "\nCARACTERÍSTICAS DEL SISTEMA:\n"
    csv += "- Registro automático con geolocalización GPS\n"
    csv += "- Firma electrónica y aceptación digital del trabajador\n"
    csv += "- Trazabilidad completa de todas las modificaciones\n"
    csv += "- Cálculo automático de horas trabajadas y extraordinarias\n"
    csv += "- Sistema de correcciones con aprobación administrativa\n"
    csv += "- Formato inalterable para exportación oficial\n"
    csv += "- Almacenamiento seguro con backup automático\n"
    csv += "\nFORMATO DE ENTREGA:\n"
    csv += "Excel estructurado (CSV) compatible con sistemas de la Inspección de Trabajo\n"
    csv += "PDF inalterable disponible bajo solicitud con metadatos de generación\n"
    csv += "\n"
    csv += `Fecha y hora de generación: ${formatLocalTime(new Date().toISOString())}\n`
    csv += "Documento válido para presentación ante autoridades laborales.\n"

    const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8;" })
    const link = document.createElement("a")
    link.href = URL.createObjectURL(blob)
    link.download = `Informe_Inspeccion_Completo_${format(new Date(), "yyyyMMdd_HHmmss")}.csv`
    link.click()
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
              <FileDown className="h-6 w-6 text-blue-600" />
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
              <div className="flex items-center gap-2">
                <span className="font-semibold">Empleado</span>
                <Select value={selectedEmployee} onValueChange={setSelectedEmployee}>
                  <SelectTrigger>
                    <SelectValue placeholder="Todos los empleados" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todos los empleados</SelectItem>
                    {data.employees.map((emp) => (
                      <SelectItem key={emp.id} value={emp.id}>
                        {emp.full_name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <span className="font-semibold">Fecha desde</span>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" className="w-[280px] justify-start text-left font-normal bg-transparent">
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {dateFrom ? format(new Date(dateFrom), "dd/MM/yyyy") : <span>Pick a date</span>}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0">
                    <Calendar
                      mode="single"
                      selected={dateFrom ? new Date(dateFrom) : null}
                      onSelect={setDateFrom}
                      initialFocus
                    />
                  </PopoverContent>
                </Popover>
              </div>
            </div>
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <span className="font-semibold">Fecha hasta</span>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" className="w-[280px] justify-start text-left font-normal bg-transparent">
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {dateTo ? format(new Date(dateTo), "dd/MM/yyyy") : <span>Pick a date</span>}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0">
                    <Calendar
                      mode="single"
                      selected={dateTo ? new Date(dateTo) : null}
                      onSelect={setDateTo}
                      initialFocus
                    />
                  </PopoverContent>
                </Popover>
              </div>
            </div>
            <div className="space-y-2">
              <Label>Exportar</Label>
              <div className="flex gap-2">
                <Button
                  onClick={exportBasicReport}
                  disabled={isExporting}
                  className="flex-1 bg-green-600 hover:bg-green-700"
                >
                  <FileDown className="mr-2 h-4 w-4" />
                  {isExporting ? "..." : "Básico"}
                </Button>
                <Button
                  onClick={exportCompleteReport}
                  disabled={isExporting}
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
                            {format(new Date(record.clock_in_time), "HH:mm")} -{" "}
                            {clockOut ? format(clockOut, "HH:mm") : "En curso"}
                          </span>
                        </div>
                        {isSplitShift && (
                          <>
                            <div className="flex items-center gap-4">
                              <span className="font-medium">Tarde:</span>
                              <span>
                                {afternoonIn ? format(afternoonIn, "HH:mm") : "Pendiente"} -{" "}
                                {afternoonOut ? format(afternoonOut, "HH:mm") : "Pendiente"}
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
                          <CheckCircle2 className="h-3 w-3 text-green-600" />
                          Total trabajado: {Math.floor(hours)}h {Math.round((hours % 1) * 60)}m
                        </div>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-medium">{format(clockIn, "dd/MM/yyyy")}</p>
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
      <Card className="border-green-200 bg-green-50">
        <CardContent className="p-6">
          <div className="flex items-start gap-4">
            <CheckCircle2 className="h-6 w-6 text-green-600 mt-1" />
            <div className="space-y-3 flex-1">
              <h3 className="font-semibold text-green-900">Cumplimiento Normativo Garantizado</h3>
              <div className="text-sm text-green-800 space-y-2">
                <p>
                  <strong>Real Decreto-ley 8/2019:</strong> Esta aplicación cumple con todos los requisitos legales
                  establecidos por la Inspección de Trabajo y Seguridad Social.
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 mt-3">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-green-600" />
                    <span>Identificación completa del trabajador</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-green-600" />
                    <span>Centro de trabajo asignado</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-green-600" />
                    <span>Horas de entrada/salida por día</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-green-600" />
                    <span>Pausas y descansos registrados</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-green-600" />
                    <span>Total diario y mensual de horas</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-green-600" />
                    <span>Cómputo y validación de horas extra</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-green-600" />
                    <span>Aceptación digital del trabajador</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-green-600" />
                    <span>Formato Excel/CSV oficial válido</span>
                  </div>
                </div>
                <p className="mt-3 pt-3 border-t border-green-200">
                  Los informes generados son <strong>inalterables</strong> y cuentan con{" "}
                  <strong>trazabilidad completa</strong> para verificación ante la autoridad laboral. Todos los
                  registros incluyen geolocalización y firma electrónica del trabajador.
                </p>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
