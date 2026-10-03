import { createClient } from "@/lib/supabase/client"
import { Capacitor, registerPlugin } from "@capacitor/core"

export interface EffectiveSchedule {
  date: string
  source: "exception" | "rotation" | "center"
  position: number | null
  segments: { start: string; end: string }[]
  is_day_off: boolean
  reason?: string
}

export function getLocalDateStr(d: Date = new Date()): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, "0")
  const day = String(d.getDate()).padStart(2, "0")
  return `${y}-${m}-${day}`
}

export function getLocalMondayStr(d: Date = new Date()): string {
  const day = d.getDay()
  const diff = day === 0 ? 6 : day - 1
  return getLocalDateStr(new Date(d.getFullYear(), d.getMonth(), d.getDate() - diff))
}

export function timeToMinutes(t: string): number {
  const [h, m] = t.split(":").map(Number)
  return (h || 0) * 60 + (m || 0)
}

export async function getEffectiveSchedule(userId: string, date?: string): Promise<EffectiveSchedule | null> {
  try {
    const supabase = createClient()
    const { data, error } = await supabase.rpc("get_effective_schedule", {
      p_user_id: userId,
      p_date: date ?? getLocalDateStr(),
    })
    if (error) {
      console.error("[v0] Error en get_effective_schedule:", error)
      return null
    }
    return (data as EffectiveSchedule) ?? null
  } catch (e) {
    console.error("[v0] Excepción en getEffectiveSchedule:", e)
    return null
  }
}

const schedCache = new Map<string, { at: number; value: EffectiveSchedule | null }>()
export async function getEffectiveScheduleCached(userId: string): Promise<EffectiveSchedule | null> {
  const hit = schedCache.get(userId)
  if (hit && Date.now() - hit.at < 60_000) return hit.value
  const value = await getEffectiveSchedule(userId)
  schedCache.set(userId, { at: Date.now(), value })
  return value
}

export function effectiveIsDayOff(s: EffectiveSchedule | null): boolean {
  if (!s || s.source === "center") return false
  return s.is_day_off || !s.segments || s.segments.length === 0
}

export function isWithinEffectiveSegments(
  segments: { start: string; end: string }[] | null | undefined,
  tolerance = 0,
  now: Date = new Date(),
): boolean {
  if (!segments || segments.length === 0) return false
  const cur = now.getHours() * 60 + now.getMinutes()
  return segments.some((s) => {
    const st = timeToMinutes(s.start) - tolerance
    const en = timeToMinutes(s.end)
    return cur >= st && cur <= en
  })
}

export function isWithinEffectiveAfternoon(
  segments: { start: string; end: string }[] | null | undefined,
  tolerance = 0,
  now: Date = new Date(),
): boolean {
  if (!segments) return false
  const afternoon = segments.filter((s) => timeToMinutes(s.start) >= 15 * 60)
  return isWithinEffectiveSegments(afternoon, tolerance, now)
}

export async function getEarlyArrivalMinutes(companyId: string): Promise<number> {
  try {
    const supabase = createClient()
    const { data } = await supabase
      .from("schedule_tolerance_settings")
      .select("early_arrival_threshold, enabled")
      .eq("company_id", companyId)
      .is("work_center_id", null)
      .order("updated_at", { ascending: false })
      .limit(1)
    if (data && data[0] && data[0].enabled) {
      return data[0].early_arrival_threshold || 0
    }
  } catch (e) {
    console.error("[v0] Error leyendo tolerancia:", e)
  }
  return 0
}

export interface EffectiveCheckResult {
  allowed: boolean
  message?: string
  schedule: EffectiveSchedule | null
}

export async function checkEffectiveScheduleForClockIn(userId: string): Promise<EffectiveCheckResult> {
  const schedule = await getEffectiveSchedule(userId)
  if (!schedule) return { allowed: true, schedule: null }
  if (schedule.source === "center") return { allowed: true, schedule }

  if (schedule.is_day_off || !schedule.segments || schedule.segments.length === 0) {
    return {
      allowed: false,
      message: `Hoy es tu día libre según tu horario asignado${
        schedule.position ? ` (Puesto ${schedule.position})` : ""
      }. No se puede fichar.`,
      schedule,
    }
  }

  let tolerance = 0
  try {
    const supabase = createClient()
    const { data: prof } = await supabase.from("profiles").select("company_id").eq("id", userId).single()
    if (prof?.company_id) tolerance = await getEarlyArrivalMinutes(prof.company_id)
  } catch {
    /* sin tolerancia */
  }

  const now = new Date()
  const currentMinutes = now.getHours() * 60 + now.getMinutes()
  const within = schedule.segments.some((s) => {
    const start = timeToMinutes(s.start) - tolerance
    const end = timeToMinutes(s.end)
    return currentMinutes >= start && currentMinutes <= end
  })

  if (!within) {
    const horario = schedule.segments.map((s) => `${s.start}-${s.end}`).join(" y ")
    return {
      allowed: false,
      message: `Ahora no te toca fichar. Tu horario de hoy (Puesto ${schedule.position ?? "?"}) es: ${horario}.`,
      schedule,
    }
  }

  return { allowed: true, schedule }
}

// ===== Sync de la caché semanal al servicio nativo (Java) =====
interface LocationServiceNative {
  saveEffectiveSchedule(o: { weekStart: string; payload: string }): Promise<void>
}
const LocationServicePlugin = registerPlugin<LocationServiceNative>("LocationServicePlugin")

export async function syncEffectiveScheduleToNative(userId: string): Promise<void> {
  if (!Capacitor.isNativePlatform() || !userId) return
  try {
    const supabase = createClient()
    const monday = getLocalMondayStr()
    const { data, error } = await supabase.rpc("get_effective_schedule_week", {
      p_user_id: userId,
      p_start_date: monday,
    })
    if (error || !data) {
      console.error("[v0] Error RPC semanal:", error)
      return
    }
    const days: Record<string, EffectiveSchedule> = {}
    for (const row of data as any[]) {
      days[row.date] = {
        date: row.date,
        source: row.source,
        position: row.position,
        segments: row.segments ?? [],
        is_day_off: !!row.is_day_off,
      }
    }
    const payload = JSON.stringify({ synced_at: Date.now(), days })
    try {
      await LocationServicePlugin.saveEffectiveSchedule({ weekStart: monday, payload })
      console.log("[v0] Horario efectivo sincronizado al nativo")
    } catch (e) {
      console.warn("[v0] Plugin nativo no disponible para horario:", e)
    }
  } catch (e) {
    console.error("[v0] syncEffectiveScheduleToNative:", e)
  }
}
/**
 * Devuelve el tramo efectivo que corresponde fichar AHORA:
 * el que contiene la hora actual, o el siguiente si aún no empieza
 * (p.ej. 16:15 en la pausa -> devuelve el tramo de tarde).
 * null si no hay rotación, es día libre o ya pasaron todos los tramos.
 */
export function pickEffectiveSegmentNow(
  s: EffectiveSchedule | null,
  now: Date = new Date(),
): { start: string; end: string } | null {
  if (!s || s.source === "center" || s.is_day_off) return null
  const segs = s.segments || []
  if (segs.length === 0) return null
  const cur = now.getHours() * 60 + now.getMinutes()
  for (const seg of segs) {
    const st = timeToMinutes(seg.start)
    const en = timeToMinutes(seg.end)
    if (cur >= st && cur <= en) return seg
  }
  for (const seg of segs) {
    if (cur < timeToMinutes(seg.start)) return seg
  }
  return null
}

