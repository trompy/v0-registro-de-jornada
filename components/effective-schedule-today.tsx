"use client"

import { useEffect, useState } from "react"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { getEffectiveSchedule, syncEffectiveScheduleToNative } from "@/lib/effective-schedule"
import { CalendarClock, Coffee } from "lucide-react"

interface Props {
  userId: string
}

const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"]

export function EffectiveScheduleToday({ userId }: Props) {
  const [schedule, setSchedule] = useState<Awaited<ReturnType<typeof getEffectiveSchedule>>>(null)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    if (!userId) return
    let cancelled = false
    getEffectiveSchedule(userId).then((s) => {
      if (!cancelled) setSchedule(s)
    })
    return () => {
      cancelled = true
    }
  }, [userId])

  // Refresco visual cada minuto (resalta el tramo actual)

  // Sincroniza la cache semanal al servicio nativo (Java) en cada apertura
  useEffect(() => {
    if (!userId) return
    syncEffectiveScheduleToNative(userId).catch(() => {})
  }, [userId])
  useEffect(() => {
    const t = setInterval(() => setTick((x) => x + 1), 60000)
    return () => clearInterval(t)
  }, [])

  // Sin rotación/excepción → no mostrar nada
  if (!schedule || schedule.source === "center") return null

  const now = new Date()
  const nowMin = now.getHours() * 60 + now.getMinutes()
  const toMin = (t: string) => {
    const [h, m] = t.split(":").map(Number)
    return h * 60 + m
  }

  const dayOff = schedule.is_day_off || !schedule.segments || schedule.segments.length === 0
  const currentIdx = dayOff ? -1 : schedule.segments.findIndex((s) => {
    return nowMin >= toMin(s.start) && nowMin <= toMin(s.end)
  })
  const nextIdx = currentIdx === -1 && !dayOff
    ? schedule.segments.findIndex((s) => nowMin < toMin(s.start))
    : -1

  const sourceLabel =
    schedule.source === "exception"
      ? "Excepción"
      : schedule.position
        ? `Puesto ${schedule.position} · rotación`
        : "Rotación"

  return (
    <Card className={dayOff ? "border-amber-200 bg-amber-50/50" : ""}>
      <CardContent className="p-4 space-y-2" data-tick={tick}>
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2 text-sm font-medium">
            <CalendarClock className="h-4 w-4 text-muted-foreground" />
            Tu horario de hoy ({DIAS[now.getDay()]})
          </div>
          <Badge variant="secondary" className="text-[10px]">{sourceLabel}</Badge>
        </div>

        {dayOff ? (
          <div className="flex items-center gap-2 text-sm text-amber-700">
            <Coffee className="h-4 w-4" />
            Hoy tienes el día libre. No es necesario fichar.
          </div>
        ) : (
          <div className="space-y-1">
            {schedule.segments.map((s, i) => (
              <div key={i} className="flex items-center gap-2 text-sm">
                <span
                  className={
                    i === currentIdx
                      ? "font-semibold text-green-700"
                      : "text-muted-foreground"
                  }
                >
                  {s.start} – {s.end}
                </span>
                {i === currentIdx && <Badge className="text-[10px]">Ahora</Badge>}
                {i === nextIdx && (
                  <Badge variant="outline" className="text-[10px]">
                    Próximo tramo
                  </Badge>
                )}
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
