/**
 * Normaliza un número de teléfono eliminando espacios, guiones y paréntesis
 */
export function normalizePhoneNumber(phone: string): string {
  return phone.replace(/[\s\-()]/g, "")
}

/**
 * Verifica si un string parece ser un número de teléfono
 */
export function isPhoneNumber(input: string): boolean {
  return /^[0-9+\-\s()]+$/.test(input.trim())
}

/**
 * Busca coincidencias flexibles de números de teléfono
 * Compara tanto el número completo como el número sin prefijo
 */
export function phoneNumberMatches(stored: string, input: string): boolean {
  const normalizedStored = normalizePhoneNumber(stored)
  const normalizedInput = normalizePhoneNumber(input)

  // Coincidencia exacta
  if (normalizedStored === normalizedInput) {
    return true
  }

  // Coincidencia sin prefijo (ej: +34612345678 vs 612345678)
  // El input sin prefijo coincide con el final del número almacenado
  if (normalizedStored.endsWith(normalizedInput)) {
    return true
  }

  // El número almacenado sin prefijo coincide con el input
  if (normalizedInput.endsWith(normalizedStored)) {
    return true
  }

  return false
}
