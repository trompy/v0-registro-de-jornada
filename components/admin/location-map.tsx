"use client"

import { useState, useEffect, useRef } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent } from "@/components/ui/card"
import { Search, Navigation } from "lucide-react"
import { Capacitor } from "@capacitor/core"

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

const LocationMap = ({ onLocationSelect, initialLat, initialLng }: LocationMapProps) => {
  const mapRef = useRef<HTMLDivElement>(null)
  const [map, setMap] = useState<any>(null)
  const [marker, setMarker] = useState<any>(null)
  const [searchQuery, setSearchQuery] = useState("")
  const [isLoading, setIsLoading] = useState(true)
  const mapInstanceRef = useRef<any>(null)

  useEffect(() => {
    console.log("[v0] LocationMap: Iniciando carga del mapa")
    console.log("[v0] LocationMap: Platform:", Capacitor.getPlatform())
    console.log("[v0] LocationMap: isNative:", Capacitor.isNativePlatform())

    // Cargar Leaflet CSS y JS dinámicamente
    const loadLeaflet = async () => {
      // Verificar si ya está cargado
      if (window.L) {
        console.log("[v0] LocationMap: Leaflet ya está cargado")
        initializeMap()
        return
      }

      try {
        console.log("[v0] LocationMap: Cargando Leaflet desde paquete local...")
        await import("leaflet/dist/leaflet.css")
        const leafletModule = await import("leaflet")
        window.L = (leafletModule as any).default || leafletModule
        console.log("[v0] LocationMap: Leaflet cargado desde paquete local")
        initializeMap()
        return
      } catch (error) {
        console.error("[v0] LocationMap: Error al cargar Leaflet local, usando CDN", error)
      }

      console.log("[v0] LocationMap: Cargando Leaflet desde CDN...")

      // Cargar CSS
      const link = document.createElement("link")
      link.rel = "stylesheet"
      link.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"
      link.integrity = "sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY="
      link.crossOrigin = ""
      document.head.appendChild(link)

      // Cargar JS
      const script = document.createElement("script")
      script.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"
      script.integrity = "sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo="
      script.crossOrigin = ""
      script.onload = () => {
        console.log("[v0] LocationMap: Leaflet cargado exitosamente")
        initializeMap()
      }
      script.onerror = (err) => {
        console.error("[v0] LocationMap: Error al cargar Leaflet", err)
        setIsLoading(false)
      }
      document.head.appendChild(script)
    }

    const initializeMap = () => {
      if (!mapRef.current || !window.L) {
        console.log("[v0] LocationMap: Map container o Leaflet no están listos")
        return
      }
      if (mapInstanceRef.current) {
        return
      }

      try {
        console.log("[v0] LocationMap: Inicializando mapa...")
        const center = initialLat && initialLng ? [initialLat, initialLng] : [40.4168, -3.7038] // Madrid por defecto

        const newMap = window.L.map(mapRef.current).setView(center, 13)

        window.L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
          maxZoom: 19,
        }).addTo(newMap)

        // Crear marcador
        const newMarker = window.L.marker(center, {
          draggable: true,
        }).addTo(newMap)

        // Evento cuando se mueve el marcador
        newMarker.on("dragend", (e: any) => {
          const marker = e.target
          const position = marker.getLatLng()
          getAddressFromCoordinates(position.lat, position.lng)
        })

        // Click en el mapa para mover el marcador
        newMap.on("click", (e: any) => {
          newMarker.setLatLng(e.latlng)
          getAddressFromCoordinates(e.latlng.lat, e.latlng.lng)
        })

        mapInstanceRef.current = newMap
        setMap(newMap)
        setMarker(newMarker)
        setIsLoading(false)
        console.log("[v0] LocationMap: Mapa inicializado exitosamente")
      } catch (error) {
        console.error("[v0] LocationMap: Error al inicializar mapa:", error)
        setIsLoading(false)
      }
    }

    loadLeaflet()

    return () => {
      if (mapInstanceRef.current) {
        console.log("[v0] LocationMap: Limpiando mapa")
        mapInstanceRef.current.remove()
        mapInstanceRef.current = null
      }
    }
  }, [initialLat, initialLng])

  const getAddressFromCoordinates = async (lat: number, lng: number) => {
    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`,
      )
      const data = await response.json()

      if (data.display_name) {
        onLocationSelect(lat, lng, data.display_name)
      } else {
        onLocationSelect(lat, lng, `Ubicación: ${lat.toFixed(6)}, ${lng.toFixed(6)}`)
      }
    } catch (error) {
      console.error("[v0] LocationMap: Error al obtener dirección:", error)
      onLocationSelect(lat, lng, `Ubicación: ${lat.toFixed(6)}, ${lng.toFixed(6)}`)
    }
  }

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

        if (map && marker) {
          map.setView([lat, lng], 16)
          marker.setLatLng([lat, lng])
          onLocationSelect(lat, lng, data[0].display_name)
        }
      } else {
        alert("No se pudo encontrar la ubicación. Intenta con una dirección más específica.")
      }
    } catch (error) {
      console.error("[v0] LocationMap: Error al buscar ubicación:", error)
      alert("Error al buscar la ubicación")
    }
  }

  const getCurrentLocation = () => {
    if (!navigator.geolocation) {
      alert("La geolocalización no es compatible con este navegador")
      return
    }

    setIsLoading(true)

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = position.coords.latitude
        const lng = position.coords.longitude

        if (map && marker) {
          map.setView([lat, lng], 16)
          marker.setLatLng([lat, lng])
          getAddressFromCoordinates(lat, lng)
        }
        setIsLoading(false)
      },
      (error) => {
        console.error("[v0] LocationMap: Error al obtener ubicación:", error)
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
        setIsLoading(false)
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 60000,
      },
    )
  }

  if (isLoading) {
    return (
      <Card>
        <CardContent className="p-6 text-center">
          <div className="h-64 flex flex-col items-center justify-center space-y-3">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
            <p className="text-sm text-gray-600">Cargando mapa...</p>
            <p className="text-xs text-gray-500">Esto puede tomar unos segundos</p>
          </div>
        </CardContent>
      </Card>
    )
  }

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
        <CardContent className="p-0">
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
        </CardContent>
      </Card>

      <p className="text-xs text-gray-500 text-center">
        💡 Haz click en el mapa o arrastra el marcador para seleccionar la ubicación exacta
      </p>
    </div>
  )
}

export { LocationMap }
