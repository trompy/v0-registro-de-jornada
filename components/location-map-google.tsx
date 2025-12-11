"use client"

import { useState, useEffect, useRef, useCallback } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent } from "@/components/ui/card"
import { Search, Navigation } from 'lucide-react'

interface LocationMapProps {
  onLocationSelect: (lat: number, lng: number, address: string) => void
  initialLat?: number
  initialLng?: number
}

declare global {
  interface Window {
    google: any
    initGoogleMap: () => void
  }
}

const defaultCenter = {
  lat: 40.4168,
  lng: -3.7038, // Madrid
}

export function LocationMapGoogle({ onLocationSelect, initialLat, initialLng }: LocationMapProps) {
  const [searchQuery, setSearchQuery] = useState("")
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [markerPosition, setMarkerPosition] = useState<{ lat: number; lng: number } | null>(null)
  const [selectedAddress, setSelectedAddress] = useState("")
  const mapRef = useRef<HTMLDivElement>(null)
  const mapInstanceRef = useRef<any>(null)
  const markerInstanceRef = useRef<any>(null)
  const geocoderRef = useRef<any>(null)

  // Usar API key de Google Maps (opcional, funciona sin key en desarrollo limitado)
  const GOOGLE_MAPS_API_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || ""

  useEffect(() => {
    const loadGoogleMaps = () => {
      if (window.google && window.google.maps) {
        initializeMap()
        return
      }

      // Cargar script de Google Maps
      const existingScript = document.querySelector('script[src*="maps.googleapis.com"]')
      if (existingScript) {
        // Ya está cargando, esperar
        const checkInterval = setInterval(() => {
          if (window.google && window.google.maps) {
            clearInterval(checkInterval)
            initializeMap()
          }
        }, 100)
        
        setTimeout(() => {
          clearInterval(checkInterval)
          if (!window.google || !window.google.maps) {
            setError("Error al cargar Google Maps. Verifica tu conexión.")
            setIsLoading(false)
          }
        }, 15000)
        return
      }

      const script = document.createElement("script")
      script.src = `https://maps.googleapis.com/maps/api/js?key=${GOOGLE_MAPS_API_KEY}&libraries=places&callback=initGoogleMap`
      script.async = true
      script.defer = true
      
      window.initGoogleMap = () => {
        if (window.google && window.google.maps) {
          initializeMap()
        } else {
          setError("Google Maps no se inicializó correctamente.")
          setIsLoading(false)
        }
      }
      
      script.onerror = () => {
        setError("Error al cargar Google Maps. Verifica tu conexión a internet.")
        setIsLoading(false)
      }
      
      document.head.appendChild(script)
    }

    if (mapRef.current) {
      loadGoogleMaps()
    }

    return () => {
      if (markerInstanceRef.current) {
        markerInstanceRef.current.setMap(null)
      }
      if (mapInstanceRef.current) {
        // Limpiar listeners
        window.google?.maps?.event?.clearInstanceListeners?.(mapInstanceRef.current)
      }
    }
  }, [])

  const initializeMap = () => {
    if (!mapRef.current || !window.google || !window.google.maps) {
      setTimeout(initializeMap, 100)
      return
    }

    try {
      const center = markerPosition || (initialLat && initialLng ? { lat: initialLat, lng: initialLng } : defaultCenter)
      
      const map = new window.google.maps.Map(mapRef.current, {
        center: center,
        zoom: markerPosition ? 15 : 13,
        zoomControl: true,
        streetViewControl: false,
        mapTypeControl: false,
        fullscreenControl: true,
      })

      mapInstanceRef.current = map
      geocoderRef.current = new window.google.maps.Geocoder()

      // Click en el mapa
      map.addListener("click", (e: any) => {
        if (e.latLng) {
          const lat = e.latLng.lat()
          const lng = e.latLng.lng()
          const pos = { lat, lng }
          setMarkerPosition(pos)
          getAddressFromCoordinates(lat, lng)
        }
      })

      // Crear marcador
      if (initialLat && initialLng) {
        const pos = { lat: initialLat, lng: initialLng }
        setMarkerPosition(pos)
        createMarker(pos)
        getAddressFromCoordinates(initialLat, initialLng)
      } else {
        setMarkerPosition(defaultCenter)
        createMarker(defaultCenter)
      }

      // Forzar redibujado
      setTimeout(() => {
        window.google?.maps?.event?.trigger(map, "resize")
      }, 100)

      setIsLoading(false)
      setError(null)
    } catch (err) {
      console.error("Error initializing Google Map:", err)
      setError("Error al inicializar el mapa: " + (err instanceof Error ? err.message : "Error desconocido"))
      setIsLoading(false)
    }
  }

  const createMarker = (position: { lat: number; lng: number }) => {
    if (!mapInstanceRef.current || !window.google) return

    if (markerInstanceRef.current) {
      markerInstanceRef.current.setMap(null)
    }

    const marker = new window.google.maps.Marker({
      position: position,
      map: mapInstanceRef.current,
      draggable: true,
    })

    marker.addListener("dragend", (e: any) => {
      if (e.latLng) {
        const lat = e.latLng.lat()
        const lng = e.latLng.lng()
        setMarkerPosition({ lat, lng })
        getAddressFromCoordinates(lat, lng)
      }
    })

    markerInstanceRef.current = marker
  }

  const getAddressFromCoordinates = (lat: number, lng: number) => {
    if (!geocoderRef.current) return

    geocoderRef.current.geocode(
      { location: { lat, lng } },
      (results: any[], status: string) => {
        if (status === "OK" && results && results[0]) {
          const address = results[0].formatted_address
          setSelectedAddress(address)
          onLocationSelect(lat, lng, address)
        } else {
          const address = `Ubicación: ${lat.toFixed(6)}, ${lng.toFixed(6)}`
          setSelectedAddress(address)
          onLocationSelect(lat, lng, address)
        }
      }
    )
  }

  const handleSearch = async () => {
    if (!searchQuery.trim() || !mapInstanceRef.current || !window.google) return

    try {
      const service = new window.google.maps.places.PlacesService(mapInstanceRef.current)
      const request = {
        query: searchQuery,
        fields: ["geometry", "formatted_address", "name"],
      }

      service.findPlaceFromQuery(request, (results: any[], status: string) => {
        if (status === window.google.maps.places.PlacesServiceStatus.OK && results && results[0]) {
          const place = results[0]
          if (place.geometry?.location) {
            const lat = place.geometry.location.lat()
            const lng = place.geometry.location.lng()
            const pos = { lat, lng }
            setMarkerPosition(pos)
            mapInstanceRef.current.setCenter(pos)
            mapInstanceRef.current.setZoom(16)
            createMarker(pos)
            getAddressFromCoordinates(lat, lng)
          }
        } else {
          alert("No se pudo encontrar la ubicación. Intenta con una dirección más específica.")
        }
      })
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
        const pos = { lat, lng }
        
        setMarkerPosition(pos)
        if (mapInstanceRef.current) {
          mapInstanceRef.current.setCenter(pos)
          mapInstanceRef.current.setZoom(16)
        }
        createMarker(pos)
        getAddressFromCoordinates(lat, lng)
        setIsLoading(false)
      },
      (error) => {
        console.error("Error getting current location:", error)
        alert("Error al obtener la ubicación")
        setIsLoading(false)
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 60000
      }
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
        <Button onClick={handleSearch} size="sm" className="bg-blue-600 hover:bg-blue-700 text-white">
          <Search className="h-4 w-4" />
        </Button>
        <Button onClick={getCurrentLocation} size="sm" className="bg-green-600 hover:bg-green-700 text-white" title="Usar mi ubicación actual">
          <Navigation className="h-4 w-4" />
        </Button>
      </div>

      {/* Mapa */}
      <Card>
        <CardContent className="p-0">
          <div 
            ref={mapRef}
            style={{
              width: "100%",
              height: "400px",
              borderRadius: "7px",
            }}
          />
        </CardContent>
      </Card>
      
      {selectedAddress && (
        <p className="text-xs text-gray-500 text-center">
          {selectedAddress}
        </p>
      )}
      
      <p className="text-xs text-gray-500 text-center">
        Haz click en el mapa o arrastra el marcador para seleccionar la ubicación exacta
      </p>
    </div>
  )
}
