"use client"

import { useState, useEffect, useCallback, useRef } from "react"

// Log inmediato al cargar el módulo - se ejecuta cuando el módulo se importa
if (typeof window !== "undefined") {
  console.log("[v0] 🔵 ADMIN PAGE: Módulo cargado - ", new Date().toISOString())
}
import { createClient } from "@/lib/supabase/client"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { UserX, Users, Building2, LogOut, Plus, Clock, Calendar, BarChart3, MapPin, Menu, X } from "lucide-react"
import { deactivateEmployee, getActiveEmployees } from "@/lib/employee-actions"
import { WorkCentersTab } from "@/components/admin/work-centers-tab"
import { ManualEmployeeForm } from "@/components/manual-employee-form"
import { ScheduleManagement } from "@/components/schedule-management"
import Link from "next/link"
import { VacationManagementTab } from "@/components/admin/vacation-management-tab"
import { TimeRecordsTab } from "@/components/admin/time-records-tab"
import { useCompany } from "@/lib/company-context"
import { CompanySwitcher } from "@/components/company-switcher"
import { HolidaysManagement } from "@/components/admin/holidays-management"
import { AdminNotifications } from "@/components/admin/admin-notifications"
import { Capacitor } from "@capacitor/core"
import { CompanySettingsTab } from "@/components/admin/company-settings-tab"
import { FCMTokenManager } from "@/components/fcm-token-manager"

