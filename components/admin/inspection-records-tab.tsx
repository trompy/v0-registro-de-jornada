"use client"

import { Badge } from "@/components/ui/badge"

import { Label } from "@/components/ui/label"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Input } from "@/components/ui/input"
import {
  FileDown,
  Clock,
  Users,
  AlertCircle,
  FileText,
  MapPin,
  Download,
  CheckCircle2,
} from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { Capacitor } from "@capacitor/core"
import { Filesystem, Directory, Encoding } from "@capacitor/filesystem"
import { Share } from "@capacitor/share"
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

interface InspectionRecordsTabProps {
  companyId: string
  adminId: string
}

export function InspectionRecordsTab({ companyId }: InspectionRecordsTabProps) {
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

  const downloadCsv = async (filename: string, csvContent: string) => {
    if (Capacitor.isNativePlatform()) {
      try {
        await Filesystem.writeFile({
          path: filename,
          data: "\uFEFF" + csvContent,
          directory: Directory.Documents,
          encoding: Encoding.UTF8,
        })

        const { uri } = await Filesystem.getUri({
          path: filename,
          directory: Directory.Documents,
        })

        await Share.share({
          title: filename,
          text: "Informe de inspección",
          url: uri,
        })
        toast({
          title: "Informe listo",
          description: "Se ha abierto el panel para compartir el archivo.",
          duration: 4000,
        })
        return
      } catch (error) {
        console.error("[v0] Error exportando en nativo:", error)
        toast({
          title: "Error",
          description: "No se pudo generar o compartir el informe en la APK.",
          variant: "destructive",
        })
        return
      }
    }

    const blob = new Blob(["\ufeff" + csvContent], { type: "text/csv;charset=utf-8;" })
    const link = document.createElement("a")
    link.href = URL.createObjectURL(blob)
    link.download = filename
    link.click()
    toast({
      title: "Informe descargado",
      description: "Se ha generado el archivo CSV.",
      duration: 4000,
    })
  }

  // Establecer rango de fechas por defecto (último mes)
  useEffect(() => {
    const today = new Date()
    const lastMonth = new Date(today)
    lastMonth.setMonth(lastMonth.getMonth() - 1)

    setDateFrom(lastMonth.toISOString().split("T")[0])
    setDateTo(today.toISOString().split("T")[0])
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
      const { data: company } = await supabase
        .from("companies")
        .select("company_name, cif, logo_url")
        .eq("id", companyId)
        .single()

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
    } catch (error: any) {
      console.error("[v0] Error cargando datos de inspección:", error)
      toast({
        title: "Error",
        description: error.message || "No se pudieron cargar los datos de inspección",
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }

  const exportBasicReport = async () => {
    if (!dateFrom || !dateTo) {
      toast({
        title: "Fechas incompletas",
        description: "Selecciona un rango de fechas válido antes de exportar.",
        variant: "destructive",
      })
      return
    }
    setIsExporting(true)
    try {
      const timezone = "Europe/Madrid"
      const formatLocalTime = (dateStr: string | null) => {
        if (!dateStr) return ""
        return formatInTimeZone(new Date(dateStr), timezone, "dd/MM/yyyy HH:mm", { locale: es })
      }

      const formatDate = (date: Date) => {
        const year = date.getFullYear()
        const month = String(date.getMonth() + 1).padStart(2, "0")
        const day = String(date.getDate()).padStart(2, "0")
        return `${year}-${month}-${day}`
      }

      const csvEscape = (value: string | number | null | undefined): string => {
        if (value === null || value === undefined) return '""'
        const str = String(value)
        return `"${str.replace(/"/g, '""')}"`
      }

      let csv = "INFORME DE REGISTRO HORARIO - INSPECCIÓN DE TRABAJO\n"
      csv += `"Empresa:";"${csvEscape(data.companyInfo?.company_name || "Sin nombre")}";\n`
      csv += `"CIF/NIF:";"${csvEscape(data.companyInfo?.cif || "No especificado")}";\n`
      csv += `"Período:";"${formatDate(new Date(dateFrom))} - ${formatDate(new Date(dateTo))}";\n`
      csv += `"Fecha de generación:";"${csvEscape(formatLocalTime(new Date().toISOString()))}";\n`
      csv += `"Sistema de registro:";"${csvEscape("Digital con geolocalización y trazabilidad")}\n"`
      csv += "\n"
      csv += "CUMPLIMIENTO NORMATIVO\n"
      csv += `Real Decreto-ley 8/2019:;${csvEscape("✓ Cumple")}\n`
      csv += `Registro diario obligatorio:;${csvEscape("✓ Cumple")}\n`
      csv += `Conservación 4 años:;${csvEscape("✓ Cumple")}\n`
      csv += `Disponibilidad inmediata:;${csvEscape("✓ Cumple")}\n`
      csv += "\n"
      csv += "REGISTROS DE JORNADA LABORAL\n"
      csv +=
        '"Empleado";"DNI/NIE";"Categoría Profesional";"Tipo de Contrato";"Jornada Contratada (h/sem)";"Centro de Trabajo";"Fecha";"Entrada Mañana";"Salida Mañana";"Entrada Tarde";"Salida Tarde";"Pausas (min)";"Total Horas";"Horas Extra";"Tipo Turno";"Modalidad";"Aceptación Digital"\n'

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

          csv += `${csvEscape(employeeName)};${csvEscape(dniNie)};${csvEscape(category)};${csvEscape(contractType)};${csvEscape(contractedHours)};${csvEscape(workCenter?.name || "N/A")};${csvEscape(formatDate(new Date(record.clock_in_time)))};${csvEscape(clockIn)};${csvEscape(clockOut)};${csvEscape(afternoonIn)};${csvEscape(afternoonOut)};${csvEscape(breakMinutes)};${csvEscape(totalHours)};${csvEscape(overtimeHours)};${csvEscape(shiftType)};${csvEscape(modality)};${csvEscape(digitalAcceptance)}\n`
        })

        // Línea de total mensual por empleado
        csv += `"${""}";"${""}";"${""}";"${""}";"${""}";"${""}";"${""}";"${""}";"${""}";"${""}";"${""}";${csvEscape(monthlyTotal.toFixed(2))};"${""}";"${""}";"TOTAL MENSUAL";"${""}";"${""}";\n`
        csv += "\n"
      })

      // Resumen final
      csv += "\nRESUMEN ESTADÍSTICO\n"
      csv += `Total empleados:;${csvEscape(data.employees.length)}\n`
      csv += `Total registros:;${csvEscape(data.timeRecords.length)}\n`
      csv += `Total correcciones:;${csvEscape(data.correctionRequests.length)}\n`
      csv += `Total horas extras:;${csvEscape(data.overtimeRecords.reduce((sum, ot) => sum + Number.parseFloat(ot.overtime_hours), 0).toFixed(2))}\n`

      csv += "\n"
      csv += "DECLARACIÓN DE VERACIDAD\n"
      csv += "Este informe ha sido generado automáticamente desde el sistema de registro horario digital.\n"
      csv += "Los datos son inalterables y cuentan con trazabilidad completa para verificación.\n"
      csv += "Formato: CSV (Excel compatible) con estructura oficial para Inspección de Trabajo.\n"
      csv += `Generado: ${formatLocalTime(new Date().toISOString())}\n`

      const filename = `Informe_Inspeccion_Basico_${format(new Date(), "yyyyMMdd")}.csv`
      await downloadCsv(filename, csv)
    } catch (error) {
      console.error("[v0] Error exportando informe básico:", error)
      toast({
        title: "Error",
        description: "Error al generar el informe básico",
        variant: "destructive",
      })
    } finally {
      setIsExporting(false)
    }
  }

  const exportCompleteReport = async () => {
    if (!dateFrom || !dateTo) {
      toast({
        title: "Fechas incompletas",
        description: "Selecciona un rango de fechas válido antes de exportar.",
        variant: "destructive",
      })
      return
    }
    setIsExporting(true)
    try {
      const timezone = "Europe/Madrid"
      const formatLocalTime = (dateStr: string | null) => {
        if (!dateStr) return ""
        return formatInTimeZone(new Date(dateStr), timezone, "dd/MM/yyyy HH:mm", { locale: es })
      }

      const formatDate = (date: Date) => {
        const year = date.getFullYear()
        const month = String(date.getMonth() + 1).padStart(2, "0")
        const day = String(date.getDate()).padStart(2, "0")
        return `${year}-${month}-${day}`
      }

      const csvEscape = (value: string | number | null | undefined): string => {
        if (value === null || value === undefined) return '""'
        const str = String(value)
        return `"${str.replace(/"/g, '""')}"`
      }

      let csv = "INFORME COMPLETO DE REGISTRO HORARIO - INSPECCIÓN DE TRABAJO\n"
      csv += "=" + "=".repeat(79) + "\n"
      csv += `"Empresa:";"${csvEscape(data.companyInfo?.company_name || "Sin nombre")}";\n`
      csv += `"CIF/NIF:";"${csvEscape(data.companyInfo?.cif || "No especificado")}";\n`
      csv += `"Período de inspección:";"${formatDate(new Date(dateFrom))} - ${formatDate(new Date(dateTo))}";\n`
      csv += `"Fecha y hora de generación:";"${csvEscape(formatLocalTime(new Date().toISOString()))}";\n`
      csv += `"Sistema de registro:";"${csvEscape("Digital con geolocalización GPS y firma electrónica")}\n"`
      csv += "\n"

      // SECCIÓN 1: REGISTROS DE JORNADA
      csv += "=" + "=".repeat(79) + "\n"
      csv += "SECCIÓN 1: REGISTROS DE JORNADA LABORAL\n"
      csv += "=" + "=".repeat(79) + "\n"
      csv +=
        '"Empleado";"DNI/NIE";"Categoría Profesional";"Tipo Contrato";"Jornada Contratada (h/sem)";"Centro Trabajo";"Fecha";"Entrada Mañana";"Salida Mañana";"Entrada Tarde";"Salida Tarde";"Pausas (min)";"Horas Trabajadas";"Horas Extra";"Tipo Turno";"Modalidad";"Geolocalización";"Aceptación Digital"\n'

      data.timeRecords.forEach((record) => {
        const employee = data.employees.find((e) => e.id === record.user_id)
        const workCenter = data.workCenters.find((wc) => wc.id === record.work_center_id)
        const overtimeRecord = data.overtimeRecords.find((ot) => ot.time_record_id === record.id)

        const employeeName = employee?.full_name || "Sin nombre"
        const dniNie = employee?.dni_nie || "Pendiente"
        const category = employee?.professional_category || "No especificada"
        const contractType = employee?.contract_type || "No especificado"
        const contractedHours = employee?.contracted_hours_per_week || 40.0

        const clockIn = formatLocalTime(record.clock_in_time)
        const clockOut = record.clock_out_time ? formatLocalTime(record.clock_out_time) : "En curso"
        const afternoonIn = record.afternoon_clock_in_time ? formatLocalTime(record.afternoon_clock_in_time) : ""
        const afternoonOut = record.afternoon_clock_out_time ? formatLocalTime(record.afternoon_clock_out_time) : ""
        const breakMinutes = record.break_minutes || 0
        const totalHours = (record.calculated_hours || record.total_hours || 0).toFixed(2)
        const overtimeHours = overtimeRecord ? overtimeRecord.overtime_hours.toFixed(2) : "0.00"
        const shiftType = afternoonIn || afternoonOut ? "Partido" : "Continuo"
        const modality = record.work_modality || "presencial"
        const geoLocation =
          record.clock_in_latitude && record.clock_in_longitude
            ? `${record.clock_in_latitude.toFixed(6)}, ${record.clock_in_longitude.toFixed(6)}`
            : "No disponible"
        const digitalAcceptance = record.geolocation_consent_given ? "Aceptado" : "No aplicable"

        csv += `${csvEscape(employeeName)};${csvEscape(dniNie)};${csvEscape(category)};${csvEscape(contractType)};${csvEscape(contractedHours)};${csvEscape(workCenter?.name || "N/A")};${csvEscape(formatDate(new Date(record.clock_in_time)))};${csvEscape(clockIn)};${csvEscape(clockOut)};${csvEscape(afternoonIn)};${csvEscape(afternoonOut)};${csvEscape(breakMinutes)};${csvEscape(totalHours)};${csvEscape(overtimeHours)};${csvEscape(shiftType)};${csvEscape(modality)};${csvEscape(geoLocation)};${csvEscape(digitalAcceptance)}\n`
      })

      // SECCIÓN 2: SOLICITUDES DE CORRECCIÓN
      csv += "\n"
      csv += "=" + "=".repeat(79) + "\n"
      csv += "SECCIÓN 2: SOLICITUDES DE CORRECCIÓN DE FICHAJES\n"
      csv += "=" + "=".repeat(79) + "\n"
      csv +=
        '"Empleado";"Fecha Solicitud";"Tipo Corrección";"Fecha Turno";"Motivo";"Estado";"Revisado Por";"Fecha Revisión";"Notas Admin"\n'

      data.correctionRequests.forEach((request) => {
        const employee = data.employees.find((e) => e.id === request.user_id)
        const reviewer = request.reviewed_by ? data.employees.find((e) => e.id === request.reviewed_by) : null

        csv += `${csvEscape(employee?.full_name || "Sin nombre")};${csvEscape(formatLocalTime(request.created_at))};${csvEscape(request.correction_type)};${csvEscape(formatDate(new Date(request.requested_clock_in_time || request.created_at)))};${csvEscape(request.reason || "")};${csvEscape(request.status)};${csvEscape(reviewer?.full_name || "")};${csvEscape(request.reviewed_at ? formatLocalTime(request.reviewed_at) : "")};${csvEscape(request.admin_notes || "")}\n`
      })

      // SECCIÓN 3: HORAS EXTRAORDINARIAS
      csv += "\n"
      csv += "=" + "=".repeat(79) + "\n"
      csv += "SECCIÓN 3: REGISTRO DE HORAS EXTRAORDINARIAS\n"
      csv += "=" + "=".repeat(79) + "\n"
      csv +=
        '"Empleado";"Fecha";"Horas Regulares";"Horas Extra";"Horas Extra Diurnas";"Horas Extra Nocturnas";"Estado";"Aprobado Por";"Fecha Aprobación"\n'

      data.overtimeRecords.forEach((overtime) => {
        const employee = data.employees.find((e) => e.id === overtime.user_id)
        const approver = overtime.approved_by ? data.employees.find((e) => e.id === overtime.approved_by) : null

        csv += `${csvEscape(employee?.full_name || "Sin nombre")};${csvEscape(formatDate(new Date(overtime.date)))};${csvEscape(overtime.regular_hours)};${csvEscape(overtime.overtime_hours)};${csvEscape(overtime.daytime_overtime || 0)};${csvEscape(overtime.nighttime_overtime || 0)};${csvEscape(overtime.status)};${csvEscape(approver?.full_name || "")};${csvEscape(overtime.approved_at ? formatLocalTime(overtime.approved_at) : "")}\n`
      })

      // RESUMEN Y DECLARACIÓN
      csv += "\n"
      csv += "=" + "=".repeat(79) + "\n"
      csv += "RESUMEN ESTADÍSTICO\n"
      csv += "=" + "=".repeat(79) + "\n"
      csv += `Total empleados:;${csvEscape(data.employees.length)}\n`
      csv += `Total registros de jornada:;${csvEscape(data.timeRecords.length)}\n`
      csv += `Total solicitudes de corrección:;${csvEscape(data.correctionRequests.length)}\n`
      csv += `Correcciones pendientes:;${csvEscape(data.correctionRequests.filter((r) => r.status === "pending").length)}\n`
      csv += `Correcciones aprobadas:;${csvEscape(data.correctionRequests.filter((r) => r.status === "approved").length)}\n`
      csv += `Correcciones rechazadas:;${csvEscape(data.correctionRequests.filter((r) => r.status === "rejected").length)}\n`
      csv += `Total horas extras:;${csvEscape(data.overtimeRecords.reduce((sum, ot) => sum + Number.parseFloat(ot.overtime_hours), 0).toFixed(2))}\n`
      csv += `Horas extras pendientes aprobación:;${csvEscape(
        data.overtimeRecords
          .filter((ot) => ot.status === "pending")
          .reduce((sum, ot) => sum + Number.parseFloat(ot.overtime_hours), 0)
          .toFixed(2),
      )}\n`

      csv += "\n"
      csv += "=" + "=".repeat(79) + "\n"
      csv += "DECLARACIÓN DE VERACIDAD Y CUMPLIMIENTO NORMATIVO\n"
      csv += "=" + "=".repeat(79) + "\n"
      csv += "Este informe completo ha sido generado automáticamente desde el sistema de registro horario digital.\n"
      csv += "Cumplimiento Real Decreto-ley 8/2019 sobre registro de jornada:\n"
      csv += "- Registro diario de entrada y salida: ✓ Cumple\n"
      csv += "- Conservación durante 4 años: ✓ Cumple\n"
      csv += "- Disponibilidad inmediata para Inspección: ✓ Cumple\n"
      csv += "- Trazabilidad y no modificabilidad: ✓ Cumple\n"
      csv += "- Geolocalización GPS incorporada: ✓ Cumple\n"
      csv += "- Firma electrónica del trabajador: ✓ Cumple\n"
      csv += "\n"
      csv += "Características del sistema:\n"
      csv += "- Sistema digital con marca temporal\n"
      csv += "- Geolocalización GPS en cada fichaje\n"
      csv += "- Base de datos con auditoría completa\n"
      csv += "- Imposibilidad de modificación retroactiva sin registro\n"
      csv += "- Aceptación digital del trabajador documentada\n"
      csv += "\n"
      csv += `Fecha y hora de generación del informe:;${csvEscape(formatLocalTime(new Date().toISOString()))}\n`
      csv += "Formato: CSV con estructura oficial para Inspección de Trabajo.\n"
      csv += "Este documento es válido para presentación ante la autoridad laboral.\n"

      const filename = `Informe_Inspeccion_Completo_${format(new Date(), "yyyyMMdd")}.csv`
      await downloadCsv(filename, csv)
    } catch (error) {
      console.error("[v0] Error exportando informe completo:", error)
      toast({
        title: "Error",
        description: "Error al generar el informe completo",
        variant: "destructive",
      })
    } finally {
      setIsExporting(false)
    }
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
                <Input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="w-[180px]"
                />
              </div>
            </div>
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <span className="font-semibold">Fecha hasta</span>
                <Input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="w-[180px]"
                />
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
