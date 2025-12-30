"use client"

import { useState, useEffect, useRef } from "react"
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
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    return () => {
      if (markerInstanceRef.current) {
        markerInstanceRef.current.remove()
        markerInstanceRef.current = null
      }
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove()
        mapInstanceRef.current = null
      }
    }
  }, [])

  useEffect(() => {
    if (mapInstanceRef.current) {
      return
    }

    const loadLeaflet = () => {
      // Verificar si ya está cargado
      if (window.L) {
        initializeMap()
        return
      }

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
        setTimeout(() => {
          initializeMap()
        }, 200)
      }
      script.onerror = () => {
        console.error("Failed to load Leaflet")
        setError("Error al cargar el mapa. Verifica tu conexión a internet.")
        setIsLoading(false)
      }
      document.head.appendChild(script)
    }

    const initializeMap = () => {
      if (!mapRef.current) {
        console.log("[v0] Map container not ready")
        return
      }

      if (!window.L) {
        console.log("[v0] Leaflet not loaded yet")
        return
      }

      if (mapInstanceRef.current) {
        console.log("[v0] Map already initialized")
        setTimeout(() => {
          mapInstanceRef.current?.invalidateSize()
        }, 100)
        return
      }

      try {
        console.log("[v0] Initializing map...")
        const L = window.L

        if (!L.Icon.Default.prototype._getIconUrl_fixed) {
          delete L.Icon.Default.prototype._getIconUrl
          L.Icon.Default.mergeOptions({
            iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
            iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
            shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
          })
          L.Icon.Default.prototype._getIconUrl_fixed = true
        }

        const center = initialLat && initialLng ? [initialLat, initialLng] : [40.4168, -3.7038] // Madrid por defecto

        const newMap = window.L.map(mapRef.current, {
          center: center,
          zoom: 13,
          zoomControl: true,
          attributionControl: true,
        })

        // Agregar capa de tiles de OpenStreetMap
        window.L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
          maxZoom: 19,
        }).addTo(newMap)

        // Crear marcador
        const newMarker = window.L.marker(center, {
          draggable: true,
        }).addTo(newMap)

        mapInstanceRef.current = newMap
        markerInstanceRef.current = newMarker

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

        setTimeout(() => {
          newMap.invalidateSize()
        }, 250)

        const resizeObserver = new ResizeObserver(() => {
          if (mapInstanceRef.current) {
            mapInstanceRef.current.invalidateSize()
          }
        })
        resizeObserver.observe(mapRef.current)

        setIsLoading(false)
        setError(null)
        console.log("[v0] Map initialized successfully")
      } catch (error) {
        console.error("[v0] Error initializing map:", error)
        setError("Error al inicializar el mapa")
        setIsLoading(false)
      }
    }

    loadLeaflet()
  }, [initialLat, initialLng])

  const getAddressFromCoordinates = async (lat: number, lng: number) => {
    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`,
        {
          headers: {
            "User-Agent": "WorkTimeTracker/1.0",
          },
        },
      )
      const data = await response.json()

      if (data.display_name) {
        onLocationSelect(lat, lng, data.display_name)
      } else {
        onLocationSelect(lat, lng, `Ubicación: ${lat.toFixed(6)}, ${lng.toFixed(6)}`)
      }
    } catch (error) {
      console.error("Error getting address:", error)
      onLocationSelect(lat, lng, `Ubicación: ${lat.toFixed(6)}, ${lng.toFixed(6)}`)
    }
  }

  const handleSearch = async () => {
    if (!searchQuery.trim()) return

    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(searchQuery)}&limit=1`,
        {
          headers: {
            "User-Agent": "WorkTimeTracker/1.0",
          },
        },
      )
      const data = await response.json()

      if (data && data[0]) {
        const lat = Number.parseFloat(data[0].lat)
        const lng = Number.parseFloat(data[0].lon)

        if (mapInstanceRef.current && markerInstanceRef.current) {
          mapInstanceRef.current.setView([lat, lng], 16)
          markerInstanceRef.current.setLatLng([lat, lng])
          onLocationSelect(lat, lng, data[0].display_name)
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

    setIsLoading(true)

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = position.coords.latitude
        const lng = position.coords.longitude

        if (mapInstanceRef.current && markerInstanceRef.current) {
          mapInstanceRef.current.setView([lat, lng], 16)
          markerInstanceRef.current.setLatLng([lat, lng])
          getAddressFromCoordinates(lat, lng)
        }
        setIsLoading(false)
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
        setIsLoading(false)
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 60000,
      },
    )
  }

  if (error) {
    return (
      <Card>
        <CardContent className="p-6 text-center">
          <div className="h-64 flex flex-col items-center justify-center space-y-3">
            <p className="text-sm text-red-600">{error}</p>
            <Button onClick={() => window.location.reload()} variant="outline" size="sm">
              Reintentar
            </Button>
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
      <Card className="overflow-hidden border shadow-sm">
        <CardContent className="p-0 relative h-[300px] w-full bg-gray-100">
          {isLoading && (
            <div className="absolute inset-0 flex flex-col items-center justify-center z-10 bg-white/80 backdrop-blur-sm">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mb-2"></div>
              <span className="text-sm text-gray-600">Cargando mapa...</span>
            </div>
          )}
          <div
            ref={mapRef}
            className="h-full w-full z-0"
            style={{
              height: "300px",
              minHeight: "300px", // Enforce min-height
              width: "100%",
            }}
          />
        </CardContent>
      </Card>

      <p className="text-xs text-gray-500 text-center">
        Haz click en el mapa o arrastra el marcador para seleccionar la ubicación exacta
      </p>
    </div>
  )
}
