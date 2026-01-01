"use client"

import { useState, useEffect } from "react"
import { createClient } from "@/lib/supabase/client"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Clock, Users, MapPin, CheckCircle, Play, Square, Download, CalendarIcon } from "lucide-react"
import { getCurrentUserCompany, getActiveEmployees } from "@/lib/employee-actions"

interface TimeRecord {
  id: string
  user_id: string
  work_center_id: string
  check_in: string
  check_out: string | null
  date: string
  total_hours: number | null
  status: "working" | "finished" | "pending"
  work_center?: {
    name: string
    address: string
  }
  employee?: {
    full_name: string
    email: string
  }
}

export function ScheduleManagement() {
  const [timeRecords, setTimeRecords] = useState<TimeRecord[]>([])
  const [employees, setEmployees] = useState<any[]>([])
  const [workCenters, setWorkCenters] = useState<any[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [activeView, setActiveView] = useState<"today" | "history">("today")
  const [selectedEmployee, setSelectedEmployee] = useState("all")
  const [selectedWorkCenter, setSelectedWorkCenter] = useState("all")
  const [employeeWorkCenters, setEmployeeWorkCenters] = useState<Record<string, string>>({})

  const fetchData = async () => {
    const supabase = createClient()
    setIsLoading(true)

    try {
      const companyId = await getCurrentUserCompany()

      // Obtener empleados activos
      const employeesData = await getActiveEmployees(companyId)
      setEmployees(employeesData)

      // Obtener centros de trabajo
      const { data: centers } = await supabase
        .from("work_centers")
        .select("*")
        .eq("company_id", companyId)
        .eq("is_active", true)
        .order("name")

      setWorkCenters(centers || [])

      let query = supabase
        .from("time_records")
        .select("*")
        .eq("company_id", companyId)
        .order("created_at", { ascending: false })

      // Filtrar por vista
      if (activeView === "today") {
        const today = new Date().toISOString().split("T")[0]
        query = query.gte("clock_in_time", `${today}T00:00:00`).lte("clock_in_time", `${today}T23:59:59`)
      }

      // Aplicar filtros
      if (selectedEmployee !== "all") {
        query = query.eq("user_id", selectedEmployee)
      }

      if (selectedWorkCenter !== "all") {
        query = query.eq("work_center_id", selectedWorkCenter)
      }

      const { data: records, error } = await query

      if (error) throw error

      const { data: profiles } = await supabase
        .from("profiles")
        .select("id, full_name, email")
        .eq("company_id", companyId)

      const profilesMap = new Map(profiles?.map((p) => [p.id, p]) || [])
      const centersMap = new Map(centers?.map((c) => [c.id, c]) || [])

      const mappedRecords =
        records?.map((record: any) => ({
          id: record.id,
          user_id: record.user_id,
          work_center_id: record.work_center_id,
          check_in: record.clock_in_time,
          check_out: record.clock_out_time,
          date: record.clock_in_time?.split("T")[0] || "",
          total_hours: record.total_hours,
          status: record.clock_out_time ? "finished" : "working",
          work_center: centersMap.get(record.work_center_id) || { name: "Centro desconocido", address: "" },
          employee: profilesMap.get(record.user_id) || { full_name: "Usuario desconocido", email: "" },
        })) || []

      setTimeRecords(mappedRecords)
    } catch (error) {
      console.error("Error fetching schedule data:", error)
    } finally {
      setIsLoading(false)
    }
  }

  const handleCheckIn = async (employeeId: string, workCenterId: string) => {
    const supabase = createClient()

    try {
      if (!workCenterId) {
        alert("Debes seleccionar un centro de trabajo")
        return
      }

      const companyId = await getCurrentUserCompany()
      const now = new Date().toISOString()

      // Verificar si ya tiene un registro activo
      const { data: existingRecord } = await supabase
        .from("time_records")
        .select("*")
        .eq("user_id", employeeId)
        .eq("company_id", companyId)
        .is("clock_out_time", null)
        .order("clock_in_time", { ascending: false })
        .limit(1)
        .single()

      if (existingRecord) {
        alert("El empleado ya tiene un registro activo. Debe fichar la salida primero.")
        return
      }

      const { error } = await supabase.from("time_records").insert({
        user_id: employeeId,
        work_center_id: workCenterId,
        company_id: companyId,
        clock_in_time: now,
        created_at: now,
      })

      if (error) throw error

      await fetchData()
      alert("Entrada registrada correctamente")
    } catch (error) {
      console.error("Error checking in:", error)
      alert("Error al registrar la entrada")
    }
  }

  const handleCheckOut = async (recordId: string) => {
    const supabase = createClient()

    try {
      const now = new Date().toISOString()

      // Calcular horas trabajadas
      const record = timeRecords.find((r) => r.id === recordId)
      if (!record) return

      const checkIn = new Date(record.check_in)
      const checkOut = new Date(now)
      const diffMs = checkOut.getTime() - checkIn.getTime()
      const diffMinutes = Math.floor(diffMs / (1000 * 60))
      const hours = Math.floor(diffMinutes / 60)
      const minutes = diffMinutes % 60

      const { error } = await supabase
        .from("time_records")
        .update({
          clock_out_time: now,
          total_hours: diffMinutes / 60,
        })
        .eq("id", recordId)

      if (error) throw error

      await fetchData()
      alert("Salida registrada correctamente")
    } catch (error) {
      console.error("Error checking out:", error)
      alert("Error al registrar la salida")
    }
  }

  const formatTime = (dateString: string) => {
    return new Date(dateString).toLocaleTimeString("es-ES", {
      hour: "2-digit",
      minute: "2-digit",
    })
  }

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString("es-ES", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    })
  }

  const getStatusBadge = (status: string, checkOut: string | null) => {
    if (checkOut) {
      return (
        <Badge variant="secondary" className="bg-green-100 text-green-800">
          Finalizado
        </Badge>
      )
    }
    return (
      <Badge variant="default" className="bg-blue-100 text-blue-800">
        En trabajo
      </Badge>
    )
  }

  const exportToCSV = () => {
    if (timeRecords.length === 0) {
      alert("No hay registros para exportar")
      return
    }

    // Preparar datos para CSV
    const headers = ["Fecha", "Empleado", "Email", "Centro de Trabajo", "Entrada", "Salida", "Total Horas", "Estado"]

    const rows = timeRecords.map((record) => [
      formatDate(record.check_in),
      record.employee?.full_name || "Desconocido",
      record.employee?.email || "",
      record.work_center?.name || "Desconocido",
      formatTime(record.check_in),
      record.check_out ? formatTime(record.check_out) : "En trabajo",
      record.total_hours ? `${record.total_hours}h` : "-",
      record.check_out ? "Finalizado" : "En trabajo",
    ])

    // Crear CSV
    const csvContent = [headers.join(","), ...rows.map((row) => row.map((cell) => `"${cell}"`).join(","))].join("\n")

    // Descargar archivo
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" })
    const link = document.createElement("a")
    const url = URL.createObjectURL(blob)

    const fileName = `horarios_${activeView === "today" ? "hoy" : "historial"}_${new Date().toISOString().split("T")[0]}.csv`

    link.setAttribute("href", url)
    link.setAttribute("download", fileName)
    link.style.visibility = "hidden"
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  const calculateWorkedHours = (checkIn: string, checkOut: string | null) => {
    if (!checkOut) return "En curso"

    const start = new Date(checkIn)
    const end = new Date(checkOut)
    const diffMs = end.getTime() - start.getTime()
    const diffMinutes = Math.floor(diffMs / (1000 * 60))
    const hours = Math.floor(diffMinutes / 60)
    const minutes = diffMinutes % 60

    return `${hours}h ${minutes}m`
  }

  useEffect(() => {
    fetchData()
  }, [activeView, selectedEmployee, selectedWorkCenter])

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-8">
        <div className="text-center space-y-3">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
          <p className="text-gray-600">Cargando horarios...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header con filtros */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <CardTitle className="text-lg">Control de Horarios</CardTitle>
              <CardDescription>Gestiona las entradas y salidas de los empleados</CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={exportToCSV}>
                <Download className="h-4 w-4 mr-1" />
                Exportar
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-2">
              <Label htmlFor="employee-filter">Filtrar por empleado</Label>
              <Select value={selectedEmployee} onValueChange={setSelectedEmployee}>
                <SelectTrigger>
                  <SelectValue placeholder="Todos los empleados" />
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
              <Label htmlFor="center-filter">Filtrar por centro</Label>
              <Select value={selectedWorkCenter} onValueChange={setSelectedWorkCenter}>
                <SelectTrigger>
                  <SelectValue placeholder="Todos los centros" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos los centros</SelectItem>
                  {workCenters.map((center) => (
                    <SelectItem key={center.id} value={center.id}>
                      {center.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Vista</Label>
              <Tabs value={activeView} onValueChange={(v: any) => setActiveView(v)}>
                <TabsList className="grid w-full grid-cols-2">
                  <TabsTrigger value="today" className="text-xs">
                    <CalendarIcon className="h-3 w-3 mr-1" />
                    Hoy
                  </TabsTrigger>
                  <TabsTrigger value="history" className="text-xs">
                    <Clock className="h-3 w-3 mr-1" />
                    Historial
                  </TabsTrigger>
                </TabsList>
              </Tabs>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Estadísticas rápidas */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <Users className="h-8 w-8 text-blue-500" />
              <div>
                <p className="text-2xl font-bold">{timeRecords.filter((r) => !r.check_out).length}</p>
                <p className="text-sm text-gray-600">En trabajo</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <CheckCircle className="h-8 w-8 text-green-500" />
              <div>
                <p className="text-2xl font-bold">{timeRecords.filter((r) => r.check_out).length}</p>
                <p className="text-sm text-gray-600">Finalizados</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <Clock className="h-8 w-8 text-orange-500" />
              <div>
                <p className="text-2xl font-bold">{timeRecords.length}</p>
                <p className="text-sm text-gray-600">Total registros</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <MapPin className="h-8 w-8 text-purple-500" />
              <div>
                <p className="text-2xl font-bold">{new Set(timeRecords.map((r) => r.work_center_id)).size}</p>
                <p className="text-sm text-gray-600">Centros activos</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Registros de tiempo */}
      <Card>
        <CardHeader>
          <CardTitle>Registros de Tiempo</CardTitle>
          <CardDescription>{activeView === "today" ? "Registros de hoy" : "Historial completo"}</CardDescription>
        </CardHeader>
        <CardContent>
          {timeRecords.length === 0 ? (
            <div className="text-center py-8">
              <Clock className="h-12 w-12 text-gray-400 mx-auto mb-4" />
              <p className="text-gray-600">No hay registros de tiempo</p>
              <p className="text-sm text-gray-500 mt-2">
                {activeView === "today"
                  ? "Los empleados aparecerán aquí cuando fichen la entrada"
                  : "No hay registros en el historial"}
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {timeRecords.map((record) => (
                <div key={record.id} className="flex items-center justify-between p-4 border rounded-lg">
                  <div className="flex items-center gap-4 flex-1">
                    <div className="w-10 h-10 bg-blue-100 rounded-full flex items-center justify-center">
                      <Users className="h-5 w-5 text-blue-600" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <p className="font-medium truncate">{record.employee?.full_name}</p>
                        {getStatusBadge(record.status, record.check_out)}
                      </div>
                      <p className="text-sm text-gray-500 truncate">{record.employee?.email}</p>
                      <div className="flex flex-wrap gap-4 mt-2 text-xs text-gray-600">
                        <div className="flex items-center gap-1">
                          <MapPin className="h-3 w-3" />
                          <span className="font-medium">{record.work_center?.name || "Centro desconocido"}</span>
                        </div>
                        <div className="flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          <span>Entrada: {formatTime(record.check_in)}</span>
                        </div>
                        {record.check_out && (
                          <div className="flex items-center gap-1">
                            <Square className="h-3 w-3" />
                            <span>Salida: {formatTime(record.check_out)}</span>
                          </div>
                        )}
                        <div className="flex items-center gap-1 font-bold text-green-600">
                          <Clock className="h-3 w-3" />
                          <span>{calculateWorkedHours(record.check_in, record.check_out)}</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {!record.check_out && (
                    <Button size="sm" onClick={() => handleCheckOut(record.id)} className="flex-shrink-0">
                      <Square className="h-4 w-4 mr-1" />
                      Fichar Salida
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Fichaje rápido para administradores */}
      <Card>
        <CardHeader>
          <CardTitle>Fichaje Rápido</CardTitle>
          <CardDescription>Registra entradas manualmente para los empleados</CardDescription>
        </CardHeader>
        <CardContent>
          {workCenters.length === 0 ? (
            <div className="text-center py-8 text-gray-500">
              <MapPin className="h-12 w-12 mx-auto mb-4 opacity-50" />
              <p>No hay centros de trabajo disponibles</p>
              <p className="text-sm mt-2">Crea un centro de trabajo primero</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {employees.map((employee) => {
                const selectedCenter = employeeWorkCenters[employee.id] || workCenters[0]?.id

                return (
                  <div key={employee.id} className="flex items-center justify-between p-3 border rounded-lg">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 bg-gray-100 rounded-full flex items-center justify-center">
                        <Users className="h-4 w-4 text-gray-600" />
                      </div>
                      <div>
                        <p className="font-medium text-sm">{employee.full_name}</p>
                        <p className="text-xs text-gray-500">{employee.email}</p>
                      </div>
                    </div>

                    <div className="flex gap-2">
                      <Select
                        value={selectedCenter}
                        onValueChange={(value) => {
                          setEmployeeWorkCenters((prev) => ({
                            ...prev,
                            [employee.id]: value,
                          }))
                        }}
                      >
                        <SelectTrigger className="w-32">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {workCenters.map((center) => (
                            <SelectItem key={center.id} value={center.id}>
                              {center.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>

                      <Button size="sm" onClick={() => handleCheckIn(employee.id, selectedCenter)}>
                        <Play className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
