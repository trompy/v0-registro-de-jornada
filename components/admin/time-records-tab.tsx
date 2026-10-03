"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Textarea } from "@/components/ui/textarea"
import {
  Clock,
  MapPin,
  Calendar,
  Search,
  Filter,
  Download,
  FileSpreadsheet,
  FileText,
  Sheet,
  MapPinOff,
  MoreVertical,
  Trash2,
} from "lucide-react"
import { exportToExcel, exportToPDF, exportToExcelXML, exportToFormattedExcel } from "@/lib/export-utils"
import { Capacitor } from "@capacitor/core"
import { createClient } from "@/lib/supabase/client"
import { TimeRecordWithTolerance } from "@/components/time-record-with-tolerance"
import type { ToleranceSettings } from "@/lib/schedule-tolerance"
import { toast } from "sonner"

interface TimeRecord {
  id: string
  company_id?: string
  user_id: string
  clock_in_time: string
  clock_in_address: string | null
  clock_in_latitude: number | null
  clock_in_longitude: number | null
  clock_out_time: string | null
  clock_out_address: string | null
  clock_out_latitude: number | null
  clock_out_longitude: number | null
  afternoon_clock_in_time: string | null
  afternoon_clock_in_address: string | null
  afternoon_clock_out_time: string | null
  afternoon_clock_out_address: string | null
  break_minutes: number | null
  calculated_hours: number | null
  total_hours: number | null
  scheduled_shift_start: string | null
  scheduled_shift_end: string | null
  shift_type: string | null
  work_modality?: string | null
  geolocation_consent_given?: boolean
  profiles: {
    full_name: string
    email: string
  }
  work_centers?: {
    id: string
    name: string
    max_daily_hours: number
    morning_start: string | null
    morning_end: string | null
    afternoon_start: string | null
    afternoon_end: string | null
    shift_type: string | null
  } | null
}

interface Employee {
  id: string
  full_name: string
}

interface TimeRecordsTabProps {
  records: TimeRecord[]
  employees: Employee[]
  adminId: string
  companyId: string
  onRecordDeleted: (recordId: string) => void
}

