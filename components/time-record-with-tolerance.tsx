"use client"

import { Badge } from "@/components/ui/badge"
import {
  calculateArrivalStatus,
  calculateDepartureStatus,
  getStatusBadgeClass,
  type ToleranceSettings,
} from "@/lib/schedule-tolerance"
import { Clock } from "lucide-react"

interface TimeRecordWithToleranceProps {
  clockInTime: Date
  clockOutTime?: Date | null
  scheduledStart?: string | null
  scheduledEnd?: string | null
  tolerance: ToleranceSettings
  showIcon?: boolean
}

export function TimeRecordWithTolerance({
  clockInTime,
  clockOutTime,
  scheduledStart,
  scheduledEnd,
  tolerance,
  showIcon = true,
}: TimeRecordWithToleranceProps) {
  const arrivalStatus = calculateArrivalStatus(clockInTime, scheduledStart || null, tolerance)
  const departureStatus = clockOutTime ? calculateDepartureStatus(clockOutTime, scheduledEnd || null, tolerance) : null

  return (
    <div className="flex items-center gap-2 flex-wrap">
      {showIcon && <Clock className="h-4 w-4 text-muted-foreground" />}

      <div className="flex items-center gap-2">
        <span className="text-sm font-medium">
          {clockInTime.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })}
        </span>
        {tolerance.enabled && scheduledStart && (
          <Badge variant="outline" className={`text-xs ${getStatusBadgeClass(arrivalStatus.color)}`}>
            {arrivalStatus.label}
          </Badge>
        )}
      </div>

      {clockOutTime && (
        <>
          <span className="text-muted-foreground">→</span>
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium">
              {clockOutTime.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })}
            </span>
            {tolerance.enabled && scheduledEnd && departureStatus && (
              <Badge variant="outline" className={`text-xs ${getStatusBadgeClass(departureStatus.color)}`}>
                {departureStatus.label}
              </Badge>
            )}
          </div>
        </>
      )}
    </div>
  )
}
