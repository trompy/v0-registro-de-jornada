"use client"

import { useEffect, useMemo, useState } from "react"
import { createClient } from "@/lib/supabase/client"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react"
import { cn } from "@/lib/utils"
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

interface Member {
  user_id: string
  full_name: string
}

const MESES_CORTOS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"]
const DIAS_CORTOS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"]

const POS_SOLID = [
  "bg-blue-600 text-white shadow-blue-600/25",
  "bg-violet-600 text-white shadow-violet-600/25",
  "bg-emerald-600 text-white shadow-emerald-600/25",
  "bg-amber-500 text-white shadow-amber-500/25",
  "bg-rose-600 text-white shadow-rose-600/25",
  "bg-cyan-600 text-white shadow-cyan-600/25",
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
/** Lunes de la semana a la que pertenece la fecha */
function lunesDe(d: Date): Date {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  const dow = x.getDay() === 0 ? 7 : x.getDay()
  x.setDate(x.getDate() - (dow - 1))
  return x
}
/** Número ISO de semana del año */
function semanaISO(d: Date): number {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()))
  const day = t.getUTCDay() || 7
  t.setUTCDate(t.getUTCDate() + 4 - day)
  const start = new Date(Date.UTC(t.getUTCFullYear(), 0, 1))
  return Math.ceil(((t.getTime() - start.getTime()) / 86400000 + 1) / 7)
}
function iniciales(nombre: string): string {
  const p = nombre.trim().split(/\s+/)
  return (((p[0]?.[0] ?? "") + (p[1]?.[0] ?? "")).toUpperCase() || "?")
}
function nombreCorto(nombre: string): string {
  const p = nombre.trim().split(/\s+/)
  return p.length > 1 ? `${p[0]} ${p[1]}` : nombre
}

/**
 * Rotación por SEMANAS: se ve una semana (7 días) y se navega con ←/→.
 * Antes mostraba el mes entero y crecía demasiado.
 */
