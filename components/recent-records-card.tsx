"use client"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Clock, MapPin, Calendar, Building2 } from "lucide-react"
import { formatLocalDate, formatLocalTime } from "@/lib/timezone-utils"
import { TimeRecordWithTolerance } from "@/components/time-record-with-tolerance"
import { useEffect, useState } from "react"
import { createClient } from "@/lib/supabase/client"
import type { ToleranceSettings } from "@/lib/schedule-tolerance"

interface TimeRecord {
  id: string
  clock_in_time: string
  clock_in_address: string | null
  clock_out_time: string | null
  clock_out_address: string | null
  afternoon_clock_in_time: string | null
  afternoon_clock_out_time: string | null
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
  const supabase = createClient()
  const [tolerance, setTolerance] = useState<ToleranceSettings>({
    early_arrival_threshold: 15,
    late_arrival_tolerance: 10,
    early_departure_tolerance: 10,
    late_departure_threshold: 30,
    enabled: false,
  })

  useEffect(() => {
    const loadToleranceSettings = async () => {
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser()
        if (!user) return

        const { data: profile } = await supabase.from("profiles").select("company_id").eq("id", user.id).single()

        if (!profile) return

        const { data } = await supabase
          .from("schedule_tolerance_settings")
          .select("*")
          .eq("company_id", profile.company_id)
          .is("work_center_id", null)
          .single()

        if (data) {
          setTolerance({
            early_arrival_threshold: data.early_arrival_threshold || 15,
            late_arrival_tolerance: data.late_arrival_tolerance || 10,
            early_departure_tolerance: data.early_departure_tolerance || 10,
            late_departure_threshold: data.late_departure_threshold || 30,
            enabled: data.enabled ?? false,
          })
        }
      } catch (err) {
        console.log("[v0] No tolerance settings found")
      }
    }

    loadToleranceSettings()
  }, [])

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
              const isActive =
                !record.clock_out_time || (record.afternoon_clock_in_time && !record.afternoon_clock_out_time)
              const isSplitShift = record.afternoon_clock_in_time !== null

              return (
                <div key={record.id} className="rounded-md border bg-card p-2.5 transition-colors hover:bg-accent/50">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1.5 flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 text-xs font-medium">
                        <Calendar className="h-3 w-3 text-muted-foreground flex-shrink-0" />
                        <span className="truncate">{formatDate(record.clock_in_time)}</span>
                        {isSplitShift && (
                          <span className="ml-1 rounded bg-blue-100 px-1.5 py-0.5 text-[10px] font-medium text-blue-700">
                            Turno Partido
                          </span>
                        )}
                      </div>
                      {record.work_centers?.name && (
                        <div className="flex items-center gap-1.5 text-xs font-medium text-blue-600">
                          <Building2 className="h-3 w-3 flex-shrink-0" />
                          <span className="truncate">{record.work_centers.name}</span>
                        </div>
                      )}

                      <div className="text-[10px] text-muted-foreground font-medium">
                        {isSplitShift ? "1ª Parte:" : ""}
                      </div>
                      <TimeRecordWithTolerance
                        clockInTime={new Date(record.clock_in_time)}
                        clockOutTime={record.clock_out_time ? new Date(record.clock_out_time) : null}
                        scheduledStart={null}
                        scheduledEnd={null}
                        tolerance={tolerance}
                        showIcon={false}
                      />

                      {isSplitShift && (
                        <>
                          <div className="text-[10px] text-muted-foreground font-medium mt-1">2ª Parte:</div>
                          <div className="flex items-center gap-2 text-xs">
                            <span className="text-green-600 font-medium">
                              {formatTime(record.afternoon_clock_in_time!)}
                            </span>
                            <span className="text-muted-foreground">→</span>
                            {record.afternoon_clock_out_time ? (
                              <span className="text-red-600 font-medium">
                                {formatTime(record.afternoon_clock_out_time)}
                              </span>
                            ) : (
                              <span className="text-blue-600 font-medium animate-pulse">En curso...</span>
                            )}
                          </div>
                        </>
                      )}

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