export default function AdminPage() {
  // Log síncrono - se ejecuta inmediatamente cuando el componente se renderiza
  console.log("[v0] ===== ADMIN PAGE: Componente renderizado ===== ", new Date().toISOString())
  console.log("[v0] ADMIN PAGE: URL actual:", typeof window !== "undefined" ? window.location.href : "SSR")
  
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
  const authCheckedRef = useRef(false)
  
  console.log("[v0] ADMIN PAGE: Estado inicial - selectedCompanyId:", selectedCompanyId, "companyLoading:", companyLoading)

  const fetchData = useCallback(
    async (skipLoading = false) => {
      const supabase = createClient()
      if (!skipLoading) {
        setIsLoading(true)
      }

      try {
        // Agregar timeout para evitar carga infinita
        const timeoutPromise = new Promise((_, reject) => 
          setTimeout(() => reject(new Error("Timeout cargando datos")), 20000)
        )

        // En Android, dar más tiempo para que la sesión se sincronice
        const isNative = typeof window !== "undefined" && (window as any).Capacitor?.isNativePlatform()
        let user = null
        let userError = null
        
        // #region agent log
        fetch('http://127.0.0.1:7242/ingest/70fdc30f-94bc-4491-bc77-70a3294ac5a0',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'admin/page.tsx:46',message:'ADMIN: Inicio de fetchData',data:{},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'D'})}).catch(()=>{});
        // #endregion
        console.log("[v0] ===== ADMIN PAGE: Iniciando fetchData =====")
        
        // Si acabamos de hacer login, esperar un poco más
        const justLoggedIn = localStorage.getItem("just_logged_in") === "true"
        
        // #region agent log
        const authKeysBefore = Object.keys(localStorage).filter(k=>k.includes('auth')||k.includes('supabase')||k.startsWith('sb-'))
        fetch('http://127.0.0.1:7242/ingest/70fdc30f-94bc-4491-bc77-70a3294ac5a0',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'admin/page.tsx:65',message:'ADMIN: Estado inicial de localStorage',data:{justLoggedIn,authKeys:authKeysBefore,isNative},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'A'})}).catch(()=>{});
        // #endregion
        
        if (justLoggedIn && isNative) {
          console.log("[v0] ⏳ ADMIN: Login reciente detectado, esperando sincronización...")
          await new Promise(resolve => setTimeout(resolve, 2000))
          localStorage.removeItem("just_logged_in")
        }
        
        // Intentar obtener usuario con reintentos en Android
        const maxRetries = isNative ? 5 : 1
        
        // CRÍTICO: Forzar que el cliente lea la sesión desde localStorage antes de intentar getUser
        if (isNative) {
          console.log("[v0] 🔄 ADMIN: Forzando lectura de sesión desde localStorage...")
          const storageKey = `sb-hvprrajzvzsgmrfitmbb-auth-token`
          const storedAuth = localStorage.getItem(storageKey)
          if (storedAuth) {
            try {
              const authData = JSON.parse(storedAuth)
              if (authData.access_token && authData.refresh_token) {
                console.log("[v0] 🔄 ADMIN: Restaurando sesión desde localStorage antes de getUser...")
                const { data: restoredSession, error: restoreError } = await supabase.auth.setSession({
                  access_token: authData.access_token,
                  refresh_token: authData.refresh_token,
                })
                if (restoredSession?.session && !restoreError) {
                  console.log("[v0] ✅ ADMIN: Sesión restaurada exitosamente antes de getUser")
                } else {
                  console.log("[v0] ⚠️ ADMIN: Error restaurando sesión:", restoreError)
                }
              }
            } catch (e) {
              console.error("[v0] Error parseando sesión:", e)
            }
          } else {
            console.log("[v0] ⚠️ ADMIN: No hay sesión en localStorage para restaurar")
          }
        }
        
        for (let i = 0; i < maxRetries; i++) {
          try {
            // Primero intentar getSession para asegurar que la sesión esté disponible
            if (isNative && i === 0) {
              // #region agent log
              fetch('http://127.0.0.1:7242/ingest/70fdc30f-94bc-4491-bc77-70a3294ac5a0',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'admin/page.tsx:77',message:'ADMIN: Llamando getSession',data:{attempt:i+1},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'A'})}).catch(()=>{});
              // #endregion
              
              // Forzar recarga de sesión desde localStorage
              const { data: sessionData, error: sessionError } = await supabase.auth.getSession()
              
              // #region agent log
              fetch('http://127.0.0.1:7242/ingest/70fdc30f-94bc-4491-bc77-70a3294ac5a0',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'admin/page.tsx:79',message:'ADMIN: Resultado de getSession',data:{hasSession:!!sessionData?.session,userId:sessionData?.session?.user?.id,error:sessionError?.message||null},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'A'})}).catch(()=>{});
              // #endregion
              
              console.log(`[v0] ADMIN: Sesión disponible: ${sessionData?.session ? '✅' : '❌'}`, sessionError ? `Error: ${sessionError.message}` : '')
              
              // Si no hay sesión pero hay tokens en localStorage, intentar restaurar la sesión
              if (!sessionData?.session && !sessionError) {
                console.log("[v0] ⚠️ ADMIN: No hay sesión, intentando recuperar desde localStorage...")
                
                // Intentar restaurar sesión desde localStorage usando el storageKey correcto
                const storageKey = `sb-hvprrajzvzsgmrfitmbb-auth-token`
                const storedAuth = localStorage.getItem(storageKey)
                
                if (storedAuth) {
                  console.log("[v0] 🔄 ADMIN: Sesión encontrada en localStorage, intentando restaurar...")
                  try {
                    const authData = JSON.parse(storedAuth)
                    if (authData.refresh_token) {
                      console.log("[v0] 🔄 ADMIN: Restaurando sesión con refresh token...")
                      const { data: restoredSession, error: restoreError } = await supabase.auth.refreshSession({
                        refresh_token: authData.refresh_token
                      })
                      if (restoredSession?.session && !restoreError) {
                        console.log("[v0] ✅ ADMIN: Sesión restaurada exitosamente")
                      } else {
                        console.log("[v0] ❌ ADMIN: Error restaurando sesión:", restoreError)
                      }
                    } else {
                      console.log("[v0] ⚠️ ADMIN: Sesión en localStorage no tiene refresh_token")
                    }
                  } catch (e) {
                    console.error("[v0] Error parseando o restaurando sesión:", e)
                  }
                } else {
                  console.log("[v0] ⚠️ ADMIN: No hay sesión en localStorage (clave: " + storageKey + ")")
                }
                
                // Esperar un poco más y reintentar
                await new Promise(resolve => setTimeout(resolve, 1000))
              }
            }
            
            // #region agent log
            fetch('http://127.0.0.1:7242/ingest/70fdc30f-94bc-4491-bc77-70a3294ac5a0',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'admin/page.tsx:87',message:'ADMIN: Llamando getUser',data:{attempt:i+1},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'A'})}).catch(()=>{});
            // #endregion
            
            const userPromise = supabase.auth.getUser()
            const result = await Promise.race([userPromise, timeoutPromise]) as any
            user = result?.data?.user
            userError = result?.error
            
            // #region agent log
            fetch('http://127.0.0.1:7242/ingest/70fdc30f-94bc-4491-bc77-70a3294ac5a0',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'admin/page.tsx:92',message:'ADMIN: Resultado de getUser',data:{hasUser:!!user,userId:user?.id,error:userError?.message||null,attempt:i+1},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'A'})}).catch(()=>{});
            // #endregion
            
            console.log(`[v0] ADMIN: Intento ${i + 1} - getUser resultado:`, {
              hasUser: !!user,
              userId: user?.id,
              error: userError?.message || null,
              errorCode: userError?.status || null
            })
            
            if (user && !userError) {
              console.log(`[v0] ✅ ADMIN: Usuario encontrado (intento ${i + 1})`)
              break // Usuario encontrado, salir del loop
            }
            
            if (i < maxRetries - 1) {
              console.log(`[v0] ⏳ ADMIN: Reintentando obtener usuario (${i + 1}/${maxRetries})...`)
              await new Promise(resolve => setTimeout(resolve, 1000))
            }
          } catch (err: any) {
            userError = err
            // #region agent log
            fetch('http://127.0.0.1:7242/ingest/70fdc30f-94bc-4491-bc77-70a3294ac5a0',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'admin/page.tsx:101',message:'ADMIN: Error en intento',data:{error:err?.message||String(err),attempt:i+1},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'A'})}).catch(()=>{});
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
          fetch('http://127.0.0.1:7242/ingest/70fdc30f-94bc-4491-bc77-70a3294ac5a0',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'admin/page.tsx:109',message:'ADMIN: Error después de reintentos - redirigiendo a login',data:{error:userError?.message||String(userError),errorCode:userError?.status||null,authKeys:authKeysFinal,hasStoredAuth:!!storedAuth,storedAuthLength:storedAuth?.length||0},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'A'})}).catch(()=>{});
          // #endregion
          console.error("[v0] ❌ ADMIN: Error obteniendo usuario después de reintentos:", userError)
          console.error("[v0] ❌ ADMIN: Detalles del error:", {
            message: userError?.message,
            status: userError?.status,
            name: userError?.name
          })
          console.error("[v0] ❌ ADMIN: Estado de localStorage:", {
            authKeys: authKeysFinal,
            storedAuthExists: !!storedAuth,
            storedAuthLength: storedAuth?.length || 0
          })
          window.location.href = "/login"
          return
        }

        if (!user) {
          // #region agent log
          const authKeysFinal = Object.keys(localStorage).filter(k=>k.includes('auth')||k.includes('supabase')||k.startsWith('sb-'))
          const storageKey = `sb-hvprrajzvzsgmrfitmbb-auth-token`
          const storedAuth = localStorage.getItem(storageKey)
          fetch('http://127.0.0.1:7242/ingest/70fdc30f-94bc-4491-bc77-70a3294ac5a0',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'admin/page.tsx:115',message:'ADMIN: No hay usuario después de reintentos - redirigiendo a login',data:{authKeys:authKeysFinal,hasStoredAuth:!!storedAuth,storedAuthLength:storedAuth?.length||0},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'A'})}).catch(()=>{});
          // #endregion
          console.log("[v0] ❌ ADMIN: No hay usuario después de reintentos, redirigiendo a login")
          console.log("[v0] ❌ ADMIN: Estado de localStorage:", {
            authKeys: authKeysFinal,
            storedAuthExists: !!storedAuth,
            storedAuthLength: storedAuth?.length || 0
          })
          window.location.href = "/login"
          return
        }
        
        console.log("[v0] ✅ ADMIN: Usuario encontrado después de todos los reintentos:", user.id)

        if (!selectedCompanyId) {
          console.log("[v0] ⚠️ ADMIN: No hay empresa seleccionada, esperando...")
          console.log("[v0] ⚠️ ADMIN: selectedCompanyId:", selectedCompanyId, "companyLoading:", companyLoading)
          setIsLoading(false)
          return
        }

        console.log("[v0] ADMIN: Buscando perfil para usuario:", user.id, "empresa:", selectedCompanyId)
        const { data: profileData, error: profileError } = await supabase
          .from("profiles")
          .select("role, company_id")
          .eq("id", user.id)
          .eq("company_id", selectedCompanyId)
          .single()

        console.log("[v0] ADMIN: Resultado de búsqueda de perfil:", {
          hasProfile: !!profileData,
          role: profileData?.role,
          companyId: profileData?.company_id,
          error: profileError?.message || null
        })

        if (!profileData) {
          console.error("[v0] ❌ ADMIN: No se encontró perfil para usuario:", user.id, "empresa:", selectedCompanyId)
          console.error("[v0] ❌ ADMIN: Error de perfil:", profileError)
          window.location.href = "/login"
          return
        }

        const normalizedRole = profileData.role?.toLowerCase().trim()

        if (normalizedRole !== "admin") {
          window.location.href = "/employee"
          return
        }

        setAdminId(user.id)

        const companyId = selectedCompanyId

        const { data: company } = await supabase.from("companies").select("*").eq("id", companyId).single()

        setCompanyInfo(company)
        // Asegurar que companySettings tenga logo_url
        setCompanySettings(company ? { ...company, logo_url: company.logo_url || null } : null)

        const employeesData = await getActiveEmployees(companyId)
        setEmployees(employeesData)

        const { data: centers } = await supabase
          .from("work_centers")
          .select("*")
          .eq("company_id", companyId)
          .order("name")

        setWorkCenters(centers || [])

        // Obtener todos los registros para calcular estadísticas correctamente
        const { data: allRecords } = await supabase
          .from("time_records")
          .select("clock_out_time")
          .eq("company_id", companyId)

        // Calcular estadísticas desde los datos obtenidos
        const activeCount = allRecords?.filter((r) => !r.clock_out_time).length || 0
        const totalCount = allRecords?.length || 0
        const completedCount = allRecords?.filter((r) => r.clock_out_time !== null).length || 0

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
      } catch (error: any) {
        console.error("Error fetching data:", error)
        // Si es un timeout, mostrar mensaje y redirigir
        if (error?.message?.includes("Timeout")) {
          console.error("[v0] Timeout cargando datos del admin")
          alert("La carga está tardando demasiado. Por favor, intenta nuevamente.")
          window.location.href = "/login"
          return
        }
        // Asegurar que siempre se quite el loading
        if (!skipLoading) {
          setIsLoading(false)
        }
      } finally {
        if (!skipLoading) {
          setIsLoading(false)
        }
      }
    },
    [selectedCompanyId],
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
    window.location.href = "/login"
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

  // Verificación de autenticación temprana - se ejecuta una sola vez al montar
  useEffect(() => {
    if (authCheckedRef.current) return
    authCheckedRef.current = true
    
    const checkAuth = async () => {
      console.log("[v0] ===== ADMIN PAGE: Verificación temprana de autenticación =====")
      const supabase = createClient()
      const isNative = typeof window !== "undefined" && (window as any).Capacitor?.isNativePlatform()
      
      // Forzar restauración de sesión desde localStorage
      if (isNative) {
        console.log("[v0] 🔄 ADMIN: Verificación temprana - Forzando lectura de sesión desde localStorage...")
        const storageKey = `sb-hvprrajzvzsgmrfitmbb-auth-token`
        const storedAuth = localStorage.getItem(storageKey)
        if (storedAuth) {
          try {
            const authData = JSON.parse(storedAuth)
            if (authData.access_token && authData.refresh_token) {
              console.log("[v0] 🔄 ADMIN: Restaurando sesión desde localStorage en verificación temprana...")
              const { data: restoredSession, error: restoreError } = await supabase.auth.setSession({
                access_token: authData.access_token,
                refresh_token: authData.refresh_token,
              })
              if (restoredSession?.session && !restoreError) {
                console.log("[v0] ✅ ADMIN: Sesión restaurada exitosamente en verificación temprana")
              } else {
                console.log("[v0] ⚠️ ADMIN: Error restaurando sesión en verificación temprana:", restoreError)
              }
            }
          } catch (e) {
            console.error("[v0] Error parseando sesión en verificación temprana:", e)
          }
        }
      }
      
      // Verificar sesión primero
      const { data: { session: checkSession }, error: sessionCheckError } = await supabase.auth.getSession()
      console.log("[v0] ADMIN: Verificación temprana - getSession resultado:", {
        hasSession: !!checkSession,
        userId: checkSession?.user?.id,
        error: sessionCheckError?.message || null
      })
      
      // Verificar usuario
      const { data: { user }, error: userError } = await supabase.auth.getUser()
      
      console.log("[v0] ADMIN: Verificación temprana - getUser resultado:", {
        hasUser: !!user,
        userId: user?.id,
        error: userError?.message || null,
        errorStatus: userError?.status || null
      })
      
      if (userError || !user) {
        console.error("[v0] ❌ ADMIN: Usuario no autenticado en verificación temprana, redirigiendo a login")
        console.error("[v0] ❌ ADMIN: Error completo:", userError)
        console.error("[v0] ❌ ADMIN: Estado de localStorage:", {
          storageKey: `sb-hvprrajzvzsgmrfitmbb-auth-token`,
          exists: !!localStorage.getItem(`sb-hvprrajzvzsgmrfitmbb-auth-token`)
        })
        window.location.href = "/login"
        return
      }
      
      console.log("[v0] ✅ ADMIN: Usuario autenticado en verificación temprana:", user.id)
    }
    
    checkAuth()
  }, [])
  
  useEffect(() => {
    if (selectedCompanyId && !companyLoading) {
      fetchData()
    }
  }, [selectedCompanyId, companyLoading, fetchData])

  // Suscripción en tiempo real a cambios en time_records
  useEffect(() => {
    if (!selectedCompanyId || companyLoading) return

    const supabase = createClient()
    console.log("[v0] 🔌 Iniciando suscripción a time_records para empresa:", selectedCompanyId)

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
          console.log("[v0] 🔔 Cambio detectado en time_records:", payload.eventType)

          // Limpiar timeout anterior si existe (debounce)
          if (refreshTimeoutRef.current) {
            clearTimeout(refreshTimeoutRef.current)
          }

          // Refrescar datos cuando hay cambios (con un pequeño delay para evitar múltiples refrescos)
          refreshTimeoutRef.current = setTimeout(() => {
            console.log("[v0] 🔄 Refrescando datos del dashboard...")
            fetchData(true)
          }, 1000)
        },
      )
      .subscribe((status) => {
        console.log("[v0] Estado de suscripción en tiempo real:", status)
        if (status === "SUBSCRIBED") {
          console.log("[v0] ✅ Suscripción activa - Los cambios se actualizarán automáticamente")
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          console.error("[v0] ❌ Error en suscripción. Verifica que Realtime esté habilitado en Supabase")
        }
      })

    // Limpiar suscripción y timeout al desmontar
    return () => {
      console.log("[v0] Limpiando suscripción en tiempo real")
      if (refreshTimeoutRef.current) {
        clearTimeout(refreshTimeoutRef.current)
        refreshTimeoutRef.current = null
      }
      supabase.removeChannel(channel)
    }
  }, [selectedCompanyId, companyLoading, fetchData])

  if (isLoading || companyLoading) {
    return (
      <div className="grid w-full grid-cols-5 gap-1 p-1 rounded-lg h-auto bg-sidebar">
        <div className="text-center space-y-3">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
          <p className="text-gray-600">Cargando panel de administración...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50 overflow-x-hidden">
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
              {companySettings?.logo_url && (
                <div className="relative h-10 w-10 sm:h-12 sm:w-12 rounded-lg overflow-hidden bg-white/20 border-2 border-white/40 flex-shrink-0 shadow-md">
                  <img
                    src={companySettings.logo_url}
                    alt="Logo empresa"
                    className="h-full w-full object-contain p-1.5"
                    onError={(e) => {
                      // Si falla la carga, ocultar el logo
                      e.currentTarget.style.display = 'none'
                    }}
                  />
                </div>
              )}
              <div className="min-w-0">
                <h1 className="text-lg font-semibold leading-4 text-white">Panel Admin</h1>
                <p className="text-sm text-blue-50 truncate max-w-[200px]">
                  {companyInfo?.company_name || "Tu empresa"}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <CompanySwitcher />
              {adminId && <AdminNotifications userId={adminId} />}
              <Button
                asChild
                variant="outline"
                size="sm"
                className="hidden sm:flex bg-white/10 text-white border-white/20 hover:bg-white/20"
              >
                <Link href="/admin/generate-code">
                  <Plus className="h-4 w-4 mr-1" />
                  <span className="hidden xs:inline">Código</span>
                </Link>
              </Button>

              <Button
                asChild
                size="icon"
                variant="outline"
                className="sm:hidden bg-white/10 text-white border-white/20 hover:bg-white/20"
              >
                <Link href="/admin/generate-code">
                  <Plus className="h-4 w-4" />
                </Link>
              </Button>

              <div className="hidden sm:flex items-center gap-2 text-white">
                <Building2 className="h-4 w-4" />
                <Badge variant="outline" className="hidden xs:inline bg-white/10 text-white border-white/20">
                  Admin
                </Badge>
              </div>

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
          </div>
        </div>
      )}

      <div className="container mx-auto px-3 py-4 sm:px-4 sm:py-6 space-y-4 sm:space-y-6 max-w-7xl">
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="grid w-full grid-cols-7 gap-1 p-1 rounded-lg h-auto bg-gradient-to-r from-slate-900 to-slate-800">
            <TabsTrigger
              value="dashboard"
              className="flex flex-col items-center gap-1.5 h-auto py-3 px-2 text-xs data-[state=active]:bg-gradient-to-br data-[state=active]:from-blue-500 data-[state=active]:to-blue-600 data-[state=active]:text-white data-[state=active]:shadow-lg data-[state=active]:shadow-blue-500/50 bg-slate-800/50 text-slate-400 hover:bg-slate-700/50 hover:text-slate-200 transition-all duration-200"
            >
              <BarChart3 className="h-5 w-5" />
              <span className="hidden sm:inline">Dashboard</span>
              <span className="sm:hidden text-[10px]">Inicio</span>
            </TabsTrigger>
            <TabsTrigger
              value="employees"
              className="flex flex-col items-center gap-1.5 h-auto py-3 px-2 text-xs data-[state=active]:bg-gradient-to-br data-[state=active]:from-blue-500 data-[state=active]:to-blue-600 data-[state=active]:text-white data-[state=active]:shadow-lg data-[state=active]:shadow-blue-500/50 bg-slate-800/50 text-slate-400 hover:bg-slate-700/50 hover:text-slate-200 transition-all duration-200"
            >
              <Users className="h-5 w-5" />
              <span className="hidden sm:inline">Empleados</span>
              <span className="sm:hidden text-[10px]">Empl.</span>
            </TabsTrigger>
            <TabsTrigger
              value="work-centers"
              className="flex flex-col items-center gap-1.5 h-auto py-3 px-2 text-xs data-[state=active]:bg-gradient-to-br data-[state=active]:from-blue-500 data-[state=active]:to-blue-600 data-[state=active]:text-white data-[state=active]:shadow-lg data-[state=active]:shadow-blue-500/50 bg-slate-800/50 text-slate-400 hover:bg-slate-700/50 hover:text-slate-200 transition-all duration-200"
            >
              <MapPin className="h-5 w-5" />
              <span className="hidden sm:inline">Centros</span>
              <span className="sm:hidden text-[10px]">Ctros</span>
            </TabsTrigger>
            <TabsTrigger
              value="schedule"
              className="flex flex-col items-center gap-1.5 h-auto py-3 px-2 text-xs data-[state=active]:bg-gradient-to-br data-[state=active]:from-blue-500 data-[state=active]:to-blue-600 data-[state=active]:text-white data-[state=active]:shadow-lg data-[state=active]:shadow-blue-500/50 bg-slate-800/50 text-slate-400 hover:bg-slate-700/50 hover:text-slate-200 transition-all duration-200"
            >
              <Clock className="h-5 w-5" />
              <span className="hidden sm:inline">Horarios</span>
              <span className="sm:hidden text-[10px]">Hora</span>
            </TabsTrigger>
            <TabsTrigger
              value="vacations"
              className="flex flex-col items-center gap-1.5 h-auto py-3 px-2 text-xs data-[state=active]:bg-gradient-to-br data-[state=active]:from-blue-500 data-[state=active]:to-blue-600 data-[state=active]:text-white data-[state=active]:shadow-lg data-[state=active]:shadow-blue-500/50 bg-slate-800/50 text-slate-400 hover:bg-slate-700/50 hover:text-slate-200 transition-all duration-200"
            >
              <Calendar className="h-5 w-5" />
              <span className="hidden sm:inline">Vacaciones</span>
              <span className="sm:hidden text-[10px]">Vac.</span>
            </TabsTrigger>
            <TabsTrigger
              value="time-records"
              className="flex flex-col items-center gap-1.5 h-auto py-3 px-2 text-xs data-[state=active]:bg-gradient-to-br data-[state=active]:from-blue-500 data-[state=active]:to-blue-600 data-[state=active]:text-white data-[state=active]:shadow-lg data-[state=active]:shadow-blue-500/50 bg-slate-800/50 text-slate-400 hover:bg-slate-700/50 hover:text-slate-200 transition-all duration-200"
            >
              <BarChart3 className="h-5 w-5" />
              <span className="hidden sm:inline">Registros</span>
              <span className="sm:hidden text-[10px]">Reg.</span>
            </TabsTrigger>
            <TabsTrigger
              value="company"
              className="flex flex-col items-center gap-1.5 h-auto py-3 px-2 text-xs data-[state=active]:bg-gradient-to-br data-[state=active]:from-blue-500 data-[state=active]:to-blue-600 data-[state=active]:text-white data-[state=active]:shadow-lg data-[state=active]:shadow-blue-500/50 bg-slate-800/50 text-slate-400 hover:bg-slate-700/50 hover:text-slate-200 transition-all duration-200"
            >
              <Building2 className="h-5 w-5" />
              <span className="hidden sm:inline">Empresa</span>
              <span className="sm:hidden text-[10px]">Emp.</span>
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
            <VacationManagementTab adminId={adminId} employees={employees} />
          </TabsContent>

          <TabsContent value="time-records" className="space-y-6 mt-6">
            <TimeRecordsTab records={timeRecords} employees={employees} />
          </TabsContent>

          <TabsContent value="company" className="space-y-6 mt-6">
            <div className="space-y-4">
              <FCMTokenManager key="fcm-token-manager-admin" />
              <CompanySettingsTab settings={companySettings} />
              {selectedCompanyId && adminId && <HolidaysManagement companyId={selectedCompanyId} userId={adminId} />}
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  )
}
