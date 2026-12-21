import { createClient } from "./supabase/client"

export type HolidayType = "national" | "regional" | "local" | "convenio"

export interface TodayHoliday {
  date: string
  name: string
  type: HolidayType
}

const HOLIDAY_TYPE_LABELS: Record<HolidayType, string> = {
  national: "nacional",
  regional: "regional",
  local: "local",
  convenio: "de convenio",
}

/** Etiqueta legible del tipo de festivo (para mensajes de fichaje y notificaciones). */
export function holidayTypeLabel(type: string): string {
  return HOLIDAY_TYPE_LABELS[type as HolidayType] ?? type
}

// "YYYY-MM-DD" local (sin desfase UTC)
function todayISO(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}

/**
 * Devuelve el festivo de HOY para la empresa del usuario, o null si hoy no es festivo.
 * Fail-open: si falla la consulta, devuelve null (nunca bloquea el fichaje por un error técnico).
 */
export async function isTodayHolidayByUser(userId: string): Promise<TodayHoliday | null> {
  try {
    const supabase = createClient()
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("company_id")
      .eq("id", userId)
      .single()
    if (profileError || !profile?.company_id) return null

    const { data, error } = await supabase
      .from("holidays")
      .select("date, name, type")
      .eq("company_id", profile.company_id)
      .eq("date", todayISO())
      .limit(1)

    if (error) {
      console.error("[v0] holiday-utils: Error consultando festivos:", error)
      return null
    }
    return (data && data[0]) || null
  } catch (e) {
    console.error("[v0] holiday-utils: Error inesperado:", e)
    return null
  }
}
