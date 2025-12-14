import { createClient } from "@/lib/supabase/client"

export async function createEmployeeClient(
  email: string,
  password: string,
  fullName: string,
  role: "employee" | "admin",
) {
  try {
    const supabase = createClient()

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

    const { data: existingProfiles } = await supabase
      .from("profiles")
      .select("id, email, is_active")
      .eq("email", email)
      .limit(1)

    if (existingProfiles && existingProfiles.length > 0) {
      console.log("[v0] Perfil existente encontrado, reactivando:", existingProfiles[0].id)

      const { data: updateResult, error: updateError } = await supabase.rpc("create_employee_profile", {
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
          role: role,
          company_id: adminProfile.company_id,
        },
        emailRedirectTo:
          process.env.NEXT_PUBLIC_DEV_SUPABASE_REDIRECT_URL ||
          `${typeof window !== "undefined" ? window.location.origin : ""}/login`,
      },
    })

    if (signUpError?.message === "User already registered") {
      console.log("[v0] Usuario ya registrado en auth, reactivando perfil...")

      const { data: reactivateResult, error: reactivateError } = await supabase.rpc("reactivate_employee_by_email", {
        user_email: email,
        user_full_name: fullName,
        user_role: role,
        user_company_id: adminProfile.company_id,
      })

      if (reactivateError || !reactivateResult?.success) {
        console.error("[v0] Error reactivando empleado:", reactivateError || reactivateResult?.error)
        return {
          success: false,
          error: "Error al reactivar empleado: " + (reactivateError?.message || reactivateResult?.error),
        }
      }

      console.log("[v0] Empleado reactivado correctamente")
      return { success: true, userId: reactivateResult.user_id }
    }

    if (signUpError || !authData.user) {
      console.error("[v0] Error en signUp:", signUpError)
      return { success: false, error: signUpError?.message || "Error al crear usuario" }
    }

    console.log("[v0] Usuario creado en auth:", authData.user.id)

    const maxRetries = 5
    let retryCount = 0

    while (retryCount < maxRetries) {
      const waitTime = Math.pow(2, retryCount) * 2000
      console.log(`[v0] Intento ${retryCount + 1}/${maxRetries}, esperando ${waitTime / 1000}s...`)
      await new Promise((resolve) => setTimeout(resolve, waitTime))

      const { data: profile } = await supabase.from("profiles").select("id").eq("id", authData.user.id).single()

      if (profile) {
        console.log("[v0] Perfil encontrado, actualizando con company_id...")

        const { data: updateResult, error: updateError } = await supabase.rpc("create_employee_profile", {
          user_id: authData.user.id,
          user_email: email,
          user_full_name: fullName,
          user_role: role,
          user_company_id: adminProfile.company_id,
        })

        if (!updateError && updateResult?.success) {
          console.log("[v0] Empleado creado y configurado correctamente")
          return { success: true, userId: authData.user.id }
        }

        console.error("[v0] Error actualizando perfil:", updateError || updateResult?.error)
      }

      retryCount++
    }

    return {
      success: false,
      error: `El perfil no se creó automáticamente. Por favor, ejecuta el script 039_create_profile_trigger.sql en Supabase.`,
    }
  } catch (error: any) {
    console.error("[v0] Error en createEmployeeClient:", error)
    return { success: false, error: error.message || "Error desconocido" }
  }
}
