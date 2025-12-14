"use client"

import { useEffect, useState, useRef } from "react"

// Log inmediato al cargar el módulo - se ejecuta cuando el módulo se importa
if (typeof window !== "undefined") {
  console.log("[v0] 🔵 EMPLOYEE PAGE: Módulo cargado - ", new Date().toISOString())
}
import { useRouter } from "next/navigation"
import { createClient } from "@/lib/supabase/client"
import { ClockInOutCard } from "@/components/clock-in-out-card"
import { RecentRecordsCard } from "@/components/recent-records-card"
import { LogOut, Clock, RefreshCw, AlertCircle, Calendar, Settings } from "lucide-react"
import { Button } from "@/components/ui/button"
import { AutoClockSettings } from "@/components/auto-clock-settings"
import { SessionManager } from "@/components/session-manager"
import { MissedClockInChecker } from "@/components/missed-clock-in-checker"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { VacationRequestsTab } from "@/components/employee/vacation-requests-tab"
import { BackgroundTrackingInitializer } from "@/components/background-tracking-initializer"
import { BatteryOptimizationGuide } from "@/components/battery-optimization-guide"
import { useCompany } from "@/lib/company-context"
import { CompanySwitcher } from "@/components/company-switcher"
// import { NativeTrackingController } from "@/components/native-tracking-controller"
import { AutoClockOutMonitor } from "@/components/auto-clock-out-monitor"
import { ClockInReminder } from "@/components/clock-in-reminder"
import { OnboardingPermissions } from "@/components/onboarding-permissions"
import { WhatsAppReminderSettings } from "@/components/employee/whatsapp-reminder-settings"
import { WhatsAppReminderMonitor } from "@/components/whatsapp-reminder-monitor"
import { FCMTokenManager } from "@/components/fcm-token-manager"
import { FCMNativeInitializer } from "@/components/fcm-native-initializer"
import { FCMNativeInitializerSilent } from "@/components/fcm-native-initializer-silent"
import { Capacitor } from "@capacitor/core"

