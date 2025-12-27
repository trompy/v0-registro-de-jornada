import { createClient } from "@/lib/supabase/client"

export async function checkEmployeeOnVacation(
  userId: string,
  date: Date = new Date(),
): Promise<{
  onVacation: boolean
  vacationDetails?: {
    start_date: string
    end_date: string
    type: string
  }
}> {
  const supabase = createClient()

  // Format date as YYYY-MM-DD
  const dateStr = date.toISOString().split("T")[0]

  // Check if there's an approved vacation that includes this date
  const { data: vacations, error } = await supabase
    .from("vacation_requests")
    .select("start_date, end_date, type")
    .eq("user_id", userId)
    .eq("status", "approved")
    .lte("start_date", dateStr)
    .gte("end_date", dateStr)
    .limit(1)

  if (error) {
    console.error("[v0] Error al verificar vacaciones:", error)
    return { onVacation: false }
  }

  if (vacations && vacations.length > 0) {
    return {
      onVacation: true,
      vacationDetails: vacations[0],
    }
  }

  return { onVacation: false }
}
