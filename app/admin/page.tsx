"use client"

import { useState, useEffect, useCallback, useRef } from "react"
import { createClient } from "@/lib/supabase/client"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { HolidaysPanel } from "@/components/admin/holidays-panel"
import { RotationPanel } from "@/components/admin/rotation-panel"
import { CalendarDays, CalendarClock } from "lucide-react"
import {
  UserX,
  Users,
  Building2,
  LogOut,
  Plus,
  Clock,
  Calendar,
  BarChart3,
  MapPin,
  Menu,
  X,
  FileEdit,
  Settings,
  DollarSign,
  Shield,
  Clipboard,
  Bell,
} from "lucide-react"
import { deactivateEmployee, getActiveEmployees } from "@/lib/employee-actions"
import { WorkCentersTab } from "@/components/admin/work-centers-tab"
import { ManualEmployeeForm } from "@/components/manual-employee-form"
import { ScheduleManagement } from "@/components/schedule-management"
import Link from "next/link"
import { VacationManagementTab } from "@/components/admin/vacation-management-tab"
import { TimeRecordsTab } from "@/components/admin/time-records-tab"
import { useCompany } from "@/lib/company-context"
import { CompanySwitcher } from "@/components/company-switcher"
import { AdminNotifications } from "@/components/admin/admin-notifications"
import { Capacitor } from "@capacitor/core"
import { FCMNativeInitializer } from "@/components/fcm-native-initializer"
import { CompanySettingsTab } from "@/components/admin/company-settings-tab" // Replace CompanyManagementTab with CompanySettingsTab
import { CorrectionRequestsReviewTab } from "@/components/admin/correction-requests-review-tab"
import { ToleranceSettingsTab } from "@/components/admin/tolerance-settings-tab"
import { OvertimeManagementTab } from "@/components/admin/overtime-management-tab"
import { OvertimePolicySettings } from "@/components/admin/overtime-policy-settings"
import { AuditLogPanel } from "@/components/admin/audit-log-panel"
import { InspectionRecordsTab } from "@/components/admin/inspection-records-tab" // Import InspectionRecordsTab
import { EmployeeSchedulesTab } from "@/components/admin/employee-schedules-tab" // Import EmployeeSchedulesTab
import { CompanyHeader } from "@/components/company-header"
import { AdminNotificationCenter } from "@/components/admin/admin-notification-center"
import { useRouter } from "next/navigation"

console.log("[v0] Admin page - Platform detection:", {
  isNative: Capacitor.isNativePlatform(),
  platform: Capacitor.getPlatform(),
})

