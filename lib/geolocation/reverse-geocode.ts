/**
 * Geocodificación inversa: Convierte coordenadas GPS en dirección legible
 * Usa la API gratuita de Nominatim (OpenStreetMap)
 */

export async function reverseGeocode(latitude: number, longitude: number): Promise<string> {
  try {
    const response = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}&zoom=18&addressdetails=1`,
      {
        headers: {
          "User-Agent": "TimeTrackingApp/1.0",
        },
      },
    )

    if (!response.ok) {
      throw new Error("Error en la API de geocodificación")
    }

    const data = await response.json()

    if (data.error) {
      return `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`
    }

    // Construir dirección legible
    const address = data.address
    const parts = []

    if (address.road) parts.push(address.road)
    if (address.house_number) parts.push(address.house_number)
    if (address.suburb || address.neighbourhood) parts.push(address.suburb || address.neighbourhood)
    if (address.city || address.town || address.village) {
      parts.push(address.city || address.town || address.village)
    }
    if (address.postcode) parts.push(address.postcode)

    return parts.length > 0 ? parts.join(", ") : `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`
  } catch (error) {
    console.error("Error en geocodificación inversa:", error)
    return `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`
  }
}
