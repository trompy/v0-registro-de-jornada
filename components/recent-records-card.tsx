import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Clock, MapPin, Calendar, Building2 } from "lucide-react"
import { formatLocalDate, formatLocalTime } from "@/lib/timezone-utils"

interface TimeRecord {
  id: string
  clock_in_time: string
  clock_in_address: string | null
  clock_out_time: string | null
  clock_out_address: string | null
  total_hours: number | null
  work_center_id?: string
  work_centers?: {
    name: string
  }
}

interface RecentRecordsCardProps {
  records: TimeRecord[]
}

export function RecentRecordsCard({ records }: RecentRecordsCardProps) {
  const formatDate = (dateString: string) => {
    return formatLocalDate(dateString)
  }

  const formatTime = (dateString: string) => {
    return formatLocalTime(dateString)
  }

  const formatHours = (hours: number | null, isActive: boolean) => {
    if (isActive || hours === null || hours === 0) {
      return "0h 0m"
    }
    const h = Math.floor(hours)
    const m = Math.round((hours - h) * 60)
    return `${h}h ${m}m`
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Calendar className="h-4 w-4 text-green-600" />
          Registros Recientes
        </CardTitle>
        <CardDescription className="text-xs">Tus últimos fichajes</CardDescription>
      </CardHeader>
      <CardContent>
        {records.length === 0 ? (
          <div className="py-6 text-center text-xs text-muted-foreground">No hay registros todavía</div>
        ) : (
          <div className="space-y-2">
            {records.map((record) => {
              const isActive = !record.clock_out_time
              return (
                <div key={record.id} className="rounded-md border bg-card p-2.5 transition-colors hover:bg-accent/50">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1.5 flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 text-xs font-medium">
                        <Calendar className="h-3 w-3 text-muted-foreground flex-shrink-0" />
                        <span className="truncate">{formatDate(record.clock_in_time)}</span>
                      </div>
                      {record.work_centers?.name && (
                        <div className="flex items-center gap-1.5 text-xs font-medium text-blue-600">
                          <Building2 className="h-3 w-3 flex-shrink-0" />
                          <span className="truncate">{record.work_centers.name}</span>
                        </div>
                      )}
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div>
                          <div className="text-[10px] text-muted-foreground">Entrada</div>
                          <div className="font-mono text-xs font-semibold text-green-600">
                            {formatTime(record.clock_in_time)}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] text-muted-foreground">Salida</div>
                          <div className="font-mono text-xs font-semibold text-orange-600">
                            {record.clock_out_time ? formatTime(record.clock_out_time) : "En curso"}
                          </div>
                        </div>
                      </div>
                      {record.clock_in_address && (
                        <div className="flex items-start gap-1 text-[10px] text-muted-foreground">
                          <MapPin className="mt-0.5 h-2.5 w-2.5 flex-shrink-0" />
                          <span className="line-clamp-1">{record.clock_in_address}</span>
                        </div>
                      )}
                    </div>
                    <div className="flex flex-col items-end gap-0.5 flex-shrink-0">
                      <Clock className="h-3 w-3 text-muted-foreground" />
                      {isActive ? (
                        <div className="text-xs font-bold text-blue-600">En curso</div>
                      ) : (
                        <div className="font-mono text-xs font-bold">{formatHours(record.total_hours, isActive)}</div>
                      )}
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
