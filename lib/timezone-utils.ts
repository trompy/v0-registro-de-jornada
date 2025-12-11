/**
 * Utilidades para manejo consistente de zonas horarias
 */

/**
 * Convierte una fecha UTC a la zona horaria local del usuario
 */
export function formatLocalDateTime(utcDateString: string): string {
  const date = new Date(utcDateString)
  return date.toLocaleString("es-ES", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  })
}

/**
 * Convierte una fecha UTC a solo la hora local
 */
export function formatLocalTime(utcDateString: string): string {
  const date = new Date(utcDateString)
  return date.toLocaleTimeString("es-ES", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  })
}

/**
 * Convierte una fecha UTC a solo la fecha local
 */
export function formatLocalDate(utcDateString: string): string {
  const date = new Date(utcDateString)
  return date.toLocaleDateString("es-ES", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  })
}

/**
 * Obtiene la fecha y hora actual en la zona horaria local del usuario
 * y la convierte a ISO string para guardar en la base de datos
 */
export function getCurrentLocalISOString(): string {
  return new Date().toISOString()
}

/**
 * Obtiene el offset de zona horaria del usuario en minutos
 */
export function getTimezoneOffset(): number {
  return new Date().getTimezoneOffset()
}

/**
 * Obtiene el nombre de la zona horaria del usuario
 */
export function getTimezoneName(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone
}
