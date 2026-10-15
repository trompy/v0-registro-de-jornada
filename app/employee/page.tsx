"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { createClient } from "@/lib/supabase/client"
import { ClockInOutCard } from "@/components/clock-in-out-card"
import { EffectiveScheduleToday } from "@/components/effective-schedule-today"
import { RotationCalendar } from "@/components/rotation-calendar"
import { RecentRecordsCard } from "@/components/recent-records-card"
import { LogOut, Clock, RefreshCw, Calendar, Settings, Shield, BarChart3, FileEdit } from "lucide-react"
import { Button } from "@/components/ui/button"
import { AutoClockSettings } from "@/components/auto-clock-settings"
import { SessionManager } from "@/components/session-manager"
import { MissedClockInChecker } from "@/components/missed-clock-in-checker"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { VacationRequestsTab } from "@/components/employee/vacation-requests-tab"
import { HoursSummaryTab } from "@/components/employee/hours-summary-tab"
import { BackgroundTrackingInitializer } from "@/components/background-tracking-initializer"
import { BatteryOptimizationGuide } from "@/components/battery-optimization-guide"
import { useCompany } from "@/lib/company-context"
import { CompanySwitcher } from "@/components/company-switcher"
import { AutoClockOutMonitor } from "@/components/auto-clock-out-monitor"
import { ClockInReminder } from "@/components/clock-in-reminder"
import { OnboardingPermissions } from "@/components/onboarding-permissions"
import { WhatsAppReminderSettings } from "@/components/employee/whatsapp-reminder-settings"
import { DniSettings } from "@/components/employee/dni-settings"
import { WhatsAppReminderMonitor } from "@/components/whatsapp-reminder-monitor"
import { FCMTokenManager } from "@/components/fcm-token-manager"
import { FCMNativeInitializer } from "@/components/fcm-native-initializer"
import { Capacitor } from "@capacitor/core"
import { PrivacySection } from "@/components/privacy-section"
import { CorrectionRequestForm } from "@/components/employee/correction-request-form"
import { CorrectionRequestsList } from "@/components/employee/correction-requests-list"
import { ComprehensiveReminderSystem } from "@/components/comprehensive-reminder-system"
import { MissedClockInReminder } from "@/components/missed-clock-in-reminder"
import { CompanyHeader } from "@/components/company-header"

