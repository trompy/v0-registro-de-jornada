import { createClient } from "@/lib/supabase/client"

export interface WhatsAppConfig {
  phoneNumber: string
  enabled: boolean
  reminderTimeMinutes: number
}

// Función para validar número de teléfono internacional
export function validatePhoneNumber(phone: string): boolean {
  // Formato internacional: +[código país][número]
  const phoneRegex = /^\+[1-9]\d{1,14}$/
  return phoneRegex.test(phone)
}

// Función para formatear número de teléfono
export function formatPhoneNumber(phone: string): string {
  // Eliminar espacios y caracteres especiales excepto +
  return phone.replace(/[^\d+]/g, "")
}

// Función para verificar si hoy es festivo
export async function isHolidayToday(companyId: string): Promise<boolean> {
  const supabase = createClient()
  const today = new Date().toISOString().split("T")[0]

  const { data, error } = await supabase
    .from("holidays")
    .select("id")
    .eq("company_id", companyId)
    .eq("date", today)
    .single()

  if (error && error.code !== "PGRST116") {
    console.error("[v0] Error verificando festivo:", error)
  }

  return !!data
}

// Función para enviar recordatorio por WhatsApp
export async function sendWhatsAppReminder(phoneNumber: string, employeeName: string, workCenterName: string) {
  // WhatsApp Business API normalmente requiere un servicio backend
  // Por ahora, usamos la URL de WhatsApp Web que abre el chat
  const message = encodeURIComponent(`Hola ${employeeName}, recuerda fichar tu entrada en ${workCenterName}. ⏰`)

  // Abrir WhatsApp Web con el mensaje pre-rellenado al número del propio usuario
  const whatsappUrl = `https://wa.me/${phoneNumber.replace("+", "")}?text=${message}`

  // En un entorno de producción, aquí se llamaría a una API de WhatsApp Business
  // Por ahora, retornamos la URL para que el usuario la pueda usar
  return whatsappUrl
}

