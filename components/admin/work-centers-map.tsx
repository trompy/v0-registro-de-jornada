"use client"

import { useEffect, useRef, useState } from "react"
import { Card, CardContent } from "@/components/ui/card"
import { Capacitor } from "@capacitor/core"

interface WorkCenter {
  id: string
  name: string
  address: string
  latitude: number
  longitude: number
  is_active: boolean
  max_distance_meters: number
}

interface WorkCentersMapProps {
  workCenters: WorkCenter[]
  onCenterClick?: (center: WorkCenter) => void
}

declare global {
  interface Window {
    L: any
  }
}

export function WorkCentersMap({ workCenters, onCenterClick }: WorkCentersMapProps) {
  const mapRef = useRef<HTMLDivElement>(null)
  const mapInstanceRef = useRef<any>(null)
  const markersRef = useRef<any[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [isVisible, setIsVisible] = useState(false)

  // Solo inicializar cuando el componente es visible
  useEffect(() => {
    if (!mapRef.current) return
    
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting && entry.intersectionRatio > 0) {
            setIsVisible(true)
          }
        })
      },
      { threshold: 0.1 }
    )
    
    observer.observe(mapRef.current)
    
    return () => {
      observer.disconnect()
    }
  }, [])

  useEffect(() => {
    // NO inicializar hasta que sea visible
    if (!isVisible) return
    let retryCount = 0
    const MAX_RETRIES = 100 // 100 intentos * 200ms = 20 segundos máximo para Android

    let timeoutId: NodeJS.Timeout
    let checkInterval: NodeJS.Timeout | null = null
    let intersectionObserver: IntersectionObserver | null = null

    const checkAndLoad = () => {
      if (!mapRef.current) {
        retryCount++
        if (retryCount < MAX_RETRIES) {
          setTimeout(checkAndLoad, 200)
        } else {
          setError("No se pudo encontrar el contenedor del mapa. Por favor, recarga la página.")
          setIsLoading(false)
        }
        return
      }

      // Verificar que el contenedor tenga dimensiones
      const rect = mapRef.current.getBoundingClientRect()
      const computedStyle = window.getComputedStyle(mapRef.current)
      const hasDimensions = rect.width > 0 && rect.height > 0
      const isVisible = computedStyle.display !== 'none' && computedStyle.visibility !== 'hidden'
      const isInViewport = rect.top < window.innerHeight && rect.bottom > 0
      
      if (!hasDimensions || !isVisible || !isInViewport) {
        retryCount++
        if (retryCount < MAX_RETRIES) {
          setTimeout(checkAndLoad, 200)
        } else {
          // Si no es visible pero tenemos el contenedor, intentar inicializar de todas formas
          console.log("[v0] Container not visible but proceeding anyway (may be in hidden tab)")
        }
      }

      // El contenedor está listo, cargar Leaflet
      loadLeaflet()
    }

    const loadLeaflet = () => {
      const isAndroid = Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android'
      console.log("[v0] WorkCentersMap: Loading Leaflet, isAndroid:", isAndroid)
      
      // Timeout para detectar si el mapa no carga
      timeoutId = setTimeout(() => {
        if (!mapInstanceRef.current && isLoading) {
          setError("El mapa está tardando demasiado en cargar. Verifica tu conexión a internet.")
          setIsLoading(false)
        }
      }, 30000) // 30 segundos para Android

      if (window.L) {
        console.log("[v0] WorkCentersMap: Leaflet already loaded")
        setTimeout(() => initializeMap(), 300)
        return
      }

      // Verificar si el CSS ya está cargado
      const existingCSS = document.querySelector('link[href*="leaflet.css"]')
      if (!existingCSS) {
        console.log("[v0] WorkCentersMap: Loading Leaflet CSS")
        const link = document.createElement("link")
        link.rel = "stylesheet"
        link.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"
        link.integrity = "sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY="
        link.crossOrigin = ""
        link.onerror = () => {
          console.error("[v0] WorkCentersMap: Failed to load Leaflet CSS")
          setError("Error al cargar estilos del mapa.")
        }
        document.head.appendChild(link)
      }

      // Verificar si el script ya está cargando
      const existingScript = document.querySelector('script[src*="leaflet.js"]')
      if (existingScript) {
        console.log("[v0] WorkCentersMap: Leaflet script already loading, waiting...")
        checkInterval = setInterval(() => {
          if (window.L) {
            console.log("[v0] WorkCentersMap: Leaflet loaded from existing script")
            if (checkInterval) clearInterval(checkInterval)
            checkInterval = null
            setTimeout(() => initializeMap(), 300)
          }
        }, 100)
        
        // Limpiar después de 15 segundos
        setTimeout(() => {
          if (checkInterval) {
            clearInterval(checkInterval)
            checkInterval = null
            if (!window.L) {
              console.error("[v0] WorkCentersMap: Leaflet failed to load")
              setError("Error al cargar la librería del mapa. Verifica tu conexión a internet.")
              setIsLoading(false)
            }
          }
        }, 15000)
        return
      }

      console.log("[v0] WorkCentersMap: Creating Leaflet script element")
      const script = document.createElement("script")
      script.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"
      script.integrity = "sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo="
      script.crossOrigin = ""
      script.async = true
      script.onload = () => {
        console.log("[v0] WorkCentersMap: Leaflet script loaded successfully")
        const delay = isAndroid ? 500 : 300
        setTimeout(() => {
          if (window.L) {
            console.log("[v0] WorkCentersMap: window.L available, initializing")
            initializeMap()
          } else {
            console.error("[v0] WorkCentersMap: window.L not available")
            setError("Error: Leaflet no se inicializó correctamente.")
            setIsLoading(false)
          }
        }, delay)
      }
      script.onerror = (e) => {
        console.error("[v0] WorkCentersMap: Failed to load Leaflet script:", e)
        clearTimeout(timeoutId)
        setError("Error al cargar el mapa. Verifica tu conexión a internet y los permisos de la app.")
        setIsLoading(false)
      }
      document.head.appendChild(script)
      console.log("[v0] WorkCentersMap: Leaflet script appended to head")
    }

    const initializeMap = () => {
      if (!mapRef.current) {
        console.log("[v0] Map container not ready, retrying...")
        setTimeout(() => initializeMap(), 500)
        return
      }

      if (!window.L) {
        console.log("[v0] Leaflet not loaded yet, retrying...")
        setTimeout(() => initializeMap(), 500)
        return
      }

      if (mapInstanceRef.current) {
        mapInstanceRef.current.invalidateSize()
        updateMarkers()
        return
      }

      try {
        // Calcular el centro de todos los centros o usar un centro por defecto
        const activeCenters = workCenters.filter((c) => c.is_active && c.latitude && c.longitude)
        
        let center: [number, number] = [40.4168, -3.7038] // Madrid por defecto
        if (activeCenters.length > 0) {
          const avgLat = activeCenters.reduce((sum, c) => sum + c.latitude, 0) / activeCenters.length
          const avgLng = activeCenters.reduce((sum, c) => sum + c.longitude, 0) / activeCenters.length
          center = [avgLat, avgLng]
        }

        const newMap = window.L.map(mapRef.current, {
          center: center,
          zoom: activeCenters.length > 0 ? 12 : 6,
          zoomControl: true,
          attributionControl: true,
        })

        window.L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
          maxZoom: 19,
        }).addTo(newMap)

        mapInstanceRef.current = newMap

        // Agregar marcadores
        updateMarkers()

        // Ajustar el zoom para mostrar todos los marcadores
        if (activeCenters.length > 0) {
          const group = new window.L.featureGroup(markersRef.current)
          newMap.fitBounds(group.getBounds().pad(0.1))
        }

        // Múltiples invalidateSize para asegurar renderizado correcto (más agresivo para Android)
        const invalidateSize = () => {
          if (newMap) {
            try {
              newMap.invalidateSize()
              // Forzar actualización de tiles
              newMap.eachLayer((layer: any) => {
                if (layer.redraw) {
                  layer.redraw()
                }
              })
            } catch (e) {
              console.warn("[v0] Error en invalidateSize:", e)
            }
          }
        }
        
        const timeouts: NodeJS.Timeout[] = []
        timeouts.push(setTimeout(invalidateSize, 50))
        timeouts.push(setTimeout(invalidateSize, 100))
        timeouts.push(setTimeout(invalidateSize, 200))
        timeouts.push(setTimeout(invalidateSize, 300))
        timeouts.push(setTimeout(invalidateSize, 500))
        timeouts.push(setTimeout(invalidateSize, 750))
        timeouts.push(setTimeout(invalidateSize, 1000))
        timeouts.push(setTimeout(invalidateSize, 1500))
        timeouts.push(setTimeout(invalidateSize, 2000))
        timeouts.push(setTimeout(invalidateSize, 3000))
        
        // Observer para detectar cambios de visibilidad del contenedor
        let mutationObserver: MutationObserver | null = null
        if (typeof document !== 'undefined' && mapRef.current?.parentElement) {
          mutationObserver = new MutationObserver(() => {
            invalidateSize()
          })
          mutationObserver.observe(mapRef.current.parentElement, {
            attributes: true,
            attributeFilter: ['style', 'class', 'hidden'],
            childList: false,
            subtree: false
          })
        }
        
        // IntersectionObserver para detectar cuando el mapa entra en viewport
        if (typeof IntersectionObserver !== 'undefined' && mapRef.current) {
          intersectionObserver = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
              if (entry.isIntersecting && entry.intersectionRatio > 0) {
                // El mapa es visible, forzar invalidateSize
                setTimeout(invalidateSize, 100)
                setTimeout(invalidateSize, 300)
                setTimeout(invalidateSize, 500)
              }
            })
          }, {
            threshold: [0, 0.1, 0.5, 1.0]
          })
          intersectionObserver.observe(mapRef.current)
        }
        
        // Listener para cuando la ventana se hace visible (útil para tabs)
        const handleVisibilityChange = () => {
          if (!document.hidden && mapRef.current) {
            setTimeout(invalidateSize, 100)
            setTimeout(invalidateSize, 300)
            setTimeout(invalidateSize, 500)
          }
        }
        document.addEventListener('visibilitychange', handleVisibilityChange)
        
        // Listener para resize (útil en Android cuando cambia orientación)
        const handleResize = () => {
          setTimeout(invalidateSize, 100)
        }
        window.addEventListener('resize', handleResize)
        
        // Guardar referencias para limpieza
        if (mapInstanceRef.current) {
          (mapInstanceRef.current as any)._cleanupTimeouts = timeouts
          if (mutationObserver) {
            (mapInstanceRef.current as any)._cleanupMutationObserver = mutationObserver
          }
          if (intersectionObserver) {
            (mapInstanceRef.current as any)._cleanupIntersectionObserver = intersectionObserver
          }
          (mapInstanceRef.current as any)._cleanupVisibilityListener = handleVisibilityChange
          (mapInstanceRef.current as any)._cleanupResizeListener = handleResize
        }

        clearTimeout(timeoutId)
        setIsLoading(false)
        setError(null)
        console.log("[v0] WorkCentersMap initialized successfully")
      } catch (error) {
        console.error("[v0] Error initializing map:", error)
        clearTimeout(timeoutId)
        setError("Error al inicializar el mapa: " + (error instanceof Error ? error.message : "Error desconocido"))
        setIsLoading(false)
      }
    }

    const updateMarkers = () => {
      if (!mapInstanceRef.current || !window.L) return

      // Limpiar marcadores existentes
      markersRef.current.forEach((marker) => {
        try {
          mapInstanceRef.current.removeLayer(marker)
        } catch (e) {
          console.warn("Error removing marker:", e)
        }
      })
      markersRef.current = []

      // Agregar nuevos marcadores
      workCenters.forEach((center) => {
        if (!center.latitude || !center.longitude) return

        try {
          const iconColor = center.is_active ? "green" : "red"
          const icon = window.L.divIcon({
            className: "custom-marker",
            html: `<div style="
              background-color: ${iconColor};
              width: 20px;
              height: 20px;
              border-radius: 50%;
              border: 3px solid white;
              box-shadow: 0 2px 4px rgba(0,0,0,0.3);
            "></div>`,
            iconSize: [20, 20],
            iconAnchor: [10, 10],
          })

          const marker = window.L.marker([center.latitude, center.longitude], { icon }).addTo(mapInstanceRef.current)

          // Popup con información del centro
          const popupContent = `
            <div style="min-width: 200px;">
              <strong>${center.name}</strong><br/>
              <small>${center.address}</small><br/>
              <small style="color: ${center.is_active ? "green" : "red"}">
                ${center.is_active ? "Activo" : "Inactivo"}
              </small><br/>
              <small>Radio: ${center.max_distance_meters}m</small>
            </div>
          `
          marker.bindPopup(popupContent)

          // Click en el marcador
          marker.on("click", () => {
            if (onCenterClick) {
              onCenterClick(center)
            }
          })

          markersRef.current.push(marker)
        } catch (e) {
          console.error("Error adding marker for center:", center.name, e)
        }
      })

      // Ajustar vista si hay marcadores
      if (markersRef.current.length > 0) {
        try {
          const group = new window.L.featureGroup(markersRef.current)
          mapInstanceRef.current.fitBounds(group.getBounds().pad(0.1))
        } catch (e) {
          console.warn("Error fitting bounds:", e)
        }
      }
    }

    loadLeaflet()

    // Iniciar verificación después de un pequeño delay
    const timer = setTimeout(() => {
      checkAndLoad()
    }, 300)

    return () => {
      if (checkInterval) {
        clearInterval(checkInterval)
      }
      if (intersectionObserver) {
        intersectionObserver.disconnect()
      }
      clearTimeout(timeoutId)
      clearTimeout(timer)
      
      // Limpiar timeouts y observers del mapa
      if (mapInstanceRef.current) {
        if ((mapInstanceRef.current as any)._cleanupTimeouts) {
          const timeouts = (mapInstanceRef.current as any)._cleanupTimeouts as NodeJS.Timeout[]
          timeouts.forEach(timeout => clearTimeout(timeout))
        }
        if ((mapInstanceRef.current as any)._cleanupMutationObserver) {
          const observer = (mapInstanceRef.current as any)._cleanupMutationObserver as MutationObserver
          observer.disconnect()
        }
        if ((mapInstanceRef.current as any)._cleanupIntersectionObserver) {
          const observer = (mapInstanceRef.current as any)._cleanupIntersectionObserver as IntersectionObserver
          observer.disconnect()
        }
        if ((mapInstanceRef.current as any)._cleanupVisibilityListener) {
          document.removeEventListener('visibilitychange', (mapInstanceRef.current as any)._cleanupVisibilityListener)
        }
        if ((mapInstanceRef.current as any)._cleanupResizeListener) {
          window.removeEventListener('resize', (mapInstanceRef.current as any)._cleanupResizeListener)
        }
        try {
          mapInstanceRef.current.remove()
        } catch (e) {
          console.warn("Error removing map:", e)
        }
        mapInstanceRef.current = null
      }
      markersRef.current = []
    }
  }, [workCenters, onCenterClick, isVisible])

  if (error) {
    return (
      <Card>
        <CardContent className="p-6 text-center">
          <p className="text-sm text-red-600">{error}</p>
        </CardContent>
      </Card>
    )
  }

  if (isLoading) {
    return (
      <Card>
        <CardContent className="p-6 text-center">
          <div className="h-96 flex flex-col items-center justify-center space-y-3">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
            <p className="text-sm text-gray-600">Cargando mapa...</p>
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card>
      <CardContent className="p-0">
        <div
          ref={mapRef}
          style={{
            height: "400px",
            minHeight: "400px",
            maxHeight: "400px",
            width: "100%",
            borderRadius: "7px",
            position: "relative",
            overflow: "hidden"
          }}
        />
        <div className="p-4 bg-muted/50 border-t">
          <div className="flex items-center gap-4 text-xs">
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 rounded-full bg-green-500 border-2 border-white"></div>
              <span>Activo</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 rounded-full bg-red-500 border-2 border-white"></div>
              <span>Inactivo</span>
            </div>
            <span className="text-muted-foreground ml-auto">
              {workCenters.filter((c) => c.latitude && c.longitude).length} centros en el mapa
            </span>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