export default function EmployeePage() {
  // Log síncrono - se ejecuta inmediatamente cuando el componente se renderiza
  console.log("[v0] ===== EMPLOYEE PAGE: Componente renderizado ===== ", new Date().toISOString())
  console.log("[v0] EMPLOYEE PAGE: URL actual:", typeof window !== "undefined" ? window.location.href : "SSR")
  
  const router = useRouter()
  const supabase = createClient()
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [user, setUser] = useState<any>(null)
  const [profile, setProfile] = useState<any>(null)
  const [activeRecord, setActiveRecord] = useState<any>(null)
  const [recentRecords, setRecentRecords] = useState<any[]>([])
  const [companyLogo, setCompanyLogo] = useState<string | null>(null)
  const { selectedCompanyId, isLoading: companyLoading } = useCompany()
  const authCheckedRef = useRef(false)
  
  console.log("[v0] EMPLOYEE PAGE: Estado inicial - selectedCompanyId:", selectedCompanyId, "companyLoading:", companyLoading)

  const loadData = async () => {
    try {
      console.log("[v0] ===== EMPLOYEE PAGE: Cargando datos =====")
      
      // #region agent log
      fetch('http://127.0.0.1:7242/ingest/70fdc30f-94bc-4491-bc77-70a3294ac5a0',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'employee/page.tsx:42',message:'EMPLOYEE: Inicio de loadData',data:{},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'D'})}).catch(()=>{});
      // #endregion
      
      // Agregar timeout para evitar carga infinita
      const timeoutPromise = new Promise((_, reject) => 
        setTimeout(() => reject(new Error("Timeout cargando datos")), 20000)
      )

      // En Android, dar más tiempo para que la sesión se sincronice
      const isNative = typeof window !== "undefined" && (window as any).Capacitor?.isNativePlatform()
      
      // Si acabamos de hacer login, esperar un poco más
      const justLoggedIn = localStorage.getItem("just_logged_in") === "true"
      
      // #region agent log
      const authKeysBefore = Object.keys(localStorage).filter(k=>k.includes('auth')||k.includes('supabase')||k.startsWith('sb-'))
      fetch('http://127.0.0.1:7242/ingest/70fdc30f-94bc-4491-bc77-70a3294ac5a0',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'employee/page.tsx:55',message:'EMPLOYEE: Estado inicial de localStorage',data:{justLoggedIn,authKeys:authKeysBefore,isNative},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'A'})}).catch(()=>{});
      // #endregion
      
      if (justLoggedIn && isNative) {
        console.log("[v0] ⏳ EMPLOYEE: Login reciente detectado, esperando sincronización...")
        await new Promise(resolve => setTimeout(resolve, 2000))
        localStorage.removeItem("just_logged_in")
      }
      
      let currentUser = null
      let userError = null
      
      // Intentar obtener usuario con reintentos en Android
      const maxRetries = isNative ? 5 : 1
      
      // CRÍTICO: Forzar que el cliente lea la sesión desde localStorage antes de intentar getUser
      if (isNative) {
        console.log("[v0] 🔄 EMPLOYEE: Forzando lectura de sesión desde localStorage...")
        const storageKey = `sb-hvprrajzvzsgmrfitmbb-auth-token`
        const storedAuth = localStorage.getItem(storageKey)
        if (storedAuth) {
          try {
            const authData = JSON.parse(storedAuth)
            if (authData.access_token && authData.refresh_token) {
              console.log("[v0] 🔄 EMPLOYEE: Restaurando sesión desde localStorage antes de getUser...")
              const { data: restoredSession, error: restoreError } = await supabase.auth.setSession({
                access_token: authData.access_token,
                refresh_token: authData.refresh_token,
              })
              if (restoredSession?.session && !restoreError) {
                console.log("[v0] ✅ EMPLOYEE: Sesión restaurada exitosamente antes de getUser")
              } else {
                console.log("[v0] ⚠️ EMPLOYEE: Error restaurando sesión:", restoreError)
              }
            }
          } catch (e) {
            console.error("[v0] Error parseando sesión:", e)
          }
        } else {
          console.log("[v0] ⚠️ EMPLOYEE: No hay sesión en localStorage para restaurar")
        }
      }
      
      for (let i = 0; i < maxRetries; i++) {
        try {
          // Primero intentar getSession para asegurar que la sesión esté disponible
          if (isNative && i === 0) {
            // #region agent log
            fetch('http://127.0.0.1:7242/ingest/70fdc30f-94bc-4491-bc77-70a3294ac5a0',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'employee/page.tsx:70',message:'EMPLOYEE: Llamando getSession',data:{attempt:i+1},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'A'})}).catch(()=>{});
            // #endregion
            
            // Forzar recarga de sesión desde localStorage
            const { data: sessionData, error: sessionError } = await supabase.auth.getSession()
            
            // #region agent log
            fetch('http://127.0.0.1:7242/ingest/70fdc30f-94bc-4491-bc77-70a3294ac5a0',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'employee/page.tsx:73',message:'EMPLOYEE: Resultado de getSession',data:{hasSession:!!sessionData?.session,userId:sessionData?.session?.user?.id,error:sessionError?.message||null},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'A'})}).catch(()=>{});
            // #endregion
            
            console.log(`[v0] EMPLOYEE: Sesión disponible: ${sessionData?.session ? '✅' : '❌'}`, sessionError ? `Error: ${sessionError.message}` : '')
            
            // Si no hay sesión pero hay tokens en localStorage, intentar restaurar la sesión
            if (!sessionData?.session && !sessionError) {
              console.log("[v0] ⚠️ EMPLOYEE: No hay sesión, intentando recuperar desde localStorage...")
              
              // Intentar restaurar sesión desde localStorage usando el storageKey correcto
              const storageKey = `sb-hvprrajzvzsgmrfitmbb-auth-token`
              const storedAuth = localStorage.getItem(storageKey)
              
              if (storedAuth) {
                console.log("[v0] 🔄 EMPLOYEE: Sesión encontrada en localStorage, intentando restaurar...")
                try {
                  const authData = JSON.parse(storedAuth)
                  if (authData.refresh_token) {
                    console.log("[v0] 🔄 EMPLOYEE: Restaurando sesión con refresh token...")
                    const { data: restoredSession, error: restoreError } = await supabase.auth.refreshSession({
                      refresh_token: authData.refresh_token
                    })
                    if (restoredSession?.session && !restoreError) {
                      console.log("[v0] ✅ EMPLOYEE: Sesión restaurada exitosamente")
                    } else {
                      console.log("[v0] ❌ EMPLOYEE: Error restaurando sesión:", restoreError)
                    }
                  } else {
                    console.log("[v0] ⚠️ EMPLOYEE: Sesión en localStorage no tiene refresh_token")
                  }
                } catch (e) {
                  console.error("[v0] Error parseando o restaurando sesión:", e)
                }
              } else {
                console.log("[v0] ⚠️ EMPLOYEE: No hay sesión en localStorage (clave: " + storageKey + ")")
              }
              
              // Esperar un poco más y reintentar
              await new Promise(resolve => setTimeout(resolve, 1000))
            }
          }
          
          // #region agent log
          fetch('http://127.0.0.1:7242/ingest/70fdc30f-94bc-4491-bc77-70a3294ac5a0',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'employee/page.tsx:81',message:'EMPLOYEE: Llamando getUser',data:{attempt:i+1},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'A'})}).catch(()=>{});
          // #endregion
          
          const userPromise = supabase.auth.getUser()
          const result = await Promise.race([userPromise, timeoutPromise]) as any
          currentUser = result?.data?.user
          userError = result?.error
          
          // #region agent log
          fetch('http://127.0.0.1:7242/ingest/70fdc30f-94bc-4491-bc77-70a3294ac5a0',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'employee/page.tsx:86',message:'EMPLOYEE: Resultado de getUser',data:{hasUser:!!currentUser,userId:currentUser?.id,error:userError?.message||null,attempt:i+1},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'A'})}).catch(()=>{});
          // #endregion
          
          console.log(`[v0] EMPLOYEE: Intento ${i + 1} - getUser resultado:`, {
            hasUser: !!currentUser,
            userId: currentUser?.id,
            error: userError?.message || null,
            errorCode: userError?.status || null
          })
          
          if (currentUser && !userError) {
            console.log(`[v0] ✅ EMPLOYEE: Usuario encontrado (intento ${i + 1})`)
            break // Usuario encontrado, salir del loop
          }
          
          if (i < maxRetries - 1) {
            console.log(`[v0] ⏳ EMPLOYEE: Reintentando obtener usuario (${i + 1}/${maxRetries})...`)
            await new Promise(resolve => setTimeout(resolve, 1000))
          }
        } catch (err: any) {
          userError = err
          // #region agent log
          fetch('http://127.0.0.1:7242/ingest/70fdc30f-94bc-4491-bc77-70a3294ac5a0',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'employee/page.tsx:99',message:'EMPLOYEE: Error en intento',data:{error:err?.message||String(err),attempt:i+1},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'A'})}).catch(()=>{});
          // #endregion
          if (i < maxRetries - 1) {
            await new Promise(resolve => setTimeout(resolve, 1000))
          }
        }
      }

      if (userError) {
        // #region agent log
        const authKeysFinal = Object.keys(localStorage).filter(k=>k.includes('auth')||k.includes('supabase')||k.startsWith('sb-'))
        const storageKey = `sb-hvprrajzvzsgmrfitmbb-auth-token`
        const storedAuth = localStorage.getItem(storageKey)
        fetch('http://127.0.0.1:7242/ingest/70fdc30f-94bc-4491-bc77-70a3294ac5a0',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'employee/page.tsx:102',message:'EMPLOYEE: Error después de reintentos - redirigiendo a login',data:{error:userError?.message||String(userError),errorCode:userError?.status||null,authKeys:authKeysFinal,hasStoredAuth:!!storedAuth,storedAuthLength:storedAuth?.length||0},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'A'})}).catch(()=>{});
        // #endregion
        console.error("[v0] ❌ EMPLOYEE: Error obteniendo usuario después de reintentos:", userError)
        console.error("[v0] ❌ EMPLOYEE: Detalles del error:", {
          message: userError?.message,
          status: userError?.status,
          name: userError?.name
        })
        console.error("[v0] ❌ EMPLOYEE: Estado de localStorage:", {
          authKeys: authKeysFinal,
          storedAuthExists: !!storedAuth,
          storedAuthLength: storedAuth?.length || 0
        })
        window.location.href = "/login"
        return
      }

      if (!currentUser) {
        // #region agent log
        const authKeysFinal = Object.keys(localStorage).filter(k=>k.includes('auth')||k.includes('supabase')||k.startsWith('sb-'))
        const storageKey = `sb-hvprrajzvzsgmrfitmbb-auth-token`
        const storedAuth = localStorage.getItem(storageKey)
        fetch('http://127.0.0.1:7242/ingest/70fdc30f-94bc-4491-bc77-70a3294ac5a0',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'employee/page.tsx:109',message:'EMPLOYEE: No hay usuario después de reintentos - redirigiendo a login',data:{authKeys:authKeysFinal,hasStoredAuth:!!storedAuth,storedAuthLength:storedAuth?.length||0},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'A'})}).catch(()=>{});
        // #endregion
        console.log("[v0] ❌ EMPLOYEE: No hay usuario después de reintentos, redirigiendo a login")
        console.log("[v0] ❌ EMPLOYEE: Estado de localStorage:", {
          authKeys: authKeysFinal,
          storedAuthExists: !!storedAuth,
          storedAuthLength: storedAuth?.length || 0
        })
        window.location.href = "/login"
        return
      }
      
      console.log("[v0] ✅ EMPLOYEE: Usuario encontrado después de todos los reintentos:", currentUser.id)

      setUser(currentUser)
      console.log("[v0] ✅ EMPLOYEE: Usuario encontrado:", currentUser.id)

      if (!selectedCompanyId) {
        console.log("[v0] ⚠️ EMPLOYEE: No hay empresa seleccionada, esperando...")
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

      // Cargar logo de la empresa
      const { data: company } = await supabase
        .from("companies")
        .select("logo_url")
        .eq("id", selectedCompanyId)
        .single()
      
      if (company?.logo_url) {
        setCompanyLogo(company.logo_url)
      }

      const [activeRecordRes, recentRecordsRes] = await Promise.all([
        supabase
          .from("time_records")
          .select("*")
          .eq("user_id", currentUser.id)
          .eq("company_id", selectedCompanyId)
          .is("clock_out_time", null)
          .order("clock_in_time", { ascending: false })
          .limit(1)
          .single(),
        supabase
          .from("time_records")
          .select("*")
          .eq("user_id", currentUser.id)
          .eq("company_id", selectedCompanyId)
          .order("clock_in_time", { ascending: false })
          .limit(5),
      ])

      setActiveRecord(activeRecordRes.data)
      setRecentRecords(recentRecordsRes.data || [])
    } catch (error: any) {
      console.error("[v0] Error loading data:", error)
      // Si es un timeout, mostrar mensaje y redirigir
      if (error?.message?.includes("Timeout")) {
        console.error("[v0] Timeout cargando datos del empleado")
        alert("La carga está tardando demasiado. Por favor, intenta nuevamente.")
        router.push("/login")
        return
      }
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  // Verificación de autenticación temprana - se ejecuta una sola vez al montar
  useEffect(() => {
    if (authCheckedRef.current) return
    authCheckedRef.current = true
    
    const checkAuth = async () => {
      console.log("[v0] ===== EMPLOYEE PAGE: Verificación temprana de autenticación =====")
      const supabase = createClient()
      const isNative = typeof window !== "undefined" && (window as any).Capacitor?.isNativePlatform()
      
      // Forzar restauración de sesión desde localStorage
      if (isNative) {
        console.log("[v0] 🔄 EMPLOYEE: Verificación temprana - Forzando lectura de sesión desde localStorage...")
        const storageKey = `sb-hvprrajzvzsgmrfitmbb-auth-token`
        const storedAuth = localStorage.getItem(storageKey)
        if (storedAuth) {
          try {
            const authData = JSON.parse(storedAuth)
            if (authData.access_token && authData.refresh_token) {
              console.log("[v0] 🔄 EMPLOYEE: Restaurando sesión desde localStorage en verificación temprana...")
              const { data: restoredSession, error: restoreError } = await supabase.auth.setSession({
                access_token: authData.access_token,
                refresh_token: authData.refresh_token,
              })
              if (restoredSession?.session && !restoreError) {
                console.log("[v0] ✅ EMPLOYEE: Sesión restaurada exitosamente en verificación temprana")
              } else {
                console.log("[v0] ⚠️ EMPLOYEE: Error restaurando sesión en verificación temprana:", restoreError)
              }
            }
          } catch (e) {
            console.error("[v0] Error parseando sesión en verificación temprana:", e)
          }
        }
      }
      
      // Verificar sesión primero
      const { data: { session: checkSession }, error: sessionCheckError } = await supabase.auth.getSession()
      console.log("[v0] EMPLOYEE: Verificación temprana - getSession resultado:", {
        hasSession: !!checkSession,
        userId: checkSession?.user?.id,
        error: sessionCheckError?.message || null
      })
      
      // Verificar usuario
      const { data: { user }, error: userError } = await supabase.auth.getUser()
      
      console.log("[v0] EMPLOYEE: Verificación temprana - getUser resultado:", {
        hasUser: !!user,
        userId: user?.id,
        error: userError?.message || null,
        errorStatus: userError?.status || null
      })
      
      if (userError || !user) {
        console.error("[v0] ❌ EMPLOYEE: Usuario no autenticado en verificación temprana, redirigiendo a login")
        console.error("[v0] ❌ EMPLOYEE: Error completo:", userError)
        console.error("[v0] ❌ EMPLOYEE: Estado de localStorage:", {
          storageKey: `sb-hvprrajzvzsgmrfitmbb-auth-token`,
          exists: !!localStorage.getItem(`sb-hvprrajzvzsgmrfitmbb-auth-token`)
        })
        window.location.href = "/login"
        return
      }
      
      console.log("[v0] ✅ EMPLOYEE: Usuario autenticado en verificación temprana:", user.id)
    }
    
    checkAuth()
  }, [])
  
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

  if (loading || companyLoading) {
    return (
      <div className="flex min-h-svh items-center justify-center">
        <div className="text-center">
          <RefreshCw className="mx-auto h-8 w-8 animate-spin text-green-600" />
          <p className="mt-4 text-sm text-muted-foreground">Cargando...</p>
        </div>
      </div>
    )
  }

  if (!profile) {
    return (
      <div className="flex min-h-svh items-center justify-center bg-gradient-to-br from-red-50 via-background to-orange-50 p-6">
        <div className="w-full max-w-md space-y-6 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-white/20 backdrop-blur-sm">
            <AlertCircle className="h-8 w-8 text-red-600" />
          </div>
          <div>
            <h1 className="text-2xl font-bold">Perfil no encontrado</h1>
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
    <div className="min-h-svh bg-gray-200 overflow-x-hidden">
      <OnboardingPermissions />
      <SessionManager />
      {/* Inicializador silencioso de FCM - se ejecuta automáticamente al cargar, sin necesidad de entrar a Ajustes */}
      <FCMNativeInitializerSilent />
      {user && profile && <BackgroundTrackingInitializer userId={user.id} autoStart={true} />}
      {user && profile && <MissedClockInChecker userId={user.id} workCenterId={profile.work_center_id} />}
      {user && activeRecord && (
        <AutoClockOutMonitor userId={user.id} activeRecord={activeRecord} onClockOut={handleRefresh} />
      )}
      {user && selectedCompanyId && <ClockInReminder userId={user.id} companyId={selectedCompanyId} />}
      {user && selectedCompanyId && <WhatsAppReminderMonitor userId={user.id} companyId={selectedCompanyId} />}

      {/* Header */}
      <header className="border-b bg-gradient-to-r from-blue-600 to-cyan-500 shadow-lg">
        <div className="container mx-auto flex h-20 sm:h-24 items-center justify-between px-3 sm:px-4">
          <div className="flex items-center gap-3">
            {companyLogo ? (
              <div className="relative h-10 w-10 sm:h-12 sm:w-12 rounded-lg overflow-hidden bg-white/20 border-2 border-white/40 flex-shrink-0 shadow-md">
                <img
                  src={companyLogo}
                  alt="Logo empresa"
                  className="h-full w-full object-contain p-1.5"
                  onError={(e) => {
                    // Si falla la carga, ocultar el logo y mostrar el icono
                    e.currentTarget.style.display = 'none'
                    const parent = e.currentTarget.parentElement
                    if (parent) {
                      parent.innerHTML = '<div class="flex h-full w-full items-center justify-center"><svg class="h-5 w-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg></div>'
                    }
                  }}
                />
              </div>
            ) : (
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/20 backdrop-blur-sm">
                <Clock className="h-5 w-5 text-white" />
              </div>
            )}
            <div className="min-w-0">
              <h1 className="text-lg font-bold text-white">Control de Horas</h1>
              <p className="text-xs text-white/80 truncate max-w-[200px]">{profile.full_name}</p>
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
          <TabsList className="grid w-full grid-cols-3 h-auto p-1 bg-gradient-to-r from-slate-900 to-slate-800 rounded-lg shadow-lg border border-slate-700">
            <TabsTrigger
              value="clock"
              className="flex items-center justify-center gap-2 py-3 sm:py-3.5 text-sm sm:text-base text-slate-300 data-[state=active]:bg-gradient-to-r data-[state=active]:from-blue-500 data-[state=active]:to-blue-600 data-[state=active]:text-white data-[state=active]:shadow-lg data-[state=active]:shadow-blue-500/50 hover:bg-slate-700/50 transition-all duration-200"
            >
              <Clock className="h-5 w-5" />
              <span>Fichaje</span>
            </TabsTrigger>
            <TabsTrigger
              value="vacation"
              className="flex items-center justify-center gap-2 py-3 sm:py-3.5 text-sm sm:text-base text-slate-300 data-[state=active]:bg-gradient-to-r data-[state=active]:from-blue-500 data-[state=active]:to-blue-600 data-[state=active]:text-white data-[state=active]:shadow-lg data-[state=active]:shadow-blue-500/50 hover:bg-slate-700/50 transition-all duration-200"
            >
              <Calendar className="h-5 w-5" />
              <span>Vacaciones</span>
            </TabsTrigger>
            <TabsTrigger
              value="settings"
              className="flex items-center justify-center gap-2 py-3 sm:py-3.5 text-sm sm:text-base text-slate-300 data-[state=active]:bg-gradient-to-r data-[state=active]:from-blue-500 data-[state=active]:to-blue-600 data-[state=active]:text-white data-[state=active]:shadow-lg data-[state=active]:shadow-blue-500/50 hover:bg-slate-700/50 transition-all duration-200"
            >
              <Settings className="h-5 w-5" />
              <span>Ajustes</span>
            </TabsTrigger>
          </TabsList>

          <TabsContent value="clock" className="mt-4 sm:mt-6">
            <div className="flex flex-col gap-4 sm:gap-6">
              <ClockInOutCard activeRecord={activeRecord} userId={user.id} onClockChange={handleRefresh} />

              <AutoClockSettings userId={user.id} />
              {/* {user && profile && <NativeTrackingController userId={user.id} companyId={profile.company_id} />} */}
              <BatteryOptimizationGuide />

              <RecentRecordsCard records={recentRecords} />
            </div>
          </TabsContent>

          <TabsContent value="vacation" className="mt-4 sm:mt-6">
            <VacationRequestsTab userId={user.id} profile={profile} />
          </TabsContent>

          <TabsContent value="settings" className="mt-4 sm:mt-6">
            <div className="flex flex-col gap-4">
              {Capacitor.isNativePlatform() ? <FCMNativeInitializer /> : <FCMTokenManager />}
              <WhatsAppReminderSettings userId={user.id} />
            </div>
          </TabsContent>
        </Tabs>
      </main>
    </div>
  )
}
