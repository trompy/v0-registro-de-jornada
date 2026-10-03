import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Clock, MapPin, Calendar } from "lucide-react"
import { formatLocalDate, formatLocalTime } from "@/lib/timezone-utils"

interface TimeRecord {
  id: string
  clock_in_time: string
  clock_in_address: string | null
  clock_out_time: string | null
  clock_out_address: string | null
  afternoon_clock_in_time?: string | null
  afternoon_clock_out_time?: string | null
  total_hours: number | null
}

interface RecentRecordsCardProps {
  records: TimeRecord[]
}

export function RecentRecordsCard({ records }: RecentRecordsCardProps) {
  const formatDate = (dateString: string) => {
    const date = new Date(dateString)
    const formatter = new Intl.DateTimeFormat("es-ES", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    })
    const parts = formatter.formatToParts(date)
    const weekday = parts.find((part) => part.type === "weekday")?.value ?? ""
    const day = parts.find((part) => part.type === "day")?.value ?? ""
    const month = parts.find((part) => part.type === "month")?.value ?? ""
    const year = parts.find((part) => part.type === "year")?.value ?? ""
    const capitalizedWeekday = weekday ? `${weekday[0].toUpperCase()}${weekday.slice(1)}` : ""
    return `${capitalizedWeekday} ${day} de ${month} ${year}`.trim()
  }

  const formatTime = (dateString: string) => {
    return formatLocalTime(dateString)
  }

  const formatHours = (hours: number | null) => {
    if (!hours) return "En curso"
    const h = Math.floor(hours)
    const m = Math.round((hours - h) * 60)
    return `${h}h ${m}m`
  }

  return (
    <Card className="overflow-hidden border-0 bg-gradient-to-br from-emerald-50 via-white to-sky-50 shadow-sm">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base text-slate-900">
          <Calendar className="h-4 w-4 text-emerald-600" />
          Registros Recientes
        </CardTitle>
        <CardDescription className="text-xs text-slate-500">Tus últimos fichajes</CardDescription>
      </CardHeader>
      <CardContent>
        {records.length === 0 ? (
          <div className="py-6 text-center text-xs text-muted-foreground">No hay registros todavía</div>
        ) : (
          <div className="space-y-3">
            {records.map((record) => {
              const hasAfternoon = Boolean(record.afternoon_clock_in_time || record.afternoon_clock_out_time)
              const isOpen = !record.clock_out_time || (hasAfternoon && !record.afternoon_clock_out_time)
              const totalHours = formatHours(record.total_hours)
              return (
                <div
                  key={record.id}
                  className="relative rounded-2xl border border-white/80 bg-sky-50/90 p-3 shadow-[0_10px_30px_-20px_rgba(15,23,42,0.35)] ring-1 ring-slate-900/5 transition hover:-translate-y-0.5 hover:shadow-[0_16px_40px_-22px_rgba(15,23,42,0.4)]"
                >
                  <div className="absolute left-0 top-0 h-full w-1.5 rounded-l-2xl bg-gradient-to-b from-emerald-400 via-sky-400 to-indigo-400" />
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-2 pl-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs font-medium">
                          <Calendar className="h-3 w-3 text-emerald-600" />
                          <span className="truncate">{formatDate(record.clock_in_time)}</span>
                        </div>
                        <span
                          className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            isOpen ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-700"
                          }`}
                        >
                          {isOpen ? "En curso" : "Cerrado"}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50/80 p-2 text-xs">
                        <div>
                          <div className="text-[10px] text-muted-foreground">Entrada (Mañana)</div>
                          <div className="font-mono text-sm font-semibold text-emerald-600">
                            {formatTime(record.clock_in_time)}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] text-muted-foreground">Salida (Mañana)</div>
                          <div className="font-mono text-sm font-semibold text-orange-600">
                            {record.clock_out_time ? formatTime(record.clock_out_time) : "En curso"}
                          </div>
                        </div>
                      </div>

                      {hasAfternoon && (
                        <div className="grid grid-cols-2 gap-3 rounded-xl bg-blue-50/80 p-2 text-xs">
                          <div>
                            <div className="text-[10px] text-blue-700/80">Entrada (Tarde)</div>
                            <div className="font-mono text-sm font-semibold text-emerald-700">
                              {record.afternoon_clock_in_time ? formatTime(record.afternoon_clock_in_time) : "Pendiente"}
                            </div>
                          </div>
                          <div>
                            <div className="text-[10px] text-blue-700/80">Salida (Tarde)</div>
                            <div className="font-mono text-sm font-semibold text-orange-700">
                              {record.afternoon_clock_out_time ? formatTime(record.afternoon_clock_out_time) : "Pendiente"}
                            </div>
                          </div>
                        </div>
                      )}

                      {record.clock_in_address && (
                        <div className="flex items-start gap-1.5 rounded-lg bg-slate-50/80 px-2 py-1 text-[11px] text-slate-600">
                          <MapPin className="mt-0.5 h-3 w-3 flex-shrink-0 text-slate-400" />
                          <span className="line-clamp-1">{record.clock_in_address}</span>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-col items-end gap-1">
                      <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
                        <Clock className="h-3 w-3" />
                        Total
                      </div>
                      <div className="rounded-full bg-slate-900 px-2.5 py-1 text-xs font-semibold text-white shadow-sm">
                        {totalHours}
                      </div>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
