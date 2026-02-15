// Utility functions para calcular tolerancia horaria y marcadores visuales

export interface ToleranceSettings {
  early_arrival_threshold: number
  late_arrival_tolerance: number
  early_departure_tolerance: number
  late_departure_threshold: number
  enabled: boolean
}

export interface TimeStatus {
  status: "early" | "on-time" | "late-tolerance" | "late" | "early-departure" | "late-departure" | "unknown"
  color: string
  label: string
  minutes_difference: number
}

export function parseTimeString(timeStr: string): { hours: number; minutes: number } {
  const [hours, minutes] = timeStr.split(":").map(Number)
  return { hours, minutes }
}

export function getMinutesFromMidnight(date: Date): number {
  return date.getHours() * 60 + date.getMinutes()
}

export function calculateArrivalStatus(
  clockInTime: Date,
  scheduledStart: string | null,
  tolerance: ToleranceSettings,
): TimeStatus {
  if (!scheduledStart || !tolerance.enabled) {
    return {
      status: "unknown",
      color: "gray",
      label: "Sin horario",
      minutes_difference: 0,
    }
  }

  const actualMinutes = getMinutesFromMidnight(clockInTime)
  const scheduled = parseTimeString(scheduledStart)
  const scheduledMinutes = scheduled.hours * 60 + scheduled.minutes

  const difference = actualMinutes - scheduledMinutes

  // Llegada temprana (más de X minutos antes)
  if (difference <= -tolerance.early_arrival_threshold) {
    return {
      status: "early",
      color: "green",
      label: `${Math.abs(difference)} min antes`,
      minutes_difference: difference,
    }
  }

  // Llegada a tiempo (dentro del rango de tolerancia antes o un poco después)
  if (difference >= -tolerance.early_arrival_threshold && difference <= tolerance.late_arrival_tolerance) {
    return {
      status: "on-time",
      color: "blue",
      label:
        difference === 0
          ? "A tiempo"
          : difference > 0
            ? `${difference} min tarde`
            : `${Math.abs(difference)} min antes`,
      minutes_difference: difference,
    }
  }

  // Llegada con retraso leve (dentro de tolerancia ampliada)
  if (difference > tolerance.late_arrival_tolerance && difference <= tolerance.late_arrival_tolerance * 2) {
    return {
      status: "late-tolerance",
      color: "yellow",
      label: `${difference} min tarde`,
      minutes_difference: difference,
    }
  }

  // Llegada tarde (fuera de tolerancia)
  return {
    status: "late",
    color: "red",
    label: `${difference} min tarde`,
    minutes_difference: difference,
  }
}

export function calculateDepartureStatus(
  clockOutTime: Date,
  scheduledEnd: string | null,
  tolerance: ToleranceSettings,
): TimeStatus {
  if (!scheduledEnd || !tolerance.enabled) {
    return {
      status: "unknown",
      color: "gray",
      label: "Sin horario",
      minutes_difference: 0,
    }
  }

  const actualMinutes = getMinutesFromMidnight(clockOutTime)
  const scheduled = parseTimeString(scheduledEnd)
  const scheduledMinutes = scheduled.hours * 60 + scheduled.minutes

  const difference = actualMinutes - scheduledMinutes

  // Salida temprana (antes de la hora)
  if (difference < -tolerance.early_departure_tolerance) {
    return {
      status: "early-departure",
      color: "orange",
      label: `${Math.abs(difference)} min antes`,
      minutes_difference: difference,
    }
  }

  // Salida a tiempo (dentro de tolerancia o después de hora)
  if (difference >= -tolerance.early_departure_tolerance && difference <= tolerance.late_departure_threshold) {
    return {
      status: "on-time",
      color: "blue",
      label:
        difference === 0
          ? "A tiempo"
          : difference > 0
            ? `${difference} min después`
            : `${Math.abs(difference)} min antes`,
      minutes_difference: difference,
    }
  }

  // Salida tardía (muy después de hora programada)
  return {
    status: "late-departure",
    color: "green",
    label: `${difference} min después`,
    minutes_difference: difference,
  }
}

export function getStatusBadgeClass(color: string): string {
  switch (color) {
    case "green":
      return "bg-green-100 text-green-800 border-green-200"
    case "blue":
      return "bg-blue-100 text-blue-800 border-blue-200"
    case "yellow":
      return "bg-yellow-100 text-yellow-800 border-yellow-200"
    case "red":
      return "bg-red-100 text-red-800 border-red-200"
    case "orange":
      return "bg-orange-100 text-orange-800 border-orange-200"
    default:
      return "bg-gray-100 text-gray-800 border-gray-200"
  }
}
