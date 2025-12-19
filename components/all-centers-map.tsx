"use client"

import { useEffect, useRef, useState } from "react"
import { Card, CardContent } from "@/components/ui/card"
import { MapPin, Navigation } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Capacitor } from "@capacitor/core"

interface WorkCenter {
  id: string
  name: string
  address: string
  latitude: number
  longitude: number
  is_active: boolean
}

interface AllCentersMapProps {
  workCenters: WorkCenter[]
}

export function AllCentersMap({ workCenters }: AllCentersMapProps) {
  const mapRef = useRef<HTMLDivElement>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedCenter, setSelectedCenter] = useState<WorkCenter | null>(null)

  useEffect(() => {
    console.log("[v0] AllCentersMap: Iniciando carga del mapa")
    console.log("[v0] AllCentersMap: Platform:", Capacitor.getPlatform())
    console.log("[v0] AllCentersMap: Centros a mostrar:", workCenters.length)

    const loadMapLibraries = async () => {
      try {
        // Cargar Leaflet CSS
        if (!document.getElementById("leaflet-css")) {
          console.log("[v0] AllCentersMap: Cargando Leaflet CSS...")
          const link = document.createElement("link")
          link.id = "leaflet-css"
          link.rel = "stylesheet"
          link.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"
          link.integrity = "sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY="
          link.crossOrigin = ""
          document.head.appendChild(link)
        }

        if (!document.getElementById("center-tooltip-styles")) {
          const style = document.createElement("style")
          style.id = "center-tooltip-styles"
          style.textContent = `
            .center-name-tooltip {
              background: transparent !important;
              border: none !important;
              box-shadow: none !important;
              padding: 0 !important;
            }
            .center-name-tooltip::before {
              display: none !important;
            }
          `
          document.head.appendChild(style)
        }

        // Cargar Leaflet JS
        if (!window.L) {
          console.log("[v0] AllCentersMap: Cargando Leaflet JS...")
          await new Promise<void>((resolve, reject) => {
            const script = document.createElement("script")
            script.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"
            script.integrity = "sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo="
            script.crossOrigin = ""
            script.onload = () => {
              console.log("[v0] AllCentersMap: Leaflet JS cargado exitosamente")
              resolve()
            }
            script.onerror = (err) => {
              console.error("[v0] AllCentersMap: Error al cargar Leaflet JS", err)
              reject(new Error("Failed to load Leaflet"))
            }
            document.body.appendChild(script)
          })
        } else {
          console.log("[v0] AllCentersMap: Leaflet ya está cargado")
        }

        // Inicializar el mapa
        if (mapRef.current && window.L && workCenters.length > 0) {
          console.log("[v0] AllCentersMap: Inicializando mapa con", workCenters.length, "centros")

          // Limpiar mapa existente si hay
          mapRef.current.innerHTML = ""

          // Calcular el centro y zoom para mostrar todos los centros
          const bounds = window.L.latLngBounds(workCenters.map((center) => [center.latitude, center.longitude]))

          const map = window.L.map(mapRef.current).fitBounds(bounds, { padding: [50, 50] })

          window.L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
            maxZoom: 19,
          }).addTo(map)

          // Crear icono personalizado para centros activos
          const activeIcon = window.L.divIcon({
            className: "custom-div-icon",
            html: `
              <div style="
                background: linear-gradient(135deg, #22c55e 0%, #16a34a 100%);
                width: 40px;
                height: 40px;
                border-radius: 50% 50% 50% 0;
                transform: rotate(-45deg);
                border: 3px solid white;
                box-shadow: 0 4px 6px rgba(0,0,0,0.3);
                display: flex;
                align-items: center;
                justify-content: center;
              ">
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="white" stroke="white" strokeWidth="2" style="transform: rotate(45deg)">
                  <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path>
                  <circle cx="12" cy="10" r="3"></circle>
                </svg>
              </div>
            `,
            iconSize: [40, 40],
            iconAnchor: [20, 40],
          })

          // Crear icono para centros inactivos
          const inactiveIcon = window.L.divIcon({
            className: "custom-div-icon",
            html: `
              <div style="
                background: linear-gradient(135deg, #94a3b8 0%, #64748b 100%);
                width: 40px;
                height: 40px;
                border-radius: 50% 50% 50% 0;
                transform: rotate(-45deg);
                border: 3px solid white;
                box-shadow: 0 4px 6px rgba(0,0,0,0.3);
                display: flex;
                align-items: center;
                justify-content: center;
              ">
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="white" stroke="white" strokeWidth="2" style="transform: rotate(45deg)">
                  <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path>
                  <circle cx="12" cy="10" r="3"></circle>
                </svg>
              </div>
            `,
            iconSize: [40, 40],
            iconAnchor: [20, 40],
          })

          // Añadir marcadores para cada centro
          workCenters.forEach((center) => {
            const marker = window.L.marker([center.latitude, center.longitude], {
              icon: center.is_active ? activeIcon : inactiveIcon,
            }).addTo(map)

            // Crear popup con información del centro
            const popupContent = `
              <div style="min-width: 200px;">
                <h3 style="font-weight: bold; font-size: 16px; margin-bottom: 8px;">${center.name}</h3>
                <p style="color: #64748b; font-size: 14px; margin-bottom: 4px;">${center.address}</p>
                <p style="font-size: 12px; color: ${center.is_active ? "#22c55e" : "#94a3b8"}; font-weight: 500;">
                  ${center.is_active ? "✓ Activo" : "○ Inactivo"}
                </p>
              </div>
            `

            marker.bindPopup(popupContent)

            const tooltipContent = `
              <div style="
                background: ${center.is_active ? "rgba(34, 197, 94, 0.95)" : "rgba(148, 163, 184, 0.95)"};
                color: white;
                padding: 4px 8px;
                border-radius: 6px;
                font-weight: 600;
                font-size: 13px;
                box-shadow: 0 2px 4px rgba(0,0,0,0.2);
                white-space: nowrap;
              ">
                ${center.name}
              </div>
            `

            marker.bindTooltip(tooltipContent, {
              permanent: true,
              direction: "top",
              offset: [0, -35],
              className: "center-name-tooltip",
            })

            // Al hacer click en el marcador, actualizar el centro seleccionado
            marker.on("click", () => {
              setSelectedCenter(center)
            })
          })

          setIsLoading(false)
          console.log("[v0] AllCentersMap: Mapa inicializado exitosamente")
        } else {
          console.log(
            "[v0] AllCentersMap: No se puede inicializar - mapRef:",
            !!mapRef.current,
            "window.L:",
            !!window.L,
            "centros:",
            workCenters.length,
          )
        }
      } catch (err) {
        console.error("[v0] AllCentersMap: Error al cargar el mapa:", err)
        setError("Error al cargar el mapa. Verifica tu conexión a internet.")
        setIsLoading(false)
      }
    }

    loadMapLibraries()
  }, [workCenters])

  const handleCenterMap = () => {
    if (mapRef.current && window.L && workCenters.length > 0) {
      const map = (mapRef.current as any)._leaflet_map
      if (map) {
        const bounds = window.L.latLngBounds(workCenters.map((center) => [center.latitude, center.longitude]))
        map.fitBounds(bounds, { padding: [50, 50] })
      }
    }
  }

  if (error) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-4">
        <p className="text-sm text-red-800">{error}</p>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* Mapa */}
      <div className="relative rounded-lg overflow-hidden border">
        {isLoading && (
          <div className="absolute inset-0 flex items-center justify-center bg-background/80 z-10">
            <div className="flex flex-col items-center gap-2">
              <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
              <span className="text-sm text-muted-foreground">Cargando mapa...</span>
            </div>
          </div>
        )}
        <div ref={mapRef} style={{ height: "500px", width: "100%" }} />

        {/* Botón para centrar el mapa */}
        <Button
          onClick={handleCenterMap}
          size="icon"
          className="absolute bottom-4 right-4 z-[1000] shadow-lg"
          variant="secondary"
        >
          <Navigation className="h-4 w-4" />
        </Button>
      </div>

      {/* Información del centro seleccionado */}
      {selectedCenter && (
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-start gap-4">
              <div
                className={`flex h-12 w-12 items-center justify-center rounded-xl ${
                  selectedCenter.is_active ? "bg-green-100" : "bg-gray-100"
                }`}
              >
                <MapPin className={`h-6 w-6 ${selectedCenter.is_active ? "text-green-600" : "text-gray-400"}`} />
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <h3 className="font-semibold text-lg">{selectedCenter.name}</h3>
                  {!selectedCenter.is_active && (
                    <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium">Inactivo</span>
                  )}
                </div>
                <p className="text-sm text-muted-foreground mt-1">{selectedCenter.address}</p>
                <div className="flex items-center gap-2 mt-2 text-xs text-muted-foreground">
                  <span>
                    📍 {selectedCenter.latitude.toFixed(6)}, {selectedCenter.longitude.toFixed(6)}
                  </span>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Leyenda */}
      <Card>
        <CardContent className="pt-6">
          <div className="flex items-center justify-center gap-6">
            <div className="flex items-center gap-2">
              <div className="h-4 w-4 rounded-full bg-green-500" />
              <span className="text-sm text-muted-foreground">
                Centros Activos ({workCenters.filter((c) => c.is_active).length})
              </span>
            </div>
            <div className="flex items-center gap-2">
              <div className="h-4 w-4 rounded-full bg-gray-400" />
              <span className="text-sm text-muted-foreground">
                Centros Inactivos ({workCenters.filter((c) => !c.is_active).length})
              </span>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

// Declaración de tipos para Leaflet
declare global {
  interface Window {
    L: any
  }
}