export default function AdminPage() {
  const router = useRouter()
  const [employees, setEmployees] = useState<any[]>([])
  const [workCenters, setWorkCenters] = useState<any[]>([])
  const [timeRecords, setTimeRecords] = useState<any[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [companyInfo, setCompanyInfo] = useState<{ company_name: string } | null>(null)
  const [companySettings, setCompanySettings] = useState<any>(null)
  const [activeTab, setActiveTab] = useState("dashboard")
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [adminId, setAdminId] = useState<string>("")
  const [stats, setStats] = useState({
    activeRecords: 0,
    onVacation: 0,
    totalRecords: 0,
    completedRecords: 0,
  })
  const [recentActivity, setRecentActivity] = useState<any[]>([])
  const [pendingRequests, setPendingRequests] = useState<any[]>([])
  const { selectedCompanyId, isLoading: companyLoading } = useCompany()
  const refreshTimeoutRef = useRef<NodeJS.Timeout | null>(null)

  const fetchData = useCallback(
    async (skipLoading = false) => {
      const supabase = createClient()
      if (!skipLoading) {
        setIsLoading(true)
      }

      try {
        const {
          data: { user },
        } = await supabase.auth.getUser()

        if (!user) {
          router.push("/login")
          return
        }

        if (!selectedCompanyId) {
          setIsLoading(false)
          return
        }

        const { data: profileData } = await supabase
          .from("profiles")
          .select("role, company_id")
          .eq("id", user.id)
          .eq("company_id", selectedCompanyId)
          .single()

        if (!profileData) {
          router.push("/login")
          return
        }

        const normalizedRole = profileData.role?.toLowerCase().trim()

        if (normalizedRole !== "admin") {
          router.push("/employee")
          return
        }

        setAdminId(user.id)

        const companyId = selectedCompanyId

        const { data: company } = await supabase.from("companies").select("*").eq("id", companyId).single()

        setCompanyInfo(company)
        setCompanySettings(company)

        const employeesData = await getActiveEmployees(companyId)
        setEmployees(employeesData)

        const { data: centers } = await supabase
          .from("work_centers")
          .select("*")
          .eq("company_id", companyId)
          .order("name")

        setWorkCenters(centers || [])

        const { count: activeCount } = await supabase
          .from("time_records")
          .select("*", { count: "exact", head: true })
          .eq("company_id", companyId)
          .is("clock_out_time", null)

        const { count: totalCount } = await supabase
          .from("time_records")
          .select("*", { count: "exact", head: true })
          .eq("company_id", companyId)

        const { count: completedCount } = await supabase
          .from("time_records")
          .select("*", { count: "exact", head: true })
          .eq("company_id", companyId)
          .not("clock_out_time", "is", null)

        const today = new Date().toISOString().split("T")[0]
        const { count: vacationCount } = await supabase
          .from("vacation_requests")
          .select("*", { count: "exact", head: true })
          .eq("company_id", companyId)
          .eq("status", "approved")
          .lte("start_date", today)
          .gte("end_date", today)

        setStats({
          activeRecords: activeCount || 0,
          onVacation: vacationCount || 0,
          totalRecords: totalCount || 0,
          completedRecords: completedCount || 0,
        })

        const twentyFourHoursAgo = new Date()
        twentyFourHoursAgo.setHours(twentyFourHoursAgo.getHours() - 24)

        const { data: recentRecords } = await supabase
          .from("time_records")
          .select(
            `
          id,
          clock_in_time,
          clock_out_time,
          user_id,
          work_center_id
        `,
          )
          .eq("company_id", companyId)
          .gte("clock_in_time", twentyFourHoursAgo.toISOString())
          .order("clock_in_time", { ascending: false })
          .limit(10)

        const { data: profiles } = await supabase.from("profiles").select("id, full_name").eq("company_id", companyId)

        const profilesMap = new Map(profiles?.map((p) => [p.id, p]) || [])
        const centersMap = new Map(centers?.map((c) => [c.id, c]) || [])

        const mappedRecentRecords =
          recentRecords?.map((record: any) => ({
            ...record,
            profiles: profilesMap.get(record.user_id) || { full_name: "Usuario desconocido" },
            work_centers: centersMap.get(record.work_center_id) || { name: "Centro desconocido" },
          })) || []

        setRecentActivity(mappedRecentRecords)

        const { data: pendingVacations } = await supabase
          .from("vacation_requests")
          .select(
            `
          id,
          start_date,
          end_date,
          days_count,
          user_id
        `,
          )
          .eq("company_id", companyId)
          .eq("status", "pending")
          .order("created_at", { ascending: false })
          .limit(10)

        const mappedPendingRequests =
          pendingVacations?.map((request: any) => ({
            ...request,
            profiles: profilesMap.get(request.user_id) || { full_name: "Usuario desconocido" },
          })) || []

        setPendingRequests(mappedPendingRequests)

        const { data: records, error: recordsError } = await supabase
          .from("time_records")
          .select("*")
          .eq("company_id", companyId)
          .order("clock_in_time", { ascending: false })

        if (recordsError) {
          console.error("Error al obtener registros de tiempo:", recordsError.message)
          setTimeRecords([])
        } else {
          const mappedRecords =
            records?.map((record: any) => ({
              ...record,
              profiles: profilesMap.get(record.user_id) || { full_name: "Usuario desconocido" },
              work_centers: centersMap.get(record.work_center_id) || { name: "Centro desconocido" },
            })) || []

          setTimeRecords(mappedRecords)
        }
      } catch (error) {
        console.error("Error fetching data:", error)
      } finally {
        if (!skipLoading) {
          setIsLoading(false)
        }
      }
    },
    [selectedCompanyId, router],
  )

  const handleDeactivate = async (employeeId: string, employeeName: string, employeeEmail: string) => {
    if (!confirm(`¿Estás seguro de que quieres desactivar a ${employeeName} (${employeeEmail})?`)) return

    const result = await deactivateEmployee(employeeId, employeeEmail)

    if (result.success) {
      alert("Empleado desactivado correctamente")
      await fetchData()
    } else {
      alert("Error al desactivar empleado")
    }
  }

  const handleSignOut = async () => {
    const supabase = createClient()
    await supabase.auth.signOut()
    router.push("/login")
  }

  const handleVacationRequest = async (requestId: string, action: "approved" | "rejected") => {
    const supabase = createClient()

    try {
      const { error } = await supabase
        .from("vacation_requests")
        .update({
          status: action,
          reviewed_at: new Date().toISOString(),
          reviewed_by: adminId,
        })
        .eq("id", requestId)

      if (error) throw error

      alert(action === "approved" ? "Solicitud aprobada" : "Solicitud rechazada")
      await fetchData()
    } catch (error) {
      console.error("Error updating vacation request:", error)
      alert("Error al procesar la solicitud")
    }
  }

  useEffect(() => {
    if (selectedCompanyId && !companyLoading) {
      fetchData()
    }
  }, [selectedCompanyId, companyLoading, fetchData])

  // Suscripción en tiempo real a cambios en time_records
  useEffect(() => {
    if (!selectedCompanyId || companyLoading) return

    const supabase = createClient()

    // Suscripción a cambios en time_records
    const channel = supabase
      .channel(`time_records_changes_${selectedCompanyId}`)
      .on(
        "postgres_changes",
        {
          event: "*", // INSERT, UPDATE, DELETE
          schema: "public",
          table: "time_records",
          filter: `company_id=eq.${selectedCompanyId}`,
        },
        (payload) => {
          // Limpiar timeout anterior si existe (debounce)
          if (refreshTimeoutRef.current) {
            clearTimeout(refreshTimeoutRef.current)
          }

          // Refrescar datos cuando hay cambios (con un pequeño delay para evitar múltiples refrescos)
          refreshTimeoutRef.current = setTimeout(() => {
            fetchData(true)
          }, 1000)
        },
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          console.log("[v0] ✅ Suscripción activa")
        } else if (status === "CHANNEL_ERROR") {
          // No mostrar error, solo logging silencioso
          console.log("[v0] ⚠️ Error temporal en canal Realtime, reintentando...")
        } else if (status === "TIMED_OUT") {
          console.log("[v0] ⏱️ Timeout en conexión Realtime, reintentando...")
        }
      })

    // Limpiar suscripción y timeout al desmontar
    return () => {
      if (refreshTimeoutRef.current) {
        clearTimeout(refreshTimeoutRef.current)
        refreshTimeoutRef.current = null
      }
      supabase.removeChannel(channel)
    }
  }, [selectedCompanyId, companyLoading, fetchData])

  if (isLoading || companyLoading) {
    return (
      <div className="flex min-h-svh items-center justify-center bg-gradient-to-br from-blue-50 via-background to-cyan-50">
        <div className="text-center space-y-4">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-r from-blue-500 to-cyan-500 shadow-lg">
            <div className="animate-spin rounded-full h-10 w-10 border-4 border-white border-t-transparent"></div>
          </div>
          <div>
            <h2 className="text-xl font-bold text-gray-900">Cargando Panel de Administración</h2>
            <p className="mt-2 text-sm text-muted-foreground">Obteniendo información de la empresa...</p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50 overflow-x-hidden">
      <CompanyHeader />

      <div className="border-b bg-gradient-to-r from-blue-600 via-blue-500 to-cyan-500 shadow-lg sticky top-0 z-50">
        <div className="container mx-auto px-3 py-3 sm:p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Button
                variant="ghost"
                size="icon"
                className="md:hidden text-white hover:bg-white/20"
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              >
                {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </Button>
              <h1 className="text-lg font-semibold leading-4 text-white">Panel Admin</h1>
            </div>

            <div className="flex items-center gap-2">
              <CompanySwitcher />
              {adminId && <AdminNotifications userId={adminId} />}
              <Button
                variant="outline"
                size="sm"
                onClick={handleSignOut}
                className="bg-white/10 text-white border-white/20 hover:bg-white/20"
              >
                <LogOut className="h-4 w-4" />
                <span className="hidden sm:inline ml-1">Salir</span>
              </Button>
            </div>
          </div>
        </div>
      </div>

      {mobileMenuOpen && (
        <div className="md:hidden border-b bg-gradient-to-r from-blue-600 via-blue-500 to-cyan-500 shadow-lg">
          <div className="container mx-auto px-3 py-3 sm:p-4 space-y-2">
            <Button
              variant={activeTab === "dashboard" ? "default" : "ghost"}
              className="w-full justify-start bg-white/10 text-white hover:bg-white/20 data-[state=active]:bg-white data-[state=active]:text-blue-600"
              onClick={() => {
                setActiveTab("dashboard")
                setMobileMenuOpen(false)
              }}
            >
              <BarChart3 className="h-4 w-4 mr-2" />
              Dashboard
            </Button>
            <Button
              variant={activeTab === "employees" ? "default" : "ghost"}
              className="w-full justify-start bg-white/10 text-white hover:bg-white/20 data-[state=active]:bg-white data-[state=active]:text-blue-600"
              onClick={() => {
                setActiveTab("employees")
                setMobileMenuOpen(false)
              }}
            >
              <Users className="h-4 w-4 mr-2" />
              Empleados
            </Button>
            <Button
              variant={activeTab === "work-centers" ? "default" : "ghost"}
              className="w-full justify-start bg-white/10 text-white hover:bg-white/20 data-[state=active]:bg-white data-[state=active]:text-blue-600"
              onClick={() => {
                setActiveTab("work-centers")
                setMobileMenuOpen(false)
              }}
            >
              <MapPin className="h-4 w-4 mr-2" />
              Centros Trabajo
            </Button>
            <Button
              variant={activeTab === "schedule" ? "default" : "ghost"}
              className="w-full justify-start bg-white/10 text-white hover:bg-white/20 data-[state=active]:bg-white data-[state=active]:text-blue-600"
              onClick={() => {
                setActiveTab("schedule")
                setMobileMenuOpen(false)
              }}
            >
              <Clock className="h-4 w-4 mr-2" />
              Horarios
            </Button>
            <Button
              variant={activeTab === "vacations" ? "default" : "ghost"}
              className="w-full justify-start bg-white/10 text-white hover:bg-white/20 data-[state=active]:bg-white data-[state=active]:text-blue-600"
              onClick={() => {
                setActiveTab("vacations")
                setMobileMenuOpen(false)
              }}
            >
              <Calendar className="h-4 w-4 mr-2" />
              Vacaciones
            </Button>
            <Button
              variant={activeTab === "time-records" ? "default" : "ghost"}
              className="w-full justify-start bg-white/10 text-white hover:bg-white/20 data-[state=active]:bg-white data-[state=active]:text-blue-600"
              onClick={() => {
                setActiveTab("time-records")
                setMobileMenuOpen(false)
              }}
            >
              <BarChart3 className="h-4 w-4 mr-2" />
              Registros
            </Button>
            <Button
              variant={activeTab === "overtime" ? "default" : "ghost"}
              className="w-full justify-start bg-white/10 text-white hover:bg-white/20 data-[state=active]:bg-white data-[state=active]:text-blue-600"
              onClick={() => {
                setActiveTab("overtime")
                setMobileMenuOpen(false)
              }}
            >
              <DollarSign className="h-4 w-4 mr-2" />
              H. Extras
            </Button>
            <Button
              variant={activeTab === "corrections" ? "default" : "ghost"}
              className="w-full justify-start bg-white/10 text-white hover:bg-white/20 data-[state=active]:bg-white data-[state=active]:text-blue-600"
              onClick={() => {
                setActiveTab("corrections")
                setMobileMenuOpen(false)
              }}
            >
              <FileEdit className="h-4 w-4 mr-2" />
              Correcciones
            </Button>
            <Button
              variant={activeTab === "notifications" ? "default" : "ghost"}
              className="w-full justify-start bg-white/10 text-white hover:bg-white/20 data-[state=active]:bg-white data-[state=active]:text-blue-600"
              onClick={() => {
                setActiveTab("notifications")
                setMobileMenuOpen(false)
              }}
            >
              <Bell className="h-4 w-4 mr-2" />
              Notificaciones
            </Button>
            <Button
              variant={activeTab === "tolerance" ? "default" : "ghost"}
              className="w-full justify-start bg-white/10 text-white hover:bg-white/20 data-[state=active]:bg-white data-[state=active]:text-blue-600"
              onClick={() => {
                setActiveTab("tolerance")
                setMobileMenuOpen(false)
              }}
            >
              <Settings className="h-4 w-4 mr-2" />
              Tolerancia
            </Button>
            {/* Add Inspection Button to Mobile Menu */}
            <Button
              variant={activeTab === "inspection" ? "default" : "ghost"}
              className="w-full justify-start bg-white/10 text-white hover:bg-white/20 data-[state=active]:bg-white data-[state=active]:text-blue-600"
              onClick={() => {
                setActiveTab("inspection")
                setMobileMenuOpen(false)
              }}
            >
              <Clipboard className="h-4 w-4 mr-2" />
              Inspección
            </Button>
            <Button
              variant={activeTab === "audit" ? "default" : "ghost"}
              className="w-full justify-start bg-white/10 text-white hover:bg-white/20 data-[state=active]:bg-white data-[state=active]:text-blue-600"
              onClick={() => {
                setActiveTab("audit")
                setMobileMenuOpen(false)
              }}
            >
              <Shield className="h-4 w-4 mr-2" />
              Auditoría
            </Button>
            <Button
              variant={activeTab === "company" ? "default" : "ghost"}
              className="w-full justify-start bg-white/10 text-white hover:bg-white/20 data-[state=active]:bg-white data-[state=active]:text-blue-600"
              onClick={() => {
                setActiveTab("company")
                setMobileMenuOpen(false)
              }}
            >
              <Building2 className="h-4 w-4 mr-2" />
              Empresa
            </Button>
            {/* Add Employee Schedules Button to Mobile Menu */}
            <Button
              variant={activeTab === "employee-schedules" ? "default" : "ghost"}
              className="w-full justify-start bg-white/10 text-white hover:bg-white/20 data-[state=active]:bg-white data-[state=active]:text-blue-600"
              onClick={() => {
                setActiveTab("employee-schedules")
                setMobileMenuOpen(false)
              }}
            >
              <Clock className="h-4 w-4 mr-2" />
              Horarios Empleados
            </Button>
          </div>
        </div>
      )}

      {adminId && Capacitor.isNativePlatform() && (
        <div className="hidden">
          <FCMNativeInitializer mode="background" />
        </div>
      )}

      <div className="container mx-auto px-3 py-4 sm:px-4 sm:py-6 space-y-4 sm:space-y-6 max-w-7xl">
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          {/* Tabs: 2 rows on mobile, full grid on md+ */}
          <TabsList className="grid w-full grid-cols-5 gap-1 p-1 rounded-lg h-auto bg-gradient-to-r from-slate-900 to-slate-800 md:grid-cols-16">
            <TabsTrigger
              value="dashboard"
              className="flex min-w-0 flex-col items-center gap-1.5 h-auto py-2.5 px-1.5 text-[11px] sm:text-xs data-[state=active]:bg-gradient-to-br data-[state=active]:from-blue-500 data-[state=active]:to-blue-600 data-[state=active]:text-white data-[state=active]:shadow-lg data-[state=active]:shadow-blue-500/50 bg-slate-800/50 text-slate-400 hover:bg-slate-700/50 hover:text-slate-200 transition-all duration-200"
            >
              <BarChart3 className="h-5 w-5" />
              <span className="hidden sm:inline">Dashboard</span>
              <span className="sm:hidden text-[10px]">Inicio</span>
            </TabsTrigger>
            <TabsTrigger
              value="employees"
              className="flex min-w-0 flex-col items-center gap-1.5 h-auto py-2.5 px-1.5 text-[11px] sm:text-xs data-[state=active]:bg-gradient-to-br data-[state=active]:from-blue-500 data-[state=active]:to-blue-600 data-[state=active]:text-white data-[state=active]:shadow-lg data-[state=active]:shadow-blue-500/50 bg-slate-800/50 text-slate-400 hover:bg-slate-700/50 hover:text-slate-200 transition-all duration-200"
            >
              <Users className="h-5 w-5" />
              <span className="hidden sm:inline">Empleados</span>
              <span className="sm:hidden text-[10px]">Empl.</span>
            </TabsTrigger>
            <TabsTrigger
              value="work-centers"
              className="flex min-w-0 flex-col items-center gap-1.5 h-auto py-2.5 px-1.5 text-[11px] sm:text-xs data-[state=active]:bg-gradient-to-br data-[state=active]:from-blue-500 data-[state=active]:to-blue-600 data-[state=active]:text-white data-[state=active]:shadow-lg data-[state=active]:shadow-blue-500/50 bg-slate-800/50 text-slate-400 hover:bg-slate-700/50 hover:text-slate-200 transition-all duration-200"
            >
              <MapPin className="h-5 w-5" />
              <span className="hidden sm:inline">Centros</span>
              <span className="sm:hidden text-[10px]">Ctros</span>
            </TabsTrigger>
            <TabsTrigger
              value="schedule"
              className="flex min-w-0 flex-col items-center gap-1.5 h-auto py-2.5 px-1.5 text-[11px] sm:text-xs data-[state=active]:bg-gradient-to-br data-[state=active]:from-blue-500 data-[state=active]:to-blue-600 data-[state=active]:text-white data-[state=active]:shadow-lg data-[state=active]:shadow-blue-500/50 bg-slate-800/50 text-slate-400 hover:bg-slate-700/50 hover:text-slate-200 transition-all duration-200"
            >
              <Clock className="h-5 w-5" />
              <span className="hidden sm:inline">Horarios</span>
              <span className="sm:hidden text-[10px]">Hora</span>
            </TabsTrigger>
            <TabsTrigger
              value="employee-schedules"
              className="flex min-w-0 flex-col items-center gap-1.5 h-auto py-2.5 px-1.5 text-[11px] sm:text-xs data-[state=active]:bg-gradient-to-br data-[state=active]:from-blue-500 data-[state=active]:to-blue-600 data-[state=active]:text-white data-[state=active]:shadow-lg data-[state=active]:shadow-blue-500/50 bg-slate-800/50 text-slate-400 hover:bg-slate-700/50 hover:text-slate-200 transition-all duration-200"
            >
              <Users className="h-5 w-5" />
              <span className="hidden sm:inline">H. Empleados</span>
              <span className="sm:hidden text-[10px]">H.Emp</span>
            </TabsTrigger>
            <TabsTrigger
              value="vacations"
              className="flex min-w-0 flex-col items-center gap-1.5 h-auto py-2.5 px-1.5 text-[11px] sm:text-xs data-[state=active]:bg-gradient-to-br data-[state=active]:from-blue-500 data-[state=active]:to-blue-600 data-[state=active]:text-white data-[state=active]:shadow-lg data-[state=active]:shadow-blue-500/50 bg-slate-800/50 text-slate-400 hover:bg-slate-700/50 hover:text-slate-200 transition-all duration-200"
            >
              <Calendar className="h-5 w-5" />
              <span className="hidden sm:inline">Vacaciones</span>
              <span className="sm:hidden text-[10px]">Vac.</span>
            </TabsTrigger>
            <TabsTrigger
              value="time-records"
              className="flex min-w-0 flex-col items-center gap-1.5 h-auto py-2.5 px-1.5 text-[11px] sm:text-xs data-[state=active]:bg-gradient-to-br data-[state=active]:from-blue-500 data-[state=active]:to-blue-600 data-[state=active]:text-white data-[state=active]:shadow-lg data-[state=active]:shadow-blue-500/50 bg-slate-800/50 text-slate-400 hover:bg-slate-700/50 hover:text-slate-200 transition-all duration-200"
            >
              <BarChart3 className="h-5 w-5" />
              <span className="hidden sm:inline">Registros</span>
              <span className="sm:hidden text-[10px]">Reg.</span>
            </TabsTrigger>
            <TabsTrigger
              value="overtime"
              className="flex min-w-0 flex-col items-center gap-1.5 h-auto py-2.5 px-1.5 text-[11px] sm:text-xs data-[state=active]:bg-gradient-to-br data-[state=active]:from-blue-500 data-[state=active]:to-blue-600 data-[state=active]:text-white data-[state=active]:shadow-lg data-[state=active]:shadow-blue-500/50 bg-slate-800/50 text-slate-400 hover:bg-slate-700/50 hover:text-slate-200 transition-all duration-200"
            >
              <DollarSign className="h-5 w-5" />
              <span className="hidden sm:inline">H. Extras</span>
              <span className="sm:hidden text-[10px]">Ext.</span>
            </TabsTrigger>
            <TabsTrigger
              value="corrections"
              className="flex min-w-0 flex-col items-center gap-1.5 h-auto py-2.5 px-1.5 text-[11px] sm:text-xs data-[state=active]:bg-gradient-to-br data-[state=active]:from-blue-500 data-[state=active]:to-blue-600 data-[state=active]:text-white data-[state=active]:shadow-lg data-[state=active]:shadow-blue-500/50 bg-slate-800/50 text-slate-400 hover:bg-slate-700/50 hover:text-slate-200 transition-all duration-200"
            >
              <FileEdit className="h-5 w-5" />
              <span className="hidden sm:inline">Correcciones</span>
              <span className="sm:hidden text-[10px]">Corr.</span>
            </TabsTrigger>
            <TabsTrigger
              value="notifications"
              className="flex min-w-0 flex-col items-center gap-1.5 h-auto py-2.5 px-1.5 text-[11px] sm:text-xs data-[state=active]:bg-gradient-to-br data-[state=active]:from-blue-500 data-[state=active]:to-blue-600 data-[state=active]:text-white data-[state=active]:shadow-lg data-[state=active]:shadow-blue-500/50 bg-slate-800/50 text-slate-400 hover:bg-slate-700/50 hover:text-slate-200 transition-all duration-200"
            >
              <Bell className="h-5 w-5" />
              <span className="hidden sm:inline">Avisos</span>
              <span className="sm:hidden text-[10px]">Avisos</span>
            </TabsTrigger>
            <TabsTrigger
              value="tolerance"
              className="flex min-w-0 flex-col items-center gap-1.5 h-auto py-2.5 px-1.5 text-[11px] sm:text-xs data-[state=active]:bg-gradient-to-br data-[state=active]:from-blue-500 data-[state=active]:to-blue-600 data-[state=active]:text-white data-[state=active]:shadow-lg data-[state=active]:shadow-blue-500/50 bg-slate-800/50 text-slate-400 hover:bg-slate-700/50 hover:text-slate-200 transition-all duration-200"
            >
              <Settings className="h-5 w-5" />
              <span className="hidden sm:inline">Tolerancia</span>
              <span className="sm:hidden text-[10px]">Tol.</span>
            </TabsTrigger>
                        <TabsTrigger
              value="rotation"
              className="flex min-w-0 flex-col items-center gap-1.5 h-auto py-2.5 px-1.5 text-[11px] sm:text-xs data-[state=active]:bg-gradient-to-br data-[state=active]:from-blue-500 data-[state=active]:to-blue-600 data-[state=active]:text-white data-[state=active]:shadow-lg data-[state=active]:shadow-blue-500/50 bg-slate-800/50 text-slate-400 hover:bg-slate-700/50 hover:text-slate-200 transition-all duration-200"
            >
              <CalendarClock className="h-4 w-4" />
              <span className="hidden sm:inline">Rotación</span>
              <span className="sm:hidden text-[10px]">Rot.</span>
            </TabsTrigger>
{/* Add Inspection TabTrigger */}
            <TabsTrigger
              value="inspection"
              className="flex min-w-0 flex-col items-center gap-1.5 h-auto py-2.5 px-1.5 text-[11px] sm:text-xs data-[state=active]:bg-gradient-to-br data-[state=active]:from-blue-500 data-[state=active]:to-blue-600 data-[state=active]:text-white data-[state=active]:shadow-lg data-[state=active]:shadow-blue-500/50 bg-slate-800/50 text-slate-400 hover:bg-slate-700/50 hover:text-slate-200 transition-all duration-200"
            >
              <Clipboard className="h-5 w-5" />
              <span className="hidden sm:inline">Inspección</span>
              <span className="sm:hidden text-[10px]">Insp.</span>
            </TabsTrigger>
            <TabsTrigger
              value="audit"
              className="flex min-w-0 flex-col items-center gap-1.5 h-auto py-2.5 px-1.5 text-[11px] sm:text-xs data-[state=active]:bg-gradient-to-br data-[state=active]:from-blue-500 data-[state=active]:to-blue-600 data-[state=active]:text-white data-[state=active]:shadow-lg data-[state=active]:shadow-blue-500/50 bg-slate-800/50 text-slate-400 hover:bg-slate-700/50 hover:text-slate-200 transition-all duration-200"
            >
              <Shield className="h-5 w-5" />
              <span className="hidden sm:inline">Auditoría</span>
              <span className="sm:hidden text-[10px]">Aud.</span>
            </TabsTrigger>
            <TabsTrigger
              value="company"
              className="flex min-w-0 flex-col items-center gap-1.5 h-auto py-2.5 px-1.5 text-[11px] sm:text-xs data-[state=active]:bg-gradient-to-br data-[state=active]:from-blue-500 data-[state=active]:to-blue-600 data-[state=active]:text-white data-[state=active]:shadow-lg data-[state=active]:shadow-blue-500/50 bg-slate-800/50 text-slate-400 hover:bg-slate-700/50 hover:text-slate-200 transition-all duration-200"
            >
              <Building2 className="h-5 w-5" />
              <span className="hidden sm:inline">Empresa</span>
              <span className="sm:hidden text-[10px]">Emp.</span>
            </TabsTrigger>
                      <TabsTrigger
              value="holidays"
              className="flex min-w-0 flex-col items-center gap-1.5 h-auto py-2.5 px-1.5 text-[11px] sm:text-xs data-[state=active]:bg-gradient-to-br data-[state=active]:from-blue-500 data-[state=active]:to-blue-600 data-[state=active]:text-white data-[state=active]:shadow-lg data-[state=active]:shadow-blue-500/50 bg-slate-800/50 text-slate-400 hover:bg-slate-700/50 hover:text-slate-200 transition-all duration-200"
            >
              <CalendarDays className="h-4 w-4" />
              <span className="hidden sm:inline">Festivos</span>
              <span className="sm:hidden text-[10px]">Fest.</span>
            </TabsTrigger>
          </TabsList>

          <TabsContent value="dashboard" className="space-y-6 mt-6">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <Card className="col-span-2 lg:col-span-1 text-card-foreground">
                <CardContent className="p-4">
                  <div className="flex items-center gap-3">
                    <Users className="h-6 w-6 text-blue-500" />
                    <div>
                      <p className="text-lg font-bold">{employees.length}</p>
                      <p className="text-xs text-gray-600">Empleados</p>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card className="col-span-2 lg:col-span-1 leading-3">
                <CardContent className="p-4">
                  <div className="space-y-3">
                    <div className="flex justify-between items-center">
                      <span className="text-sm text-gray-600">Total de registros</span>
                      <span className="text-lg font-bold">{stats.totalRecords}</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-sm text-gray-600">Finalizados</span>
                      <span className="text-lg font-bold text-green-600">{stats.completedRecords}</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-sm text-gray-600">En progreso</span>
                      <span className="text-lg font-bold text-orange-600">{stats.activeRecords}</span>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card className="col-span-2 lg:col-span-1">
                <CardContent className="p-4">
                  <div className="flex items-center gap-3">
                    <Clock className="h-6 w-6 text-orange-500" />
                    <div>
                      <p className="text-lg font-bold">{stats.activeRecords}</p>
                      <p className="text-xs text-gray-600">En Trabajo</p>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card className="col-span-2 lg:col-span-1">
                <CardContent className="p-4">
                  <div className="flex items-center gap-3">
                    <Calendar className="h-6 w-6 text-purple-500" />
                    <div>
                      <p className="text-lg font-bold">{stats.onVacation}</p>
                      <p className="text-xs text-gray-600">Vacaciones</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Clock className="h-5 w-5 text-blue-500" />
                    Actividad Reciente (24h)
                  </CardTitle>
                  <CardDescription className="text-xs">Últimas 24 horas</CardDescription>
                </CardHeader>
                <CardContent>
                  {recentActivity.length === 0 ? (
                    <div className="text-center py-8 text-gray-500 text-sm">
                      <Clock className="h-8 w-8 mx-auto mb-2 text-gray-400" />
                      <p>No hay actividad en las últimas 24 horas</p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {recentActivity.map((record) => {
                        const clockInTime = new Date(record.clock_in_time)
                        const timeStr = clockInTime.toLocaleTimeString("es-ES", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })
                        const dateStr = clockInTime.toLocaleDateString("es-ES", {
                          day: "2-digit",
                          month: "2-digit",
                        })
                        const isActive = !record.clock_out_time

                        return (
                          <div key={record.id} className="flex justify-between items-center p-3 border rounded-lg">
                            <div>
                              <p className="font-medium text-sm">{record.profiles?.full_name || "Usuario"}</p>
                              <p className="text-xs text-gray-500">
                                {dateStr} {timeStr} • {record.work_centers?.name || "Sin centro"}
                              </p>
                            </div>
                            <Badge variant={isActive ? "outline" : "secondary"} className="text-xs">
                              {isActive ? "En trabajo" : "Finalizado"}
                            </Badge>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Calendar className="h-5 w-5 text-yellow-500" />
                    Solicitudes Pendientes
                  </CardTitle>
                  <CardDescription className="text-xs">Vacaciones por aprobar</CardDescription>
                </CardHeader>
                <CardContent>
                  {pendingRequests.length === 0 ? (
                    <div className="text-center py-8 text-gray-500 text-sm">
                      <Calendar className="h-8 w-8 mx-auto mb-2 text-gray-400" />
                      <p>No hay solicitudes pendientes</p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {pendingRequests.map((request) => {
                        const startDate = new Date(request.start_date)
                        const endDate = new Date(request.end_date)
                        const dateRange = `${startDate.getDate()}/${startDate.getMonth() + 1} - ${endDate.getDate()}/${endDate.getMonth() + 1}`

                        return (
                          <div key={request.id} className="space-y-2 p-3 border rounded-lg">
                            <div className="flex justify-between items-start">
                              <div>
                                <p className="font-medium text-sm">{request.profiles?.full_name || "Usuario"}</p>
                                <p className="text-xs text-gray-500">
                                  {dateRange} • {request.days_count} días
                                </p>
                              </div>
                            </div>
                            <div className="flex gap-2">
                              <Button
                                size="sm"
                                className="h-7 text-xs flex-1"
                                onClick={() => handleVacationRequest(request.id, "approved")}
                              >
                                Aprobar
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 text-xs flex-1 bg-transparent"
                                onClick={() => handleVacationRequest(request.id, "rejected")}
                              >
                                Rechazar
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
          </TabsContent>

          <TabsContent value="employees" className="space-y-6 mt-6">
            <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-lg">Agregar Empleados</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <div className="w-6 h-6 bg-blue-100 rounded-full flex items-center justify-center">
                        <span className="text-blue-600 text-xs font-bold">1</span>
                      </div>
                      <h3 className="font-medium text-sm">Generar Código</h3>
                    </div>
                    <p className="text-xs text-gray-600">Crea un código de invitación</p>
                    <Button asChild size="sm" className="w-full">
                      <Link href="/admin/generate-code">
                        <Plus className="h-3 w-3 mr-1" />
                        Generar Código
                      </Link>
                    </Button>
                  </div>

                  <div className="space-y-2 pt-3 border-t">
                    <div className="flex items-center gap-2">
                      <div className="w-6 h-6 bg-green-100 rounded-full flex items-center justify-center flex-shrink-0">
                        <span className="text-green-600 text-xs font-bold">2</span>
                      </div>
                      <h3 className="font-medium text-sm">Agregar Manual</h3>
                    </div>
                    <ManualEmployeeForm onSuccess={fetchData} />
                  </div>
                </CardContent>
              </Card>

              <Card className="xl:col-span-2">
                <CardHeader className="pb-3">
                  <CardTitle className="text-lg">Empleados</CardTitle>
                  <CardDescription>{employees.length} empleados activos</CardDescription>
                </CardHeader>
                <CardContent>
                  {employees.length === 0 ? (
                    <div className="text-center py-8">
                      <Users className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                      <p className="text-gray-600 mb-2">No hay empleados</p>
                      <Button asChild size="sm">
                        <Link href="/admin/generate-code">Generar Primer Código</Link>
                      </Button>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {employees.map((employee) => (
                        <div key={employee.id} className="flex items-center justify-between p-3 border rounded-lg">
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <div className="w-8 h-8 bg-blue-100 rounded-full flex items-center justify-center flex-shrink-0">
                              <Users className="h-4 w-4 text-blue-600" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="font-medium text-sm truncate">{employee.full_name}</p>
                              <p className="text-xs text-gray-500 truncate">{employee.email}</p>
                              <div className="flex gap-1 mt-1">
                                <Badge variant="default" className="text-xs">
                                  {employee.role === "admin" ? "Admin" : "Emp"}
                                </Badge>
                                <Badge variant="secondary" className="text-xs">
                                  {employee.vacation_days_used}/{employee.vacation_days_per_year}d
                                </Badge>
                              </div>
                            </div>
                          </div>

                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleDeactivate(employee.id, employee.full_name, employee.email)}
                            className="flex-shrink-0 ml-2"
                          >
                            <UserX className="h-3 w-3" />
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          <TabsContent value="work-centers" className="space-y-6 mt-6">
            <WorkCentersTab workCenters={workCenters} userId={adminId} />
          </TabsContent>

          <TabsContent value="schedule" className="space-y-6 mt-6">
            <ScheduleManagement />
          </TabsContent>

          <TabsContent value="vacations" className="space-y-6 mt-6">
            <VacationManagementTab adminId={adminId} employees={employees} companyId={selectedCompanyId} />
          </TabsContent>

          <TabsContent value="time-records" className="space-y-6 mt-6">
            <TimeRecordsTab
              records={timeRecords}
              employees={employees}
              adminId={adminId}
              companyId={selectedCompanyId || ""}
              onRecordDeleted={(recordId) =>
                setTimeRecords((prev) => prev.filter((record) => record.id !== recordId))
              }
            />
          </TabsContent>

          <TabsContent value="overtime" className="space-y-6 mt-6">
            <Tabs defaultValue="management">
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="management">Gestión de H. Extras</TabsTrigger>
                <TabsTrigger value="policy">Configuración de Política</TabsTrigger>

          </TabsList>

              <TabsContent value="management" className="mt-4">
                <OvertimeManagementTab companyId={selectedCompanyId} adminId={adminId} />
              </TabsContent>

              <TabsContent value="policy" className="mt-4">
                <OvertimePolicySettings companyId={selectedCompanyId} />
              </TabsContent>
            </Tabs>
          </TabsContent>

          <TabsContent value="corrections" className="space-y-6 mt-6">
            <CorrectionRequestsReviewTab companyId={selectedCompanyId} adminId={adminId} />
          </TabsContent>

          <TabsContent value="notifications" className="space-y-6 mt-6">
            {adminId ? <AdminNotificationCenter userId={adminId} /> : null}
          </TabsContent>

          <TabsContent value="tolerance" className="space-y-6 mt-6">
            <ToleranceSettingsTab companyId={selectedCompanyId} adminId={adminId} />
          </TabsContent>

          {/* Add InspectionRecordsTab Content */}
          <TabsContent value="inspection" className="space-y-6 mt-6">
            <InspectionRecordsTab companyId={selectedCompanyId} adminId={adminId} />
          </TabsContent>

          <TabsContent value="audit" className="space-y-6 mt-6">
            <AuditLogPanel companyId={selectedCompanyId} />
          </TabsContent>

          <TabsContent value="company" className="space-y-6 mt-6">
            <CompanySettingsTab settings={companySettings} />
          </TabsContent>

          {/* Add EmployeeSchedulesTab Content */}
                    <TabsContent value="rotation" className="space-y-6 mt-6">
            <RotationPanel companyId={selectedCompanyId} adminId={adminId} />
          </TabsContent>
<TabsContent value="employee-schedules" className="space-y-6 mt-6">
            <EmployeeSchedulesTab companyId={selectedCompanyId} adminId={adminId} />
          </TabsContent>
                  <TabsContent value="holidays" className="space-y-6 mt-6">
            <HolidaysPanel />
          </TabsContent>
</Tabs>
      </div>
    </div>
  )
}