export function TimeRecordsTab({ records, employees, adminId, companyId, onRecordDeleted }: TimeRecordsTabProps) {
  const supabase = createClient()
  const [searchTerm, setSearchTerm] = useState("")
  const [selectedEmployee, setSelectedEmployee] = useState<string>("all")
  const [dateFrom, setDateFrom] = useState("")
  const [dateTo, setDateTo] = useState("")
  const [isExporting, setIsExporting] = useState(false)
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false)
  const [recordToDelete, setRecordToDelete] = useState<TimeRecord | null>(null)
  const [deleteReason, setDeleteReason] = useState("Registro duplicado")
  const [isDeleting, setIsDeleting] = useState(false)
  const [tolerance, setTolerance] = useState<ToleranceSettings>({
    early_arrival_threshold: 15,
    late_arrival_tolerance: 10,
    early_departure_tolerance: 10,
    late_departure_threshold: 30,
    enabled: false,
  })

  useEffect(() => {
    const loadToleranceSettings = async () => {
      try {
        const { data } = await supabase
          .from("schedule_tolerance_settings")
          .select("*")
          .eq("company_id", records[0]?.work_centers?.company_id || "")
          .is("work_center_id", null)
          .single()

        if (data) {
          setTolerance({
            early_arrival_threshold: data.early_arrival_threshold || 15,
            late_arrival_tolerance: data.late_arrival_tolerance || 10,
            early_departure_tolerance: data.early_departure_tolerance || 10,
            late_departure_threshold: data.late_departure_threshold || 30,
            enabled: data.enabled ?? false,
          })
        }
      } catch (err) {
        console.log("[v0] No tolerance settings found, using defaults")
      }
    }

    if (records.length > 0) {
      loadToleranceSettings()
    }
  }, [records])

  const formatLocalDate = (dateString: string) => {
    const date = new Date(dateString)
    return date.toLocaleDateString("es-ES", { day: "2-digit", month: "short", year: "numeric" })
  }

  const formatLocalTime = (dateString: string) => {
    const date = new Date(dateString)
    return date.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })
  }

  const openDeleteDialog = (record: TimeRecord) => {
    setRecordToDelete(record)
    setDeleteReason("Registro duplicado")
    setIsDeleteDialogOpen(true)
  }

  const resolveAdminId = async () => {
    if (adminId) return adminId
    const { data } = await supabase.auth.getUser()
    return data.user?.id || ""
  }

  const handleConfirmDelete = async () => {
    if (!recordToDelete) return
    if (!recordToDelete.clock_out_time) {
      toast.error("Solo se pueden eliminar registros cerrados")
      return
    }
    setIsDeleting(true)
    try {
      const resolvedAdminId = await resolveAdminId()
      if (!resolvedAdminId) {
        toast.error("No se pudo identificar al administrador")
        return
      }

      const auditPayload = {
        company_id: companyId || recordToDelete.company_id || null,
        admin_id: resolvedAdminId,
        action: "delete_duplicate_time_record",
        details: {
          reason: deleteReason.trim() || "Registro duplicado",
          record_snapshot: recordToDelete,
          deleted_at: new Date().toISOString(),
        },
      }

      const { error: auditError } = await supabase.from("audit_log").insert(auditPayload)
      if (auditError) {
        console.error("[v0] Error registrando auditoría:", auditError)
        toast.error("No se pudo registrar la auditoría de la eliminación")
        return
      }

      const { error: deleteError } = await supabase.from("time_records").delete().eq("id", recordToDelete.id)
      if (deleteError) {
        console.error("[v0] Error eliminando registro duplicado:", deleteError)
        toast.error("No se pudo eliminar el registro")
        return
      }

      onRecordDeleted(recordToDelete.id)
      toast.success("Registro duplicado eliminado", {
        description: "La eliminación quedó registrada en auditoría",
      })
      setIsDeleteDialogOpen(false)
      setRecordToDelete(null)
    } catch (error) {
      console.error("[v0] Error inesperado eliminando registro:", error)
      toast.error("Error inesperado al eliminar el registro")
    } finally {
      setIsDeleting(false)
    }
  }

  const formatHours = (hours: number | null, isActive = false) => {
    if (isActive || hours === null || hours === 0) {
      return "0h 0m"
    }
    const h = Math.floor(hours)
    const m = Math.round((hours - h) * 60)
    return `${h}h ${m}m`
  }

  const getGpsStatus = (record: TimeRecord, type: "in" | "out") => {
    const hasCoords =
      type === "in"
        ? record.clock_in_latitude !== null && record.clock_in_longitude !== null
        : record.clock_out_latitude !== null && record.clock_out_longitude !== null

    if (record.geolocation_consent_given === false) {
      return { ok: false, label: "Permiso GPS no aceptado" }
    }
    if (!hasCoords) {
      return { ok: false, label: "Sin coordenadas GPS" }
    }
    return { ok: true, label: "GPS verificado" }
  }

  const filteredRecords = records.filter((record) => {
    if (selectedEmployee !== "all" && record.user_id !== selectedEmployee) {
      return false
    }

    if (searchTerm) {
      const searchLower = searchTerm.toLowerCase()
      const matchesName = record.profiles.full_name.toLowerCase().includes(searchLower)
      const matchesEmail = record.profiles.email.toLowerCase().includes(searchLower)
      if (!matchesName && !matchesEmail) {
        return false
      }
    }

    if (dateFrom) {
      const recordDate = new Date(record.clock_in_time)
      const fromDate = new Date(dateFrom)
      if (recordDate < fromDate) {
        return false
      }
    }

    if (dateTo) {
      const recordDate = new Date(record.clock_in_time)
      const toDate = new Date(dateTo)
      toDate.setHours(23, 59, 59, 999)
      if (recordDate > toDate) {
        return false
      }
    }

    return true
  })

  const totalHours = filteredRecords.reduce((sum, record) => {
    const hours = record.calculated_hours || record.total_hours || 0
    return sum + hours
  }, 0)

  const handleExportExcel = async () => {
    if (filteredRecords.length === 0) {
      alert("No hay registros para exportar")
      return
    }

    setIsExporting(true)
    try {
      console.log("[v0] Iniciando exportación Excel...")
      await exportToExcel(filteredRecords)
      console.log("[v0] Exportación Excel completada")
      const filename = `registros_${new Date().toISOString().split("T")[0]}.csv`
      alert(
        Capacitor.isNativePlatform()
          ? `✓ Excel exportado exitosamente\n\nArchivo: ${filename}\n\nSe ha abierto el panel para compartir.`
          : `✓ Excel exportado exitosamente\n\nArchivo: ${filename}\n\nBusca el archivo en tu carpeta de Descargas`,
      )
    } catch (error) {
      console.error("[v0] Error exporting to Excel:", error)
      alert(`✗ Error al exportar Excel:\n${error instanceof Error ? error.message : "Error desconocido"}`)
    } finally {
      setIsExporting(false)
    }
  }

  const handleExportPDF = async () => {
    if (filteredRecords.length === 0) {
      alert("No hay registros para exportar")
      return
    }

    if (selectedEmployee === "all") {
      alert("Por favor selecciona un empleado específico para exportar su hoja en PDF")
      return
    }

    setIsExporting(true)
    try {
      console.log("[v0] Iniciando exportación PDF...")
      const employee = employees.find((e) => e.id === selectedEmployee)
      if (!employee) {
        alert("Empleado no encontrado")
        return
      }

      const resolvedCompanyId = companyId || records[0]?.company_id || records[0]?.work_centers?.company_id || ""
      const [{ data: companyData }, { data: employeeData }] = await Promise.all([
        supabase.from("companies").select("company_name, cif").eq("id", resolvedCompanyId).maybeSingle(),
        supabase.from("profiles").select("dni_nie").eq("id", employee.id).maybeSingle(),
      ])

      const companyName = companyData?.company_name || "NOMBRE DE LA EMPRESA"
      const companyCif = companyData?.cif || "CIF-EMPRESA"
      const employeeDni = employeeData?.dni_nie || "Pendiente"

      await exportToPDF(filteredRecords, {
        companyName,
        companyCif,
        employeeName: employee.full_name,
        employeeDni,
      })
      console.log("[v0] Exportación PDF completada")
      const filename = `registro_jornada_${new Date().toISOString().split("T")[0]}.pdf`
      alert(
        Capacitor.isNativePlatform()
          ? `✓ PDF exportado exitosamente\n\nArchivo: ${filename}\n\nSe ha abierto el panel para compartir.`
          : `✓ PDF exportado exitosamente\n\nArchivo: ${filename}\n\nBusca el archivo en tu carpeta de Descargas`,
      )
    } catch (error) {
      console.error("[v0] Error exporting to PDF:", error)
      alert(`✗ Error al exportar PDF:\n${error instanceof Error ? error.message : "Error desconocido"}`)
    } finally {
      setIsExporting(false)
    }
  }

  const handleExportMonthlyTimesheet = async () => {
    if (filteredRecords.length === 0) {
      alert("No hay registros para exportar")
      return
    }

    if (selectedEmployee === "all") {
      alert("Por favor selecciona un empleado específico para exportar su hoja de jornada")
      return
    }

    const employee = employees.find((e) => e.id === selectedEmployee)
    if (!employee) {
      alert("Empleado no encontrado")
      return
    }

    const firstRecord = filteredRecords[0]
    const date = new Date(firstRecord.clock_in_time)
    const month = String(date.getMonth() + 1).padStart(2, "0")
    const year = String(date.getFullYear())

    setIsExporting(true)
    try {
      const resolvedCompanyId = companyId || records[0]?.company_id || records[0]?.work_centers?.company_id || ""
      const [{ data: companyData }, { data: employeeData }] = await Promise.all([
        supabase.from("companies").select("company_name, cif").eq("id", resolvedCompanyId).maybeSingle(),
        supabase.from("profiles").select("dni_nie").eq("id", employee.id).maybeSingle(),
      ])

      const companyName = companyData?.company_name || "NOMBRE DE LA EMPRESA"
      const companyCif = companyData?.cif || "CIF-EMPRESA"
      const employeeDni = employeeData?.dni_nie || "Pendiente"

      await exportToFormattedExcel(filteredRecords, employee.full_name, employeeDni, companyName, companyCif, month, year)

      const filename = `hoja_jornada_${employee.full_name}_${month}_${year}.xlsx`
      alert(
        Capacitor.isNativePlatform()
          ? `✓ Hoja de jornada exportada exitosamente\n\nArchivo: ${filename}\nFormato: Excel (.xlsx)\n\nSe ha abierto el panel para compartir.`
          : `✓ Hoja de jornada exportada exitosamente\n\nArchivo: ${filename}\nFormato: Excel (.xlsx)\n\nBusca el archivo en tu carpeta de Descargas`,
      )
    } catch (error) {
      console.error("Error al exportar:", error)
      alert(`✗ Error al exportar hoja de jornada:\n${error instanceof Error ? error.message : "Error desconocido"}`)
    } finally {
      setIsExporting(false)
    }
  }

  const getShiftTime = (record: TimeRecord, isClockIn: boolean) => {
    if (record.scheduled_shift_start && record.scheduled_shift_end) {
      if (isClockIn) {
        return record.scheduled_shift_start.slice(0, 5)
      } else {
        if (!record.clock_out_time) return "En curso"
        return record.scheduled_shift_end.slice(0, 5)
      }
    }

    return isClockIn
      ? formatLocalTime(record.clock_in_time)
      : record.clock_out_time
        ? formatLocalTime(record.clock_out_time)
        : "En curso"
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Filter className="h-5 w-5 text-green-600" />
                Filtros
              </CardTitle>
              <CardDescription>Filtra los registros por empleado, fecha o búsqueda</CardDescription>
            </div>
            <div className="flex flex-col items-end gap-2">
              <div className="flex gap-2">
                <Button
                  disabled={isExporting || filteredRecords.length === 0 || selectedEmployee === "all"}
                  onClick={handleExportMonthlyTimesheet}
                  className="bg-green-600 hover:bg-green-700 text-white font-semibold"
                  size="lg"
                >
                  <Sheet className="mr-2 h-5 w-5" />
                  {isExporting ? "Exportando..." : "📊 Hoja de Jornada (Excel)"}
                </Button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      disabled={isExporting || filteredRecords.length === 0}
                      variant="outline"
                      className="border-orange-600 text-orange-600 hover:bg-orange-50 bg-transparent"
                      size="lg"
                    >
                      <Download className="mr-2 h-4 w-4" />
                      Otros formatos
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={handleExportExcel}>
                      <FileSpreadsheet className="mr-2 h-4 w-4" />
                      Lista Simple (CSV)
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={handleExportPDF}>
                      <FileText className="mr-2 h-4 w-4" />
                      Exportar a PDF
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
              {selectedEmployee === "all" && (
                <div className="bg-orange-50 border border-orange-200 rounded-md px-3 py-2 max-w-md">
                  <p className="text-sm text-orange-700 font-medium flex items-center gap-2">
                    <span className="text-lg">⚠️</span>
                    <span>
                      Para exportar la hoja de jornada, selecciona un empleado específico en el filtro "Empleado"
                    </span>
                  </p>
                </div>
              )}
              {filteredRecords.length === 0 && selectedEmployee !== "all" && (
                <div className="bg-red-50 border border-red-200 rounded-md px-3 py-2 max-w-md">
                  <p className="text-sm text-red-700 font-medium flex items-center gap-2">
                    <span className="text-lg">❌</span>
                    <span>No hay registros para el empleado seleccionado con los filtros aplicados</span>
                  </p>
                </div>
              )}
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-2">
              <Label htmlFor="search">Buscar</Label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="search"
                  placeholder="Nombre o email..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-9"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="employee" className="text-base font-semibold">
                Empleado {selectedEmployee === "all" && <span className="text-orange-600">*</span>}
              </Label>
              <Select value={selectedEmployee} onValueChange={setSelectedEmployee}>
                <SelectTrigger className={selectedEmployee === "all" ? "border-orange-300 border-2" : ""}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos los empleados</SelectItem>
                  {employees.map((employee) => (
                    <SelectItem key={employee.id} value={employee.id}>
                      {employee.full_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="dateFrom">Desde</Label>
              <Input id="dateFrom" type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="dateTo">Hasta</Label>
              <Input id="dateTo" type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="pb-3">
            <CardDescription>Total Registros</CardDescription>
            <CardTitle className="text-3xl">{filteredRecords.length}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-3">
            <CardDescription>Horas Totales</CardDescription>
            <CardTitle className="text-3xl">{formatHours(totalHours)}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-3">
            <CardDescription>En Curso</CardDescription>
            <CardTitle className="text-3xl">{filteredRecords.filter((r) => !r.clock_out_time).length}</CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Clock className="h-5 w-5 text-green-600" />
            Registros de Tiempo
          </CardTitle>
          <CardDescription>Todos los fichajes del sistema</CardDescription>
        </CardHeader>
        <CardContent>
          {filteredRecords.length === 0 ? (
            <div className="py-8 text-center text-sm text-muted-foreground">
              No se encontraron registros con los filtros aplicados
            </div>
          ) : (
            <div className="space-y-3">
              {filteredRecords.map((record) => {
                const isAfternoonOpen = Boolean(record.afternoon_clock_in_time && !record.afternoon_clock_out_time)
                const isOpen = !record.clock_out_time || isAfternoonOpen
                const isSplitShift = Boolean(record.afternoon_clock_in_time || record.afternoon_clock_out_time)
                const gpsIn = getGpsStatus(record, "in")
                const gpsOut = getGpsStatus(record, "out")
                const gpsOk = gpsIn.ok && (record.clock_out_time ? gpsOut.ok : true)

                return (
                  <div
                    key={record.id}
                    className="rounded-xl border border-slate-200/70 bg-white p-4 shadow-sm transition-colors hover:bg-slate-50"
                  >
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="flex-1 space-y-3">
                      <div className="flex items-center gap-2">
                        <div className="font-semibold">{record.profiles.full_name}</div>
                        <span className="text-xs text-muted-foreground">{record.profiles.email}</span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${
                            gpsOk ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          {gpsOk ? <MapPin className="h-3 w-3" /> : <MapPinOff className="h-3 w-3" />}
                          {gpsOk ? "GPS OK" : "GPS incompleto"}
                        </span>
                        {record.work_modality && (
                          <span className="inline-flex items-center rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-800">
                            {record.work_modality === "presencial" && "🏢 Presencial"}
                            {record.work_modality === "remoto" && "🏠 Remoto"}
                            {record.work_modality === "hibrido" && "🔄 Híbrido"}
                          </span>
                        )}
                        <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                          {isSplitShift ? "Turno Partido" : "Turno Continuo"}
                        </span>
                        <span
                          className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
                            isOpen ? "bg-blue-100 text-blue-800" : "bg-slate-100 text-slate-700"
                          }`}
                        >
                          {isOpen ? "En curso" : "Cerrado"}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-sm">
                        <Calendar className="h-4 w-4 text-muted-foreground" />
                        {formatLocalDate(record.clock_in_time)}
                      </div>
                      <TimeRecordWithTolerance
                        clockInTime={new Date(record.clock_in_time)}
                        clockOutTime={record.clock_out_time ? new Date(record.clock_out_time) : null}
                        scheduledStart={record.scheduled_shift_start}
                        scheduledEnd={record.scheduled_shift_end}
                        tolerance={tolerance}
                        showIcon={false}
                      />
                      {record.afternoon_clock_in_time && (
                        <div className="mt-3 pt-3 border-t border-blue-200 bg-blue-50/50 rounded-md p-3">
                          <div className="flex items-center gap-2 mb-2">
                            <Clock className="h-4 w-4 text-blue-600" />
                            <span className="text-sm font-semibold text-blue-900">Segunda parte del turno (Tarde)</span>
                          </div>
                          <div className="flex items-center gap-4 text-sm">
                            <div className="flex items-center gap-2">
                              <Clock className="h-4 w-4 text-blue-600" />
                              <span className="font-medium">Entrada:</span>
                              <span>{formatLocalTime(record.afternoon_clock_in_time)}</span>
                            </div>
                            {record.afternoon_clock_out_time && (
                              <div className="flex items-center gap-2">
                                <Clock className="h-4 w-4 text-blue-600" />
                                <span className="font-medium">Salida:</span>
                                <span>{formatLocalTime(record.afternoon_clock_out_time)}</span>
                              </div>
                            )}
                          </div>
                          {record.break_minutes && record.break_minutes > 0 && (
                            <div className="mt-2 text-xs text-blue-700">
                              Pausa: {Math.floor(record.break_minutes / 60)}h {record.break_minutes % 60}m
                            </div>
                          )}
                        </div>
                      )}
                      <div className="grid gap-4 md:grid-cols-2">
                        <div className="space-y-2">
                          <div className="text-xs font-medium text-muted-foreground">Dirección Entrada</div>
                          {gpsIn.ok && (record.clock_in_address || record.clock_in_latitude !== null) ? (
                            <div className="flex items-start gap-1.5 text-xs text-muted-foreground">
                              <MapPin className="mt-0.5 h-3 w-3 flex-shrink-0" />
                              <div className="space-y-1">
                                <div className="font-medium text-slate-700">
                                  {record.work_centers?.name || "Centro no disponible"}
                                </div>
                                {record.clock_in_address && <div className="line-clamp-2">{record.clock_in_address}</div>}
                                {record.clock_in_latitude !== null && record.clock_in_longitude !== null && (
                                  <div>
                                    Coord.: {record.clock_in_latitude.toFixed(5)}, {record.clock_in_longitude.toFixed(5)}
                                  </div>
                                )}
                              </div>
                            </div>
                          ) : (
                            <div className="flex items-start gap-1.5 text-xs text-amber-600">
                              <MapPinOff className="mt-0.5 h-3 w-3 flex-shrink-0" />
                              <span>{gpsIn.label}</span>
                            </div>
                          )}
                        </div>
                        <div className="space-y-2">
                          <div className="text-xs font-medium text-muted-foreground">Dirección Salida</div>
                          {record.clock_out_time && gpsOut.ok && (record.clock_out_address || record.clock_out_latitude !== null) ? (
                            <div className="flex items-start gap-1.5 text-xs text-muted-foreground">
                              <MapPin className="mt-0.5 h-3 w-3 flex-shrink-0" />
                              <div className="space-y-1">
                                <div className="font-medium text-slate-700">
                                  {record.work_centers?.name || "Centro no disponible"}
                                </div>
                                {record.clock_out_address && <div className="line-clamp-2">{record.clock_out_address}</div>}
                                {record.clock_out_latitude !== null && record.clock_out_longitude !== null && (
                                  <div>
                                    Coord.: {record.clock_out_latitude.toFixed(5)}, {record.clock_out_longitude.toFixed(5)}
                                  </div>
                                )}
                              </div>
                            </div>
                          ) : record.clock_out_time ? (
                            <div className="flex items-start gap-1.5 text-xs text-amber-600">
                              <MapPinOff className="mt-0.5 h-3 w-3 flex-shrink-0" />
                              <span>{gpsOut.label}</span>
                            </div>
                          ) : null}
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-row items-center justify-between gap-4 sm:ml-4 sm:flex-col sm:items-end sm:justify-start">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" className="h-8 w-8">
                            <MoreVertical className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          {record.clock_out_time ? (
                            <DropdownMenuItem onClick={() => openDeleteDialog(record)} className="text-red-600">
                              <Trash2 className="mr-2 h-4 w-4" />
                              Eliminar registro duplicado
                            </DropdownMenuItem>
                          ) : (
                            <DropdownMenuItem disabled className="text-muted-foreground">
                              <Trash2 className="mr-2 h-4 w-4" />
                              Solo registros cerrados
                            </DropdownMenuItem>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                      <Clock className="h-5 w-5 text-muted-foreground" />
                      <div className="max-w-full text-right font-mono text-base font-bold sm:text-lg">
                        {isOpen ? <span className="text-blue-600">En curso</span> : formatHours(record.calculated_hours || record.total_hours, false)}
                      </div>
                      {record.work_centers && (
                        <div className="text-xs text-muted-foreground font-medium">{record.work_centers.name}</div>
                      )}
                    </div>
                  </div>
                </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Eliminar registro duplicado</AlertDialogTitle>
            <AlertDialogDescription>
              Esta acción elimina el registro seleccionado y genera una auditoría completa.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {recordToDelete && (
            <div className="space-y-4 text-sm">
              <div className="rounded-lg border bg-muted/30 p-3 space-y-2">
                <div className="font-semibold">{recordToDelete.profiles.full_name}</div>
                <div className="text-muted-foreground">{recordToDelete.profiles.email}</div>
                <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                  <span>Fecha: {formatLocalDate(recordToDelete.clock_in_time)}</span>
                  <span>Entrada: {formatLocalTime(recordToDelete.clock_in_time)}</span>
                  <span>
                    Salida:{" "}
                    {recordToDelete.clock_out_time ? formatLocalTime(recordToDelete.clock_out_time) : "En curso"}
                  </span>
                </div>
                {recordToDelete.work_centers?.name && (
                  <div className="text-xs text-muted-foreground">Centro: {recordToDelete.work_centers.name}</div>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="delete-reason">Motivo de eliminación</Label>
                <Textarea
                  id="delete-reason"
                  value={deleteReason}
                  onChange={(event) => setDeleteReason(event.target.value)}
                  placeholder="Describe el motivo de la eliminación"
                />
              </div>
            </div>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmDelete} disabled={isDeleting}>
              {isDeleting ? "Eliminando..." : "Eliminar registro"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