// Función para verificar si debe enviar recordatorio
export async function shouldSendReminder(
  userId: string,
  companyId: string,
): Promise<{
  should: boolean
  shift?: "morning" | "afternoon"
  workCenterName?: string
  phoneNumber?: string
  employeeName?: string
}> {
  console.log("[v0] ===== INICIO VERIFICACIÓN =====")
  console.log("[v0] userId:", userId)
  console.log("[v0] companyId:", companyId)

  const supabase = createClient()

  // Obtener perfil del usuario
  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("full_name, phone_number, whatsapp_reminders_enabled, reminder_time_minutes")
    .eq("id", userId)
    .eq("company_id", companyId)
    .single()

  console.log("[v0] Perfil obtenido:", profile)
  console.log("[v0] Error perfil:", profileError)

  if (profileError || !profile) {
    console.error("[v0] ❌ Error obteniendo perfil:", profileError)
    return { should: false }
  }

  // Verificar si tiene recordatorios habilitados
  if (!profile.whatsapp_reminders_enabled || !profile.phone_number) {
    console.log("[v0] ❌ Recordatorios no habilitados o sin teléfono")
    console.log("[v0] whatsapp_reminders_enabled:", profile.whatsapp_reminders_enabled)
    console.log("[v0] phone_number:", profile.phone_number)
    return { should: false }
  }

  // Verificar si es festivo
  const isHoliday = await isHolidayToday(companyId)
  if (isHoliday) {
    console.log("[v0] ❌ Hoy es festivo, no enviar recordatorio")
    return { should: false }
  }

  // Verificar si está de vacaciones
  const today = new Date().toISOString().split("T")[0]
  const { data: vacation } = await supabase
    .from("vacation_requests")
    .select("id")
    .eq("user_id", userId)
    .eq("status", "approved")
    .lte("start_date", today)
    .gte("end_date", today)
    .single()

  if (vacation) {
    console.log("[v0] ❌ Usuario de vacaciones, no enviar recordatorio")
    return { should: false }
  }

  // Verificar si ya fichó hoy (y recoger datos del turno)
  const todayStart = new Date()
  todayStart.setHours(0, 0, 0, 0)

  const { data: todayRecord } = await supabase
    .from("time_records")
    .select("id, clock_in_time, clock_out_time, afternoon_clock_in_time, afternoon_clock_out_time, work_center_id")
    .eq("user_id", userId)
    .eq("company_id", companyId)
    .gte("clock_in_time", todayStart.toISOString())
    .single()

  const workCenterId = todayRecord?.work_center_id
    ? todayRecord.work_center_id
    : (
        await supabase
          .from("time_records")
          .select("work_center_id")
          .eq("user_id", userId)
          .eq("company_id", companyId)
          .order("clock_in_time", { ascending: false })
          .limit(1)
          .single()
      )?.data?.work_center_id

  console.log("[v0] Centro de trabajo actual/último:", workCenterId)

  if (!workCenterId) {
    console.log("[v0] ❌ No hay centro de trabajo previo")
    return { should: false }
  }

  const { data: workCenter } = await supabase
    .from("work_centers")
    .select("name, morning_start, afternoon_start, working_days, shift_type")
    .eq("id", workCenterId)
    .single()

  console.log("[v0] Centro de trabajo:", workCenter)

  if (!workCenter) {
    console.log("[v0] ❌ Centro de trabajo no encontrado")
    return { should: false }
  }

  // Verificar si hoy es día laboral
  const dayOfWeek = new Date().getDay()
  const daysMap = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"]
  const todayName = daysMap[dayOfWeek]

  console.log("[v0] Día de la semana:", todayName)
  console.log("[v0] Días laborables:", workCenter.working_days)

  if (!workCenter.working_days?.includes(todayName)) {
    console.log("[v0] ❌ Hoy no es día laboral, no enviar recordatorio")
    return { should: false }
  }

  // Verificar si estamos en horario laboral + tiempo de recordatorio
  const now = new Date()
  const currentTime = now.getHours() * 60 + now.getMinutes()

  console.log("[v0] Hora actual (minutos):", currentTime)

  const morningStart = workCenter.morning_start
    ? Number.parseInt(workCenter.morning_start.split(":")[0]) * 60 +
      Number.parseInt(workCenter.morning_start.split(":")[1])
    : null
  const afternoonStart = workCenter.afternoon_start
    ? Number.parseInt(workCenter.afternoon_start.split(":")[0]) * 60 +
      Number.parseInt(workCenter.afternoon_start.split(":")[1])
    : null

  console.log("[v0] Inicio mañana (minutos):", morningStart)
  console.log("[v0] Inicio tarde (minutos):", afternoonStart)

  const reminderTime = profile.reminder_time_minutes || 15
  console.log("[v0] Tiempo de recordatorio (minutos):", reminderTime)

  let shouldSend = false
  let shift: "morning" | "afternoon" | undefined

  const isSplitShift = workCenter.shift_type === "split"
  const alreadyClockedMorning = Boolean(todayRecord?.clock_in_time)
  const alreadyClockedAfternoon = Boolean(todayRecord?.afternoon_clock_in_time)

  if (morningStart && currentTime >= morningStart && currentTime <= morningStart + reminderTime) {
    console.log("[v0] ✅ Dentro del rango de recordatorio de mañana")
    if (!todayRecord) {
      shouldSend = true
      shift = "morning"
    } else if (!isSplitShift) {
      console.log("[v0] ❌ Usuario ya fichó en turno único")
    } else if (!alreadyClockedMorning) {
      shouldSend = true
      shift = "morning"
    } else {
      console.log("[v0] ❌ Usuario ya fichó la mañana")
    }
  } else if (afternoonStart && currentTime >= afternoonStart && currentTime <= afternoonStart + reminderTime) {
    console.log("[v0] ✅ Dentro del rango de recordatorio de tarde")
    if (!todayRecord) {
      shouldSend = true
      shift = "afternoon"
    } else if (!isSplitShift) {
      console.log("[v0] ❌ Usuario ya fichó en turno único")
    } else if (!alreadyClockedAfternoon) {
      shouldSend = true
      shift = "afternoon"
    } else {
      console.log("[v0] ❌ Usuario ya fichó la tarde")
    }
  } else {
    console.log("[v0] ❌ Fuera del rango de recordatorio")
  }

  console.log("[v0] ===== FIN VERIFICACIÓN =====")

  return {
    should: shouldSend,
    shift,
    workCenterName: workCenter.name,
    phoneNumber: profile.phone_number,
    employeeName: profile.full_name,
  }
}
