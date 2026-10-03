"use client"

import { useEffect, useMemo, useState } from "react"
import { Card, CardContent } from "@/components/ui/card"
import { DayPicker } from "react-day-picker"
import { es } from "date-fns/locale"
import "react-day-picker/style.css"
import { createClient } from "@/lib/supabase/client"

interface VacationRequest {
  id: string
  start_date: string
  end_date: string
  status: "pending" | "approved" | "rejected"
}

interface Holiday {
  date: string
  name: string
  type: "national" | "regional" | "local"
}

interface VacationCalendarProps {
  vacationRequests?: VacationRequest[]
  selectedDates?: string[]
  onDateSelect?: (dates: string[]) => void
  readOnly?: boolean
}

// "YYYY-MM-DD" -> Date local (sin desfase UTC)
function parseISODate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number)
  return new Date(y, m - 1, d)
}

// Date -> "YYYY-MM-DD" local
function toISO(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
}

// Fines de semana no son días de vacaciones (sábado o domingo)
function isWeekend(date: Date): boolean {
  const d = date.getDay()
  return d === 0 || d === 6
}

function expandRange(start: string, end: string): Date[] {
  const out: Date[] = []
  const cur = parseISODate(start)
  const endD = parseISODate(end)
  while (cur <= endD) {
    out.push(new Date(cur))
    cur.setDate(cur.getDate() + 1)
  }
  return out
}

export function VacationCalendar({
  vacationRequests = [],
  selectedDates = [],
  onDateSelect,
  readOnly = false,
}: VacationCalendarProps) {
  const [holidays, setHolidays] = useState<Holiday[]>([])
  const [displayYear, setDisplayYear] = useState(new Date().getFullYear())

  // Festivos de la empresa para el año mostrado (desde la tabla holidays)
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const supabase = createClient()
        const { data: auth } = await supabase.auth.getUser()
        if (!auth.user) return
        const { data: profile } = await supabase.from("profiles").select("company_id").eq("id", auth.user.id).single()
        if (!profile?.company_id) return
        const { data } = await supabase
          .from("holidays")
          .select("date, name, type")
          .eq("company_id", profile.company_id)
          .gte("date", `${displayYear}-01-01`)
          .lte("date", `${displayYear}-12-31`)
          .order("date")
        if (!cancelled) setHolidays((data || []) as Holiday[])
      } catch (e) {
        console.error("Error cargando festivos:", e)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [displayYear])

  const todayISO = toISO(new Date())

  // Set de fechas festivas (ISO) para filtrado rápido
  const holidayISOSet = useMemo(() => new Set(holidays.map((h) => h.date)), [holidays])

  const { usedDays, approvedFutureDays, pendingDays } = useMemo(() => {
    const used: Date[] = []
    const approvedFuture: Date[] = []
    const pending: Date[] = []
    for (const req of vacationRequests) {
      if (req.status === "rejected") continue
      const rawDays = expandRange(req.start_date, req.end_date)
      // Solo días laborables: excluir fines de semana y festivos
      const workingDays = rawDays.filter((d) => !isWeekend(d) && !holidayISOSet.has(toISO(d)))
      if (req.status === "approved") {
        for (const day of workingDays) {
          if (toISO(day) <= todayISO) used.push(day)
          else approvedFuture.push(day)
        }
      } else {
        pending.push(...workingDays)
      }
    }
    return { usedDays: used, approvedFutureDays: approvedFuture, pendingDays: pending }
  }, [vacationRequests, todayISO, holidayISOSet])

  const holidayDays = useMemo(() => holidays.map((h) => parseISODate(h.date)), [holidays])

  // Todos los domingos del año mostrado (con margen para los días externos de meses vecinos)
  const sundayDays = useMemo(() => {
    const out: Date[] = []
    const start = new Date(displayYear - 1, 11, 1)
    const end = new Date(displayYear + 1, 0, 31)
    for (const d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      if (d.getDay() === 0) out.push(new Date(d))
    }
    return out
  }, [displayYear])

  const holidayNames = useMemo(() => {
    const map = new Map<string, string>()
    holidays.forEach((h) => {
      const label = h.type === "national" ? "nacional" : h.type === "regional" ? "regional" : "local"
      map.set(h.date, `${h.name} (${label})`)
    })
    return map
  }, [holidays])

  const handleDayClick = (day: Date) => {
    if (readOnly || !onDateSelect) return
    const iso = toISO(day)

    // No se pueden coger vacaciones en festivos ni fines de semana
    if (holidayISOSet.has(iso) || isWeekend(day)) return

    const next = selectedDates.includes(iso) ? selectedDates.filter((d) => d !== iso) : [...selectedDates, iso]
    next.sort()
    onDateSelect(next)
  }

  // Tooltip con el nombre del festivo al pasar el cursor
  const DayWithTooltip = (props: { date: Date; displayMonth: Date }) => {
    const name = holidayNames.get(toISO(props.date))
    return <div title={name || undefined}>{props.date.getDate()}</div>
  }

  return (
    <Card>
      <CardContent className="pt-6">
        <div className="relative mx-auto max-w-md">
          <DayPicker
            locale={es}
            weekStartsOn={1}
            defaultMonth={new Date()}
            onMonthChange={(month) => setDisplayYear(month.getFullYear())}
            showOutsideDays
            onDayClick={handleDayClick}
            components={{ DayContent: DayWithTooltip }}
            modifiers={{
              mySelected: selectedDates.map(parseISODate),
              publicHoliday: holidayDays,
              sunday: sundayDays,
              vacationUsed: usedDays,
              vacationApprovedFuture: approvedFutureDays,
              vacationPending: pendingDays,
            }}
            modifiersClassNames={{
              mySelected: "my-selected",
              publicHoliday: "holiday-red",
              sunday: "holiday-red",
              vacationUsed: "vacation-used",
              vacationApprovedFuture: "vacation-approved-future",
              vacationPending: "vacation-pending",
            }}
            footer={
              <div className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-red-600" /> Festivo / Domingo
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-blue-300" /> Ya disfrutadas
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-green-400" /> Aprobadas (próximas)
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-yellow-300" /> Pendientes
                </span>
              </div>
            }
          />
        </div>
        <p className="mt-2 text-center text-xs text-muted-foreground">
          Los días en rojo (festivos y domingos) no se pueden seleccionar como vacaciones.
        </p>
      </CardContent>
    </Card>
  )
}



