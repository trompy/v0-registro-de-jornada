"use client"

import { useState, useEffect, useRef } from "react"
import "leaflet/dist/leaflet.css"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent } from "@/components/ui/card"
import { Search, Navigation } from "lucide-react"

interface LocationMapProps {
  onLocationSelect: (lat: number, lng: number, address: string) => void
  initialLat?: number
  initialLng?: number
}

declare global {
  interface Window {
    L: any
  }
}

export function LocationMap({ onLocationSelect, initialLat, initialLng }: LocationMapProps) {
  const mapRef = useRef<HTMLDivElement>(null)
  const mapInstanceRef = useRef<any>(null)
  const markerInstanceRef = useRef<any>(null)
  const [searchQuery, setSearchQuery] = useState("")
  const [isLoading, setIsLoading] = useState(true)
  const [loadFailed, setLoadFailed] = useState(false)
  const [isLocating, setIsLocating] = useState(false)

  // Guardar el callback en un ref para evitar closures obsoletas
  const onLocationSelectRef = useRef(onLocationSelect)
  useEffect(() => {
    onLocationSelectRef.current = onLocationSelect
  }, [onLocationSelect])

  const getAddressFromCoordinates = async (lat: number, lng: number) => {
    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`,
      )
      const data = await response.json()
      if (data.display_name) {
        onLocationSelectRef.current(lat, lng, data.display_name)
      } else {
        onLocationSelectRef.current(lat, lng, `Ubicación: ${lat.toFixed(6)}, ${lng.toFixed(6)}`)
      }
    } catch (error) {
      console.error("Error getting address:", error)
      onLocationSelectRef.current(lat, lng, `Ubicación: ${lat.toFixed(6)}, ${lng.toFixed(6)}`)
    }
  }

  // Inicializar el mapa UNA sola vez (el div SIEMPRE está en el DOM)
  useEffect(() => {
    let cancelled = false

    const initializeMap = (): boolean => {
      if (cancelled) return true
      if (!mapRef.current || !window.L) return false
      if (mapInstanceRef.current) return true

      try {
        const L = window.L

        L.Icon.Default.mergeOptions({
          iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
          iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
          shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
        })

        const hasInitial = typeof initialLat === "number" && typeof initialLng === "number"
        const center: [number, number] = hasInitial ? [initialLat as number, initialLng as number] : [40.4168, -3.7038]

        const newMap = L.map(mapRef.current).setView(center, 13)

        L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
          maxZoom: 19,
        }).addTo(newMap)

        const newMarker = L.marker(center, { draggable: true }).addTo(newMap)

        newMarker.on("dragend", (e: any) => {
          const position = e.target.getLatLng()
          getAddressFromCoordinates(position.lat, position.lng)
        })

        newMap.on("click", (e: any) => {
          newMarker.setLatLng(e.latlng)
          getAddressFromCoordinates(e.latlng.lat, e.latlng.lng)
        })

        mapInstanceRef.current = newMap
        markerInstanceRef.current = newMarker
        setIsLoading(false)
        console.log("[v0] LocationMap: Mapa inicializado exitosamente")
        return true
      } catch (error) {
        console.error("[v0] LocationMap: Error al inicializar mapa:", error)
        setIsLoading(false)
        setLoadFailed(true)
        return true
      }
    }

    let attempts = 0
    const tryInit = () => {
      if (cancelled || mapInstanceRef.current) return
      if (initializeMap()) return
      attempts += 1
      if (attempts < 150) {
        setTimeout(tryInit, 100)
      } else {
        console.error("[v0] LocationMap: Contenedor del mapa no disponible")
        setIsLoading(false)
        setLoadFailed(true)
      }
    }

    const loadLeaflet = async () => {
      if (window.L) {
        console.log("[v0] LocationMap: Leaflet ya estaba cargado")
        return
      }
      console.log("[v0] LocationMap: Cargando Leaflet desde paquete local...")
      const leafletModule = await import("leaflet")
      window.L = (leafletModule as any).default || leafletModule
      console.log("[v0] LocationMap: Leaflet cargado")
    }

    loadLeaflet().catch((error) => {
      console.error("[v0] LocationMap: Error al cargar Leaflet:", error)
      setIsLoading(false)
      setLoadFailed(true)
    })
    tryInit()

    return () => {
      cancelled = true
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove()
        mapInstanceRef.current = null
      }
      markerInstanceRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Actualizar vista/marcador si llegan coordenadas iniciales nuevas (sin recrear el mapa)
  useEffect(() => {
    if (typeof initialLat !== "number" || typeof initialLng !== "number") return
    const m = mapInstanceRef.current
    const mk = markerInstanceRef.current
    if (!m || !mk) return
    const current = mk.getLatLng()
    if (Math.abs(current.lat - initialLat) < 1e-6 && Math.abs(current.lng - initialLng) < 1e-6) return
    m.setView([initialLat, initialLng], m.getZoom())
    mk.setLatLng([initialLat, initialLng])
  }, [initialLat, initialLng])

  const handleSearch = async () => {
    if (!searchQuery.trim()) return

    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(searchQuery)}&limit=1`,
      )
      const data = await response.json()

      if (data && data[0]) {
        const lat = Number.parseFloat(data[0].lat)
        const lng = Number.parseFloat(data[0].lon)
        const m = mapInstanceRef.current
        const mk = markerInstanceRef.current

        if (m && mk) {
          m.setView([lat, lng], 16)
          mk.setLatLng([lat, lng])
          onLocationSelectRef.current(lat, lng, data[0].display_name)
        }
      } else {
        alert("No se pudo encontrar la ubicación. Intenta con una dirección más específica.")
      }
    } catch (error) {
      console.error("Error searching location:", error)
      alert("Error al buscar la ubicación")
    }
  }

  const getCurrentLocation = () => {
    if (!navigator.geolocation) {
      alert("La geolocalización no es compatible con este navegador")
      return
    }

    setIsLocating(true)

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = position.coords.latitude
        const lng = position.coords.longitude
        const m = mapInstanceRef.current
        const mk = markerInstanceRef.current

        if (m && mk) {
          m.setView([lat, lng], 16)
          mk.setLatLng([lat, lng])
        }
        getAddressFromCoordinates(lat, lng)
        setIsLocating(false)
      },
      (error) => {
        console.error("Error getting current location:", error)
        let errorMessage = "Error al obtener la ubicación"

        switch (error.code) {
          case error.PERMISSION_DENIED:
            errorMessage = "Permiso de ubicación denegado. Por favor, permite el acceso a la ubicación en tu navegador."
            break
          case error.POSITION_UNAVAILABLE:
            errorMessage = "Información de ubicación no disponible."
            break
          case error.TIMEOUT:
            errorMessage = "Tiempo de espera agotado al obtener la ubicación."
            break
        }

        alert(errorMessage)
        setIsLocating(false)
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 60000,
      },
    )
  }

  // El contenedor del mapa SIEMPRE se renderiza; los estados van como overlay
  return (
    <div className="space-y-3">
      {/* Barra de búsqueda */}
      <div className="flex gap-2">
        <Input
          placeholder="Buscar dirección, ciudad, lugar..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          onKeyPress={(e) => e.key === "Enter" && handleSearch()}
          className="flex-1"
        />
        <Button onClick={handleSearch} size="sm">
          <Search className="h-4 w-4" />
        </Button>
        <Button onClick={getCurrentLocation} size="sm" variant="outline" title="Usar mi ubicación actual">
          <Navigation className="h-4 w-4" />
        </Button>
      </div>

      {/* Mapa */}
      <Card>
        <CardContent className="p-0 relative">
          <div
            ref={mapRef}
            style={{
              height: "300px",
              width: "100%",
              borderRadius: "7px",
              WebkitUserSelect: "none",
              userSelect: "none",
            }}
          />

          {loadFailed && (
            <div className="absolute inset-0 z-[1000] flex flex-col items-center justify-center space-y-2 rounded-lg bg-red-50">
              <p className="text-sm font-medium text-red-700">No se pudo cargar el mapa</p>
              <p className="text-xs text-red-500">Revisa tu conexión e intenta de nuevo</p>
            </div>
          )}

          {!loadFailed && (isLoading || isLocating) && (
            <div className="absolute inset-0 z-[1000] flex flex-col items-center justify-center space-y-3 bg-white/70">
              <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-blue-600" />
              <p className="text-sm text-gray-600">{isLocating ? "Obteniendo tu ubicación..." : "Cargando mapa..."}</p>
            </div>
          )}
        </CardContent>
      </Card>

      <p className="text-xs text-gray-500 text-center">
        💡 Haz click en el mapa o arrastra el marcador para seleccionar la ubicación exacta
      </p>
    </div>
  )
}