export default function EmployeePage() {
  const router = useRouter()
  const supabase = createClient()
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [user, setUser] = useState<any>(null)
  const [profile, setProfile] = useState<any>(null)
  const [activeRecord, setActiveRecord] = useState<any>(null)
  const [recentRecords, setRecentRecords] = useState<any[]>([])
  const { selectedCompanyId, isLoading: companyLoading } = useCompany()
  const [consentRefreshKey, setConsentRefreshKey] = useState(0)
  const [correctionRefreshTrigger, setCorrectionRefreshTrigger] = useState(0)

  const loadData = async () => {
    try {
      console.log("[v0] ===== EMPLOYEE PAGE: Cargando datos =====")
      const {
        data: { user: currentUser },
      } = await supabase.auth.getUser()

      if (!currentUser) {
        console.log("[v0] ❌ EMPLOYEE: No hay usuario, redirigiendo a login")
        router.push("/login")
        return
      }

      setUser(currentUser)
      console.log("[v0] ✅ EMPLOYEE: Usuario encontrado:", currentUser.id)

      if (!selectedCompanyId) {
        console.log("[v0] ⚠️ EMPLOYEE: No hay empresa seleccionada")
        setLoading(false)
        return
      }

      const { data: profileData } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", currentUser.id)
        .eq("company_id", selectedCompanyId)
        .single()

      console.log("[v0] EMPLOYEE: Perfil completo:", JSON.stringify(profileData))
      console.log("[v0] EMPLOYEE: Rol exacto:", profileData?.role, "Tipo:", typeof profileData?.role)

      if (!profileData) {
        console.log("[v0] ❌ EMPLOYEE: No se encontró perfil")
        setProfile(null)
        setLoading(false)
        return
      }

      const normalizedRole = profileData.role?.toLowerCase().trim()
      console.log("[v0] EMPLOYEE: Rol normalizado:", normalizedRole)

      if (normalizedRole === "admin") {
        console.log("[v0] ⚠️ EMPLOYEE: Usuario es admin, redirigiendo a /admin")
        router.push("/admin")
        return
      }

      if (normalizedRole !== "employee") {
        console.log("[v0] ⚠️ EMPLOYEE: Rol no es employee ni admin:", normalizedRole, "- permitiendo acceso")
      }

      setProfile(profileData)
      console.log("[v0] ✅ EMPLOYEE: Perfil establecido correctamente")

      // Primero buscar registro sin clock_out (turno en curso - primera parte)
      const { data: openRecord } = await supabase
        .from("time_records")
        .select("*")
        .eq("user_id", currentUser.id)
        .eq("company_id", selectedCompanyId)
        .is("clock_out_time", null)
        .order("clock_in_time", { ascending: false })
        .limit(1)
        .single()

      let finalActiveRecord = openRecord

      // Si no hay registro abierto, buscar registro de HOY con turno partido en curso
      // (tiene afternoon_clock_in_time pero NO tiene afternoon_clock_out_time)
      if (!openRecord) {
        const today = new Date()
        today.setHours(0, 0, 0, 0)
        const todayISO = today.toISOString()

        const { data: splitShiftRecord } = await supabase
          .from("time_records")
          .select("*")
          .eq("user_id", currentUser.id)
          .eq("company_id", selectedCompanyId)
          .gte("clock_in_time", todayISO)
          .not("clock_out_time", "is", null)
          .not("afternoon_clock_in_time", "is", null)
          .is("afternoon_clock_out_time", null)
          .order("clock_in_time", { ascending: false })
          .limit(1)
          .single()

        if (splitShiftRecord) {
          console.log("[v0] ✅ Encontrado registro de turno partido pendiente de completar:", splitShiftRecord.id)
          finalActiveRecord = splitShiftRecord
        }
      }

      // Cargar registros recientes
      const { data: recentRecordsData, error: recentError } = await supabase
        .from("time_records")
        .select("*")
        .eq("user_id", currentUser.id)
        .eq("company_id", selectedCompanyId)
        .order("clock_in_time", { ascending: false })
        .limit(5)

      console.log("[v0] Registro activo:", finalActiveRecord?.id || "ninguno")
      console.log("[v0] Registros recientes:", recentRecordsData)
      if (recentError) {
        console.error("[v0] Error registros:", recentError)
      }

      setActiveRecord(finalActiveRecord)
      setRecentRecords(recentRecordsData || [])
    } catch (error) {
      console.error("[v0] Error loading data:", error)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  useEffect(() => {
    if (selectedCompanyId && !companyLoading) {
      loadData()
    }

    const intervalId = setInterval(() => {
      loadData()
    }, 30000)

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        loadData()
      }
    }

    document.addEventListener("visibilitychange", handleVisibilityChange)

    return () => {
      clearInterval(intervalId)
      document.removeEventListener("visibilitychange", handleVisibilityChange)
    }
  }, [selectedCompanyId, companyLoading])

  const handleRefresh = async () => {
    setRefreshing(true)
    await loadData()
  }

  const handleSignOut = async () => {
    await supabase.auth.signOut()
    router.push("/login")
  }

  const handleConsentChange = () => {
    console.log("[v0] Consentimiento cambiado, refrescando ClockInOutCard")
    setConsentRefreshKey((prev) => prev + 1)
  }

  const handleCorrectionSuccess = () => {
    setCorrectionRefreshTrigger((prev) => prev + 1)
  }

  if (loading || companyLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="text-center">
          <RefreshCw className="mx-auto h-8 w-8 animate-spin text-green-600" />
          <p className="mt-4 text-sm text-muted-foreground">Cargando...</p>
        </div>
      </div>
    )
  }

  if (!profile) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-red-50 via-background to-orange-50 p-6">
        <div className="w-full max-w-md space-y-6 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-white/20 backdrop-blur-sm">
            <Clock className="h-8 w-8 text-white" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-white">Control de Horas</h1>
            <p className="mt-4 text-muted-foreground">
              No se encontró tu perfil en la base de datos. Tu cuenta puede haber sido eliminada.
            </p>
          </div>
          <Button onClick={handleSignOut} className="w-full" size="lg">
            <LogOut className="mr-2 h-4 w-4" />
            Cerrar Sesión
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-background to-cyan-50">
      <CompanyHeader />

      <FCMNativeInitializer mode="headless" />

      <OnboardingPermissions />
      <SessionManager />
      {user && profile && <BackgroundTrackingInitializer userId={user.id} autoStart={true} />}
      {user && profile && <MissedClockInChecker userId={user.id} workCenterId={profile.work_center_id} />}
      {user && activeRecord && (
        <AutoClockOutMonitor userId={user.id} activeRecord={activeRecord} onClockOut={handleRefresh} />
      )}
      {user && selectedCompanyId && <ClockInReminder userId={user.id} companyId={selectedCompanyId} />}
      {user && selectedCompanyId && <WhatsAppReminderMonitor userId={user.id} companyId={selectedCompanyId} />}

      {user && selectedCompanyId && <ComprehensiveReminderSystem userId={user.id} companyId={selectedCompanyId} />}
      {user && selectedCompanyId && <MissedClockInReminder userId={user.id} companyId={selectedCompanyId} />}

      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-gradient-to-br from-[#2E9BFF] via-blue-600 to-[#1E6FD9] shadow-lg shadow-blue-500/25">
        {/* Destello decorativo */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="absolute -top-24 -right-12 h-56 w-56 rounded-full bg-white/10 blur-3xl" />
          <div className="absolute -bottom-20 left-[35%] h-40 w-40 rounded-full bg-white/10 blur-3xl" />
        </div>
        <div className="container relative mx-auto flex h-20 sm:h-24 items-center justify-between px-3 sm:px-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white shadow-md shadow-blue-900/20">
              {/* Logo de la APK: piezas azules */}
              <svg width="22" height="22" viewBox="0 0 432 432" fill="none" aria-hidden="true">
                <g transform="rotate(45 235 196)">
                  <rect x="164" y="182" width="142" height="28" fill="#62BCFF" />
                </g>
                <g transform="rotate(45 195.4 235.6)">
                  <rect x="124.4" y="221.6" width="142" height="28" fill="#62BCFF" />
                </g>
                <g transform="rotate(-45 255.2 175.8)">
                  <rect x="212.7" y="161.8" width="85" height="28" fill="#62BCFF" />
                </g>
                <g transform="rotate(-45 175.7 255.3)">
                  <rect x="133.2" y="241.3" width="85" height="28" fill="#62BCFF" />
                </g>
              </svg>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold tracking-tight text-white">Control de Horas</h1>
                <span className="rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-bold text-white ring-1 ring-white/30">
                  v4.0
                </span>
              </div>
              <p className="text-xs text-white/80">{profile.full_name}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <CompanySwitcher />
            <Button
              variant="ghost"
              size="sm"
              onClick={handleRefresh}
              disabled={refreshing}
              className="bg-white/20 hover:bg-white/30 text-white border-0"
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleSignOut}
              className="bg-white/20 hover:bg-white/30 text-white border-0"
            >
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="container mx-auto max-w-2xl px-3 py-6 sm:px-4 sm:py-8">
        <Tabs defaultValue="clock" className="w-full">
          <TabsList className="grid h-auto w-full grid-cols-6 gap-1.5 rounded-2xl bg-white/70 p-1.5 shadow-sm ring-1 ring-slate-200/80 backdrop-blur">
            <TabsTrigger
              value="clock"
              className="flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-2 rounded-xl px-1 sm:px-3 py-2.5 sm:py-3 text-[10px] sm:text-sm font-semibold text-slate-500 transition-all duration-200 hover:bg-white hover:text-slate-800 data-[state=active]:bg-gradient-to-b data-[state=active]:from-[#2E9BFF] data-[state=active]:to-[#1B84E8] data-[state=active]:text-white data-[state=active]:shadow-lg data-[state=active]:shadow-blue-500/35"
            >
              <Clock className="size-4 sm:size-5" />
              <span className="hidden sm:inline">Fichaje</span>
            </TabsTrigger>
            <TabsTrigger
              value="hours"
              className="flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-2 rounded-xl px-1 sm:px-3 py-2.5 sm:py-3 text-[10px] sm:text-sm font-semibold text-slate-500 transition-all duration-200 hover:bg-white hover:text-slate-800 data-[state=active]:bg-gradient-to-b data-[state=active]:from-[#2E9BFF] data-[state=active]:to-[#1B84E8] data-[state=active]:text-white data-[state=active]:shadow-lg data-[state=active]:shadow-blue-500/35"
            >
              <BarChart3 className="size-4 sm:size-5" />
              <span className="hidden sm:inline">Horas</span>
            </TabsTrigger>
            <TabsTrigger
              value="corrections"
              className="flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-2 rounded-xl px-1 sm:px-3 py-2.5 sm:py-3 text-[10px] sm:text-sm font-semibold text-slate-500 transition-all duration-200 hover:bg-white hover:text-slate-800 data-[state=active]:bg-gradient-to-b data-[state=active]:from-[#2E9BFF] data-[state=active]:to-[#1B84E8] data-[state=active]:text-white data-[state=active]:shadow-lg data-[state=active]:shadow-blue-500/35"
            >
              <FileEdit className="size-4 sm:size-5" />
              <span className="hidden sm:inline">Correcciones</span>
            </TabsTrigger>
            <TabsTrigger
              value="vacation"
              className="flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-2 rounded-xl px-1 sm:px-3 py-2.5 sm:py-3 text-[10px] sm:text-sm font-semibold text-slate-500 transition-all duration-200 hover:bg-white hover:text-slate-800 data-[state=active]:bg-gradient-to-b data-[state=active]:from-[#2E9BFF] data-[state=active]:to-[#1B84E8] data-[state=active]:text-white data-[state=active]:shadow-lg data-[state=active]:shadow-blue-500/35"
            >
              <Calendar className="size-4 sm:size-5" />
              <span className="hidden sm:inline">Vacaciones</span>
            </TabsTrigger>
            <TabsTrigger
              value="privacy"
              className="flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-2 rounded-xl px-1 sm:px-3 py-2.5 sm:py-3 text-[10px] sm:text-sm font-semibold text-slate-500 transition-all duration-200 hover:bg-white hover:text-slate-800 data-[state=active]:bg-gradient-to-b data-[state=active]:from-[#2E9BFF] data-[state=active]:to-[#1B84E8] data-[state=active]:text-white data-[state=active]:shadow-lg data-[state=active]:shadow-blue-500/35"
            >
              <Shield className="size-4 sm:size-5" />
              <span className="hidden sm:inline">Privacidad</span>
            </TabsTrigger>
            <TabsTrigger
              value="settings"
              className="flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-2 rounded-xl px-1 sm:px-3 py-2.5 sm:py-3 text-[10px] sm:text-sm font-semibold text-slate-500 transition-all duration-200 hover:bg-white hover:text-slate-800 data-[state=active]:bg-gradient-to-b data-[state=active]:from-[#2E9BFF] data-[state=active]:to-[#1B84E8] data-[state=active]:text-white data-[state=active]:shadow-lg data-[state=active]:shadow-blue-500/35"
            >
              <Settings className="size-4 sm:size-5" />
              <span className="hidden sm:inline">Ajustes</span>
            </TabsTrigger>
          </TabsList>

          <TabsContent value="clock" className="mt-4 animate-in fade-in-0 duration-300 sm:mt-6">
            <div className="flex flex-col gap-4 sm:gap-6">
                   <ClockInOutCard
                key={consentRefreshKey}
                activeRecord={activeRecord}
                userId={user.id}
                onClockChange={handleRefresh}
              />

              {user && <RotationCalendar companyId={selectedCompanyId} userId={user.id} />}

              <AutoClockSettings userId={user.id} />
              {/* {user && profile && <NativeTrackingController userId={user.id} companyId={profile.company_id} />} */}
              <BatteryOptimizationGuide />

              <RecentRecordsCard records={recentRecords} />
            </div>
          </TabsContent>

          <TabsContent value="hours" className="mt-4 animate-in fade-in-0 duration-300 sm:mt-6">
            <HoursSummaryTab userId={user.id} companyId={selectedCompanyId} />
          </TabsContent>

          <TabsContent value="corrections" className="mt-4 animate-in fade-in-0 duration-300 sm:mt-6">
            <div className="space-y-6">
              <CorrectionRequestForm
                userId={user.id}
                companyId={selectedCompanyId}
                onSuccess={handleCorrectionSuccess}
              />
              <div>
                <h3 className="text-lg font-semibold mb-3">Mis Solicitudes</h3>
                <CorrectionRequestsList
                  userId={user.id}
                  companyId={selectedCompanyId}
                  refreshTrigger={correctionRefreshTrigger}
                />
              </div>
            </div>
          </TabsContent>

          <TabsContent value="vacation" className="mt-4 animate-in fade-in-0 duration-300 sm:mt-6">
            <VacationRequestsTab userId={user.id} profile={profile} />
          </TabsContent>

          <TabsContent value="privacy" className="mt-4 animate-in fade-in-0 duration-300 sm:mt-6">
            <PrivacySection userId={user.id} companyId={selectedCompanyId} onConsentChange={handleConsentChange} />
          </TabsContent>

          <TabsContent value="settings" className="mt-4 animate-in fade-in-0 duration-300 sm:mt-6">
            <div className="flex flex-col gap-4">
              {Capacitor.isNativePlatform() ? <FCMNativeInitializer mode="full" /> : <FCMTokenManager />}
              <DniSettings userId={user.id} />
              <WhatsAppReminderSettings userId={user.id} />
            </div>
          </TabsContent>
        </Tabs>
      </main>
    </div>
  )
}
