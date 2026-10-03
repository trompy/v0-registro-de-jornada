"use client"

import { useEffect, useState } from "react"
import { createClient } from "@/lib/supabase/client"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { CalendarDays, ChevronLeft, ChevronRight, ChevronDown } from "lucide-react"
import { getLocalDateStr } from "@/lib/effective-schedule"

interface Props {
  companyId: string
  userId?: string
}

interface DayInfo {
  source: string
  position: number | null
  segments: { start: string; end: string }[]
  is_day_off: boolean
}

const MESES = ["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"]
const MESES_CORTOS = ["ene","feb","mar","abr","may","jun","jul","ago","sep","oct","nov","dic"]
const DIAS_CORTOS = ["Lun","Mar","Mié","Jue","Vie","Sáb","Dom"]

const POS_SOLID = [
  "bg-blue-600 text-white",
  "bg-violet-600 text-white",
  "bg-emerald-600 text-white",
  "bg-amber-500 text-white",
  "bg-rose-600 text-white",
  "bg-cyan-600 text-white",
]
function posSolid(pos: number | null): string {
  if (!pos) return ""
  return POS_SOLID[(pos - 1) % POS_SOLID.length]
}

function fmtDay(d: Date): string {
  return getLocalDateStr(d)
}
function addDays(d: Date, n: number): Date {
  const x = new Date(d)
  x.setDate(x.getDate() + n)
  return x
}