export function RotationCalendar({ companyId, userId }: Props) {
  const [supabase] = useState(() => createClient())
  const hoyLunes = useMemo(() => lunesDe(new Date()), [])

  const [anchor, setAnchor] = useState<Date>(hoyLunes)
  const [dir, setDir] = useState<1 | -1>(1)
  const [members, setMembers] = useState<Member[]>([])
  const [membersReady, setMembersReady] = useState(false)
  const [hasRotation, setHasRotation] = useState(true)
  const [weekData, setWeekData] = useState<Record<string, Record<string, DayInfo>>>({})
  const [holidays, setHolidays] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)

  const todayStr = getLocalDateStr()
  const esSemanaActual = fmtDay(anchor) === fmtDay(hoyLunes)

  // 1) Rotación + miembros (solo al montar o cambiar de empresa/usuario)
  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        const { data: rot } = await supabase
          .from("schedule_rotations")
          .select("id")
          .eq("company_id", companyId)
          .eq("is_active", true)
          .limit(1)
        if (!rot || rot.length === 0) {
          if (!cancelled) {
            setHasRotation(false)
            setMembersReady(true)
          }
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
        if (!cancelled) {
          setMembers(list)
          setMembersReady(true)
        }
      } catch (e) {
        console.error("[v0] RotationCalendar:", e)
        if (!cancelled) setMembersReady(true)
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [companyId, userId, supabase])

  // 2) Datos de la semana visible (1 llamada por miembro)
  useEffect(() => {
    if (!membersReady || !hasRotation || members.length === 0) return
    let cancelled = false
    async function load() {
      setLoading(true)
      try {
        const results = await Promise.all(
          members.map((m) =>
            supabase.rpc("get_effective_schedule_week", {
              p_user_id: m.user_id,
              p_start_date: fmtDay(anchor),
            }),
          ),
        )

        const acc: Record<string, Record<string, DayInfo>> = {}
        members.forEach((m, i) => {
          acc[m.user_id] = {}
          for (const row of (results[i].data ?? []) as any[]) {
            acc[m.user_id][row.date] = {
              source: row.source,
              position: row.position,
              segments: row.segments ?? [],
              is_day_off: !!row.is_day_off,
            }
          }
        })

        const { data: hols } = await supabase
          .from("holidays")
          .select("date, name")
          .eq("company_id", companyId)
          .gte("date", fmtDay(anchor))
          .lte("date", fmtDay(addDays(anchor, 6)))
        const hmap: Record<string, string> = {}
        for (const h of (hols ?? []) as any[]) hmap[h.date] = h.name

        if (!cancelled) {
          setWeekData(acc)
          setHolidays(hmap)
        }
      } catch (e) {
        console.error("[v0] RotationCalendar semana:", e)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [membersReady, members, anchor, hasRotation, companyId, supabase])

  function nav(delta: 1 | -1) {
    setDir(delta)
    setAnchor((prev) => addDays(prev, delta * 7))
  }

  function irAHoy() {
    if (esSemanaActual) return
    const h = lunesDe(new Date())
    setDir(h.getTime() > anchor.getTime() ? 1 : -1)
    setAnchor(h)
  }

  if (!hasRotation) return null

  if (!membersReady) {
    return (
      <Card className="gap-0 overflow-hidden py-0">
        <div className="space-y-2 px-5 pt-5 pb-4">
          <div className="h-4 w-28 animate-pulse rounded-md bg-muted" />
          <div className="h-7 w-48 animate-pulse rounded-lg bg-muted" />
        </div>
        <div className="space-y-2 px-5 pb-5">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-12 animate-pulse rounded-xl bg-muted/70" style={{ animationDelay: `${i * 90}ms` }} />
          ))}
        </div>
      </Card>
    )
  }

  if (members.length === 0) {
    return userId ? null : (
      <Card className="gap-0 py-0">
        <div className="px-5 py-6 text-center text-sm text-muted-foreground">
          Sin empleados en la rotación todavía.
        </div>
      </Card>
    )
  }

  const lunes = anchor
  const domingo = addDays(anchor, 6)
  const rango =
    lunes.getMonth() === domingo.getMonth()
      ? `${lunes.getDate()} – ${domingo.getDate()} ${MESES_CORTOS[domingo.getMonth()]}`
      : `${lunes.getDate()} ${MESES_CORTOS[lunes.getMonth()]} – ${domingo.getDate()} ${MESES_CORTOS[domingo.getMonth()]}`

  function celdaSemana(m: Member, d: Date) {
    const info = weekData[m.user_id]?.[fmtDay(d)]
    if (!info || info.source === "center") {
      return <span className="text-sm text-muted-foreground">–</span>
    }
    if (info.is_day_off) {
      return (
        <span className="inline-flex items-center rounded-lg bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-700 shadow-sm">
          Libre
        </span>
      )
    }
    return (
      <div className="space-y-1">
        <span
          className={cn(
            "inline-flex items-center rounded-lg px-2.5 py-1 text-xs font-bold shadow-sm",
            posSolid(info.position),
          )}
        >
          Puesto {info.position}
        </span>
        {info.segments.length > 0 && (
          <div className="space-y-0.5 text-[11px] font-semibold tabular-nums text-muted-foreground">
            {info.segments.map((s, i) => (
              <div key={i}>
                {s.start}–{s.end}
              </div>
            ))}
          </div>
        )}
      </div>
    )
  }

  const filas = Array.from({ length: 7 }, (_, i) => addDays(anchor, i))

  return (
    <Card className="gap-0 overflow-hidden py-0">
      {/* Cabecera: título + semana + navegación */}
      <div className="flex flex-wrap items-start justify-between gap-3 bg-gradient-to-r from-blue-600/10 via-cyan-500/5 to-transparent px-5 pt-5 pb-4">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-widest text-muted-foreground">
            <CalendarDays className="h-3.5 w-3.5 text-blue-600" />
            {userId ? "Tu rotación" : "Rotación del equipo"}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
            <h3 className="text-xl font-black tracking-tight">{rango}</h3>
            <span className="text-xs font-semibold text-muted-foreground">Semana {semanaISO(anchor)}</span>
            {esSemanaActual && (
              <Badge className="rounded-full border-0 bg-blue-600 px-2 py-0.5 text-[10px] font-black text-white shadow-md shadow-blue-600/30">
                Esta semana
              </Badge>
            )}
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <Button
            variant="outline"
            size="icon"
            className="h-9 w-9 rounded-full"
            onClick={() => nav(-1)}
            aria-label="Semana anterior"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button
            variant={esSemanaActual ? "ghost" : "outline"}
            size="sm"
            className="h-9 rounded-full px-4 text-xs font-black"
            onClick={irAHoy}
            disabled={esSemanaActual}
          >
            Hoy
          </Button>
          <Button
            variant="outline"
            size="icon"
            className="h-9 w-9 rounded-full"
            onClick={() => nav(1)}
            aria-label="Semana siguiente"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Tabla: 7 días de la semana × miembros */}
      <div className="overflow-x-auto px-1 pb-1 sm:px-2">
        <div
          key={`${dir}|${fmtDay(anchor)}`}
          className={cn(dir === 1 ? "semana-anim-next" : "semana-anim-prev")}
        >
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b bg-muted/50">
                <th className="w-24 px-4 py-2.5 text-left text-[10px] font-black uppercase tracking-widest text-muted-foreground sm:w-28">
                  Día
                </th>
                {members.map((m, i) => (
                  <th
                    key={m.user_id}
                    className="min-w-[130px] border-l border-border/60 px-3 py-2.5 text-left"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={cn(
                          "grid h-7 w-7 shrink-0 place-items-center rounded-full text-[10px] font-black shadow-sm",
                          posSolid(i + 1),
                        )}
                      >
                        {iniciales(m.full_name)}
                      </span>
                      <span className="truncate text-xs font-bold text-foreground">
                        {nombreCorto(m.full_name)}
                      </span>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filas.map((d, i) => {
                const ds = fmtDay(d)
                const esHoy = ds === todayStr
                const finde = i >= 5
                const festivo = holidays[ds]
                return (
                  <tr
                    key={ds}
                    className={cn(
                      "border-b transition-colors last:border-0",
                      esHoy && "bg-blue-50/70",
                      !esHoy && finde && "bg-muted/40",
                      !esHoy && !finde && "hover:bg-muted/50",
                    )}
                  >
                    <td
                      className={cn(
                        "border-l-2 px-4 py-3 align-top",
                        esHoy ? "border-l-blue-600" : "border-l-transparent",
                      )}
                    >
                      <div className="flex items-center gap-1.5">
                        <span
                          className={cn(
                            "text-xs font-black uppercase tracking-wide",
                            esHoy ? "text-blue-700" : finde ? "text-muted-foreground" : "text-foreground",
                          )}
                        >
                          {DIAS_CORTOS[i]}
                        </span>
                        <span
                          className={cn(
                            "text-sm font-bold tabular-nums",
                            esHoy ? "text-blue-700" : "text-muted-foreground",
                          )}
                        >
                          {d.getDate()}
                        </span>
                        {esHoy && (
                          <Badge className="ml-0.5 rounded-full border-0 bg-blue-600 px-1.5 py-0 text-[9px] font-black text-white">
                            HOY
                          </Badge>
                        )}
                      </div>
                      {festivo && (
                        <div className="mt-1 flex items-center gap-1 text-[10px] font-bold text-rose-600">
                          <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
                          {festivo}
                        </div>
                      )}
                    </td>
                    {members.map((m) => (
                      <td
                        key={m.user_id}
                        className="min-w-[130px] border-l border-border/60 px-3 py-3 align-top"
                      >
                        {loading ? (
                          <div className="h-5 w-24 animate-pulse rounded-lg bg-muted" />
                        ) : (
                          celdaSemana(m, d)
                        )}
                      </td>
                    ))}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Leyenda */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-border/60 bg-muted/30 px-5 py-3 text-[10px] text-muted-foreground">
        <span
          className={cn(
            "rounded-md px-2 py-0.5 text-[10px] font-black shadow-sm",
            POS_SOLID[0],
          )}
        >
          Puesto N
        </span>
        <span className="flex items-center gap-1 font-bold text-amber-700">
          <span className="h-2 w-2 rounded-full bg-amber-400" />
          Libre
        </span>
        <span className="flex items-center gap-1 font-bold text-rose-600">
          <span className="h-2 w-2 rounded-full bg-rose-500" />
          Festivo
        </span>
        <span className="ml-auto hidden font-semibold sm:block">← → para cambiar de semana</span>
      </div>
    </Card>
  )
}
