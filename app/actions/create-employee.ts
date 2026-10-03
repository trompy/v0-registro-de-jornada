// "use server"

import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"

export async function createEmployee(email: string, password: string, fullName: string, role: "employee" | "admin") {
  try {
    const supabase = await createClient()
    const adminClient = createAdminClient()

    const {
      data: { user: currentUser },
    } = await supabase.auth.getUser()
    if (!currentUser) {
      return { success: false, error: "No estás autenticado" }
    }

    const { data: adminProfile } = await supabase
      .from("profiles")
      .select("company_id")
      .eq("id", currentUser.id)
      .single()

    if (!adminProfile?.company_id) {
      return { success: false, error: "No se encontró la empresa del administrador" }
    }

    console.log("[v0] Company ID del admin:", adminProfile.company_id)

    const { data: existingProfiles } = await adminClient
      .from("profiles")
      .select("id, email, is_active")
      .eq("email", email)
      .limit(1)

    if (existingProfiles && existingProfiles.length > 0) {
      console.log("[v0] Perfil existente encontrado, reactivando:", existingProfiles[0].id)

      const { data: updateResult, error: updateError } = await adminClient.rpc("create_employee_profile", {
        user_id: existingProfiles[0].id,
        user_email: email,
        user_full_name: fullName,
        user_role: role,
        user_company_id: adminProfile.company_id,
      })

      if (updateError || !updateResult?.success) {
        console.error("[v0] Error reactivando perfil:", updateError || updateResult?.error)
        return {
          success: false,
          error: "Error al reactivar empleado: " + (updateError?.message || updateResult?.error),
        }
      }

      return { success: true, userId: existingProfiles[0].id }
    }

    console.log("[v0] Creando nuevo usuario...")
    const { data: authData, error: signUpError } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: fullName,
        },
      },
    })

    if (signUpError || !authData.user) {
      console.error("[v0] Error en signUp:", signUpError)
      return { success: false, error: signUpError?.message || "Error al crear usuario" }
    }

    console.log("[v0] Usuario creado en auth:", authData.user.id)

    const maxRetries = 5
    let retryCount = 0
    let lastError = ""

    while (retryCount < maxRetries) {
      const waitTime = Math.pow(2, retryCount) * 2000 // 2s, 4s, 8s, 16s, 32s
      console.log(`[v0] Intento ${retryCount + 1}/${maxRetries}, esperando ${waitTime / 1000}s...`)
      await new Promise((resolve) => setTimeout(resolve, waitTime))

      console.log("[v0] Creando perfil usando función de base de datos...")
      const { data: createResult, error: createError } = await adminClient.rpc("create_employee_profile", {
        user_id: authData.user.id,
        user_email: email,
        user_full_name: fullName,
        user_role: role,
        user_company_id: adminProfile.company_id,
      })

      if (!createError && createResult?.success) {
        console.log("[v0] Empleado creado y configurado correctamente")
        return { success: true, userId: authData.user.id }
      }

      lastError = createError?.message || createResult?.error || "Error desconocido"
      console.error(`[v0] Intento ${retryCount + 1} falló:`, lastError)
      retryCount++
    }

    return {
      success: false,
      error: `No se pudo crear el perfil después de ${maxRetries} intentos. Último error: ${lastError}`,
    }
  } catch (error: any) {
    console.error("[v0] Error en createEmployee:", error)
    return { success: false, error: error.message || "Error desconocido" }
  }
}