export function RotationCalendar({ companyId, userId }: Props) {
  const supabase = createClient()
  const [ym, setYm] = useState(() => {
    const d = new Date()
    return { y: d.getFullYear(), m: d.getMonth() }
  })
  const [loading, setLoading] = useState(true)
  const [hasRotation, setHasRotation] = useState(true)
  const [members, setMembers] = useState<{ user_id: string; full_name: string }[]>([])
  const [weekData, setWeekData] = useState<Record<string, Record<string, DayInfo>>>({})
  const [holidays, setHolidays] = useState<Record<string, string>>({})
  const [expanded, setExpanded] = useState<string | null>(null)

  const todayStr = getLocalDateStr()

  useEffect(() => {
    let cancelled = false
    async function load() {
      setLoading(true)
      setWeekData({})
      setExpanded(null)
      try {
        const { data: rot } = await supabase
          .from("schedule_rotations")
          .select("id")
          .eq("company_id", companyId)
          .eq("is_active", true)
          .limit(1)
        if (!rot || rot.length === 0) {
          if (!cancelled) { setHasRotation(false); setLoading(false) }
          return
        }

        const { data: mems } = await supabase
          .from("rotation_members")
          .select("id, user_id, start_position, profiles(full_name)")
          .eq("rotation_id", rot[0].id)
          .order("start_position")
        let list = ((mems ?? []) as any[]).map((m) => ({
          user_id: m.user_id as string,
          full_name: (m.profiles?.full_name ?? "—") as string,
        }))
        if (userId) list = list.filter((x) => x.user_id === userId)
        if (!cancelled) setMembers(list)
        if (list.length === 0) { if (!cancelled) setLoading(false); return }

        const first = new Date(ym.y, ym.m, 1)
        const last = new Date(ym.y, ym.m + 1, 0)
        const start = new Date(first)
        start.setDate(start.getDate() - (start.getDay() === 0 ? 6 : start.getDay() - 1))
        const mondays: Date[] = []
        for (let cur = new Date(start); cur <= last; cur = addDays(cur, 7)) {
          mondays.push(new Date(cur))
        }

        const results = await Promise.all(
          list.flatMap((m) =>
            mondays.map((mon) =>
              supabase.rpc("get_effective_schedule_week", {
                p_user_id: m.user_id,
                p_start_date: fmtDay(mon),
              }),
            ),
          ),
        )

        const acc: Record<string, Record<string, DayInfo>> = {}
        list.forEach((m, i) => {
          acc[m.user_id] = {}
          results
            .slice(i * mondays.length, i * mondays.length + mondays.length)
            .forEach((r) => {
              for (const row of (r.data ?? []) as any[]) {
                acc[m.user_id][row.date] = {
                  source: row.source,
                  position: row.position,
                  segments: row.segments ?? [],
                  is_day_off: !!row.is_day_off,
                }
              }
            })
        })

        const { data: hols } = await supabase
          .from("holidays")
          .select("date, name")
          .eq("company_id", companyId)
          .gte("date", fmtDay(start))
          .lte("date", fmtDay(addDays(start, mondays.length * 7)))
        const hmap: Record<string, string> = {}
        for (const h of (hols ?? []) as any[]) hmap[h.date] = h.name

        if (!cancelled) { setWeekData(acc); setHolidays(hmap); setLoading(false) }
      } catch (e) {
        console.error("[v0] RotationCalendar:", e)
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [companyId, userId, ym.y, ym.m, supabase])

  if (loading) {
    return (
      <Card>
        <CardContent className="py-6 text-center text-sm text-muted-foreground">
          Cargando calendario...
        </CardContent>
      </Card>
    )
  }
  if (!hasRotation) return null
  if (members.length === 0) {
    return userId ? null : (
      <Card>
        <CardContent className="py-6 text-center text-sm text-muted-foreground">
          Sin empleados en la rotación todavía.
        </CardContent>
      </Card>
    )
  }

  const first = new Date(ym.y, ym.m, 1)
  const last = new Date(ym.y, ym.m + 1, 0)
  const start = new Date(first)
  start.setDate(start.getDate() - (start.getDay() === 0 ? 6 : start.getDay() - 1))
  const mondays: Date[] = []
  for (let cur = new Date(start); cur <= last; cur = addDays(cur, 7)) mondays.push(new Date(cur))

  const todayMonday = (() => {
    const d = new Date()
    return fmtDay(new Date(d.getFullYear(), d.getMonth(), d.getDate() - (d.getDay() === 0 ? 6 : d.getDay() - 1)))
  })()

  function weekHolidays(mon: Date): string[] {
    const out: string[] = []
    for (let i = 0; i < 7; i++) {
      const k = fmtDay(addDays(mon, i))
      if (holidays[k]) out.push(holidays[k])
    }
    return out
  }

  function chipFor(m: { user_id: string }, mon: Date) {
    const info = weekData[m.user_id]?.[fmtDay(mon)]
    if (!info || info.source === "center") {
      return <span className="text-xs text-muted-foreground">–</span>
    }
    if (info.is_day_off) {
      return (
        <span className="inline-flex items-center justify-center rounded-md px-3 py-1.5 text-sm font-bold bg-amber-100 text-amber-700">
          Libre
        </span>
      )
    }
    return (
      <span
        className={`inline-flex items-center justify-center rounded-md px-3 py-1.5 text-sm font-bold shadow-sm ${posSolid(info.position)}`}
      >
        Puesto {info.position}
      </span>
    )
  }

  /** Horario de UN día para un empleado (usado en el desglose expandido) */
  function daySchedule(info?: DayInfo | null) {
    if (!info || info.source === "center") {
      return <span className="text-muted-foreground">–</span>
    }
    if (info.is_day_off || !info.segments || info.segments.length === 0) {
      return <span className="text-amber-700 font-medium">Libre</span>
    }
    return (
      <div className="space-y-0.5">
        {info.segments.map((s, i) => (
          <div key={i} className="whitespace-nowrap font-medium">
            {s.start}–{s.end}
          </div>
        ))}
      </div>
    )
  }

  return (
    <Card>
      <CardContent className="p-4 space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2 text-sm font-medium">
            <CalendarDays className="h-4 w-4 text-muted-foreground" />
            {userId ? "Tu rotación" : "Rotación del equipo"} ·{" "}
            <span className="capitalize">{MESES[ym.m]} {ym.y}</span>
          </div>
          <div className="flex items-center gap-1">
            <Button variant="outline" size="icon" className="h-8 w-8"
              onClick={() => setYm(({ y, m }) => (m === 0 ? { y: y - 1, m: 11 } : { y, m: m - 1 }))}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button variant="outline" size="sm" className="h-8 text-xs"
              onClick={() => { const d = new Date(); setYm({ y: d.getFullYear(), m: d.getMonth() }) }}>
              Hoy
            </Button>
            <Button variant="outline" size="icon" className="h-8 w-8"
              onClick={() => setYm(({ y, m }) => (m === 11 ? { y: y + 1, m: 0 } : { y, m: m + 1 }))}>
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* ===== Desktop: tabla semanal con desglose expandible ===== */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b">
                <th className="text-left py-2 px-2 text-xs font-medium text-muted-foreground w-44">
                  Semana (pulsa para ver horarios)
                </th>
                {members.map((m) => (
                  <th key={m.user_id} className="text-left py-2 px-2 text-xs font-semibold">
                    {m.full_name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {mondays.map((mon) => {
                const monStr = fmtDay(mon)
                const sun = addDays(mon, 6)
                const isCurrent = monStr === todayMonday
                const hols = weekHolidays(mon)
                const isOpen = expanded === monStr
                return (
                  <>
                    <tr key={monStr} className={`border-b ${isCurrent ? "bg-slate-50" : ""}`}>
                      <td className="py-2.5 px-2 align-middle">
                        <button
                          onClick={() => setExpanded(isOpen ? null : monStr)}
                          className="flex items-center gap-1.5 text-left hover:opacity-80"
                        >
                          <ChevronDown className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${isOpen ? "rotate-180" : ""}`} />
                          <div>
                            <div className="font-medium text-xs">
                              {mon.getDate()} {MESES_CORTOS[mon.getMonth()]} – {sun.getDate()} {MESES_CORTOS[sun.getMonth()]}
                            </div>
                            {isCurrent && <Badge className="mt-0.5 text-[10px]">Esta semana</Badge>}
                            {hols.length > 0 && (
                              <div className="mt-0.5 flex items-center gap-1 text-[10px] text-red-600">
                                <span className="h-1.5 w-1.5 rounded-full bg-red-500 inline-block" />
                                {hols.join(", ")}
                              </div>
                            )}
                          </div>
                        </button>
                      </td>
                      {members.map((m) => (
                        <td key={m.user_id} className="py-2.5 px-2">
                          {chipFor(m, mon)}
                        </td>
                      ))}
                    </tr>
                    {isOpen && (
                      <tr key={monStr + "-exp"} className="border-b bg-slate-50/60">
                        <td colSpan={1 + members.length} className="px-4 pb-4 pt-1">
                          <div className="rounded-lg border bg-white p-3 overflow-x-auto">
                            <table className="w-full text-xs border-collapse">
                              <thead>
                                <tr className="border-b">
                                  <th className="text-left py-1 pr-3 text-[10px] font-medium text-muted-foreground w-16">Día</th>
                                  {members.map((m) => (
                                    <th key={m.user_id} className="text-left py-1 px-3 font-semibold">{m.full_name}</th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody>
                                {Array.from({ length: 7 }, (_, i) => addDays(mon, i)).map((d, i) => {
                                  const ds = fmtDay(d)
                                  return (
                                    <tr key={ds} className={`border-b last:border-0 ${ds === todayStr ? "bg-blue-50/60" : ""}`}>
                                      <td className={`py-1.5 pr-3 font-medium ${holidays[ds] ? "text-red-600" : "text-muted-foreground"}`}>
                                        {DIAS_CORTOS[i]} {d.getDate()}
                                      </td>
                                      {members.map((m) => (
                                        <td key={m.user_id} className="py-1.5 px-3">
                                          {daySchedule(weekData[m.user_id]?.[ds])}
                                        </td>
                                      ))}
                                    </tr>
                                  )
                                })}
                              </tbody>
                            </table>
                          </div>
                        </td>
                      </tr>
                    )}
                  </>
                )
              })}
            </tbody>
          </table>
        </div>

        {/* ===== Móvil: tarjetas por semana con desglose ===== */}
        <div className="md:hidden space-y-2">
          {mondays.map((mon) => {
            const monStr = fmtDay(mon)
            const sun = addDays(mon, 6)
            const isCurrent = monStr === todayMonday
            const hols = weekHolidays(mon)
            const isOpen = expanded === monStr
            return (
              <div key={monStr} className={`rounded-lg border p-3 ${isCurrent ? "border-slate-300 bg-slate-50" : ""}`}>
                <button
                  onClick={() => setExpanded(isOpen ? null : monStr)}
                  className="w-full flex items-center justify-between mb-2 text-left"
                >
                  <span className="text-xs font-medium">
                    {mon.getDate()} {MESES_CORTOS[mon.getMonth()]} – {sun.getDate()} {MESES_CORTOS[sun.getMonth()]}
                  </span>
                  <span className="flex items-center gap-2">
                    {isCurrent && <Badge className="text-[10px]">Esta semana</Badge>}
                    <ChevronDown className={`h-4 w-4 text-muted-foreground transition-transform ${isOpen ? "rotate-180" : ""}`} />
                  </span>
                </button>
                {hols.length > 0 && (
                  <div className="flex items-center gap-1 text-[10px] text-red-600 mb-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-red-500 inline-block" />
                    {hols.join(", ")}
                  </div>
                )}
                <div className="space-y-1.5">
                  {members.map((m) => (
                    <div key={m.user_id} className="flex items-center justify-between gap-2">
                      <span className="text-xs truncate">{m.full_name}</span>
                      {chipFor(m, mon)}
                    </div>
                  ))}
                </div>
                {isOpen && (
                  <div className="mt-2 space-y-2 border-t pt-2">
                    {Array.from({ length: 7 }, (_, i) => addDays(mon, i)).map((d, i) => {
                      const ds = fmtDay(d)
                      return (
                        <div key={ds} className={ds === todayStr ? "bg-blue-50/60 rounded px-1.5 py-1" : ""}>
                          <div className={`text-[10px] font-semibold ${holidays[ds] ? "text-red-600" : "text-muted-foreground"}`}>
                            {DIAS_CORTOS[i]} {d.getDate()}
                          </div>
                          {members.map((m) => (
                            <div key={m.user_id} className="flex items-center justify-between gap-2 text-xs">
                              <span className="truncate text-muted-foreground">{m.full_name}</span>
                              <div className="text-right">{daySchedule(weekData[m.user_id]?.[ds])}</div>
                            </div>
                          ))}
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            )
          })}
        </div>

        <div className="flex items-center gap-3 flex-wrap text-[10px] text-muted-foreground">
          {members.map((_, i) => (
            <span key={i} className={`px-2 py-0.5 rounded text-[10px] font-bold ${posSolid(i + 1)}`}>
              Puesto {i + 1}
            </span>
          ))}
          <span className="text-amber-700 font-medium">■ Libre</span>
          <span className="text-red-600">● Festivo</span>
          <span>Pulsa una semana para ver el horario de cada día</span>
        </div>
      </CardContent>
    </Card>
  )
}
