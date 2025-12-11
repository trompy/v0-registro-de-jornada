"use client"

import { useState, useEffect, useRef } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent } from "@/components/ui/card"
import { Search, Navigation } from 'lucide-react'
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

export function LocationMap({ onLocationSelect, initialLat, initialLng }: LocationMapProps) {
  const mapRef = useRef<HTMLDivElement>(null)
  const mapInstanceRef = useRef<any>(null)
  const markerInstanceRef = useRef<any>(null)
  const [searchQuery, setSearchQuery] = useState("")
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
    return () => {
      // Limpiar timeouts si existen
      if (mapInstanceRef.current && (mapInstanceRef.current as any)._cleanupTimeouts) {
        const timeouts = (mapInstanceRef.current as any)._cleanupTimeouts as NodeJS.Timeout[]
        timeouts.forEach(timeout => clearTimeout(timeout))
      }
      // Limpiar observers si existen
      if (mapInstanceRef.current && (mapInstanceRef.current as any)._cleanupMutationObserver) {
        const observer = (mapInstanceRef.current as any)._cleanupMutationObserver as MutationObserver
        observer.disconnect()
      }
      if (mapInstanceRef.current && (mapInstanceRef.current as any)._cleanupIntersectionObserver) {
        const observer = (mapInstanceRef.current as any)._cleanupIntersectionObserver as IntersectionObserver
        observer.disconnect()
      }
      // Limpiar listeners
      if (mapInstanceRef.current && (mapInstanceRef.current as any)._cleanupVisibilityListener) {
        document.removeEventListener('visibilitychange', (mapInstanceRef.current as any)._cleanupVisibilityListener)
      }
      if (mapInstanceRef.current && (mapInstanceRef.current as any)._cleanupResizeListener) {
        window.removeEventListener('resize', (mapInstanceRef.current as any)._cleanupResizeListener)
      }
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
    // Resetear estado cuando cambian las coordenadas iniciales
    if (mapInstanceRef.current && initialLat && initialLng) {
      mapInstanceRef.current.setView([initialLat, initialLng], 13)
      if (markerInstanceRef.current) {
        markerInstanceRef.current.setLatLng([initialLat, initialLng])
      }
      // Forzar invalidateSize cuando cambian las coordenadas
      setTimeout(() => {
        if (mapInstanceRef.current) {
          mapInstanceRef.current.invalidateSize()
        }
      }, 100)
      return
    }

    // Si el mapa ya existe, solo invalidar tamaño
    if (mapInstanceRef.current) {
      setTimeout(() => {
        if (mapInstanceRef.current) {
          mapInstanceRef.current.invalidateSize()
        }
      }, 100)
      return
    }

    // Timeout para detectar si el mapa no carga
    let timeoutId: NodeJS.Timeout
    const startTimeout = () => {
      timeoutId = setTimeout(() => {
        if (!mapInstanceRef.current && isLoading) {
          console.error("[v0] Map loading timeout")
          setError("El mapa está tardando demasiado en cargar. Verifica tu conexión a internet.")
          setIsLoading(false)
        }
      }, 30000) // 30 segundos de timeout para Android
    }
    startTimeout()

    const MAX_RETRIES = 100 // 100 intentos * 200ms = 20 segundos máximo para Android
    let retryCount = 0
    let intersectionObserver: IntersectionObserver | null = null


    const loadLeaflet = () => {
      const isAndroid = Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android'
      console.log("[v0] Loading Leaflet, isAndroid:", isAndroid)
      
      // Verificar si ya está cargado
      if (window.L) {
        console.log("[v0] Leaflet already loaded")
        setTimeout(() => initializeMap(), 300)
        return
      }

      // Verificar si el CSS ya está cargado
      const existingCSS = document.querySelector('link[href*="leaflet.css"]')
      if (!existingCSS) {
        console.log("[v0] Loading Leaflet CSS")
        const link = document.createElement("link")
        link.rel = "stylesheet"
        link.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"
        link.integrity = "sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY="
        link.crossOrigin = ""
        link.onerror = () => {
          console.error("[v0] Failed to load Leaflet CSS")
          setError("Error al cargar estilos del mapa. Verifica tu conexión.")
        }
        document.head.appendChild(link)
      }

      // Verificar si el script ya está cargando
      const existingScript = document.querySelector('script[src*="leaflet.js"]')
      if (existingScript) {
        console.log("[v0] Leaflet script already loading, waiting...")
        // Si ya existe, esperar a que cargue
        let checkInterval: NodeJS.Timeout | null = setInterval(() => {
          if (window.L) {
            console.log("[v0] Leaflet loaded from existing script")
            if (checkInterval) clearInterval(checkInterval)
            checkInterval = null
            setTimeout(() => initializeMap(), 200)
          }
        }, 100)
        
        // Limpiar el intervalo después de 15 segundos si no se carga
        setTimeout(() => {
          if (checkInterval) {
            clearInterval(checkInterval)
            checkInterval = null
            if (!window.L) {
              console.error("[v0] Leaflet failed to load from existing script")
              setError("Error al cargar la librería del mapa. Por favor, recarga la página.")
              setIsLoading(false)
            }
          }
        }, 15000)
        return
      }

      // Cargar JS con mejor manejo de errores
      console.log("[v0] Creating Leaflet script element")
      const script = document.createElement("script")
      script.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"
      script.integrity = "sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo="
      script.crossOrigin = ""
      script.async = true
      
      script.onload = () => {
        console.log("[v0] Leaflet script loaded successfully")
        // Esperar un poco más en Android
        const delay = isAndroid ? 500 : 200
        setTimeout(() => {
          if (window.L) {
            console.log("[v0] window.L is available, initializing map")
            initializeMap()
          } else {
            console.error("[v0] window.L not available after script load")
            setError("Error: Leaflet no se inicializó correctamente.")
            setIsLoading(false)
          }
        }, delay)
      }
      
      script.onerror = (e) => {
        console.error("[v0] Failed to load Leaflet script:", e)
        clearTimeout(timeoutId)
        setError("Error al cargar el mapa. Verifica tu conexión a internet y los permisos de la app.")
        setIsLoading(false)
      }
      
      document.head.appendChild(script)
      console.log("[v0] Leaflet script appended to head")
    }

    const initializeMap = () => {
      // Verificar contenedor con múltiples intentos
      if (!mapRef.current) {
        retryCount++
        if (retryCount < MAX_RETRIES) {
          setTimeout(() => initializeMap(), 200)
        } else {
          console.error("[v0] Map container not found after max retries")
          setError("No se pudo encontrar el contenedor del mapa. Por favor, recarga la página.")
          setIsLoading(false)
          clearTimeout(timeoutId)
        }
        return
      }

      // Verificación MUY robusta del contenedor
      const rect = mapRef.current.getBoundingClientRect()
      const computedStyle = window.getComputedStyle(mapRef.current)
      const parentRect = mapRef.current.parentElement?.getBoundingClientRect()
      
      const hasDimensions = rect.width > 0 && rect.height > 0
      const hasParentDimensions = parentRect ? (parentRect.width > 0 && parentRect.height > 0) : true
      const isVisible = computedStyle.display !== 'none' && computedStyle.visibility !== 'hidden'
      const isInViewport = rect.top < window.innerHeight && rect.bottom > 0
      const hasMinHeight = rect.height >= 200 // Mínimo 200px de altura
      
      console.log("[v0] Container check:", {
        hasDimensions,
        hasParentDimensions,
        isVisible,
        isInViewport,
        hasMinHeight,
        width: rect.width,
        height: rect.height
      })
      
      if (!hasDimensions || !hasParentDimensions || !isVisible || !hasMinHeight) {
        retryCount++
        if (retryCount < MAX_RETRIES) {
          setTimeout(() => initializeMap(), 200)
        } else {
          // Si no es visible pero tenemos el contenedor, intentar inicializar de todas formas
          console.log("[v0] Container not fully ready but proceeding anyway")
        }
      }

      // Verificar Leaflet
      if (!window.L) {
        retryCount++
        if (retryCount < MAX_RETRIES) {
          console.log(`[v0] Leaflet not loaded yet, retrying... (${retryCount}/${MAX_RETRIES})`)
          setTimeout(() => initializeMap(), 250)
        } else {
          console.error("[v0] Leaflet not loaded after max retries")
          setError("Error al cargar la librería del mapa. Verifica tu conexión a internet.")
          setIsLoading(false)
          clearTimeout(timeoutId)
        }
        return
      }

      // Si el mapa ya existe, solo invalidar tamaño
      if (mapInstanceRef.current) {
        console.log("[v0] Map already initialized, invalidating size")
        mapInstanceRef.current.invalidateSize()
        return
      }

      // Resetear contador de reintentos
      retryCount = 0

      try {
        console.log("[v0] Initializing map...")
        const center = initialLat && initialLng 
          ? [initialLat, initialLng] 
          : [40.4168, -3.7038] // Madrid por defecto

        const newMap = window.L.map(mapRef.current, {
          center: center,
          zoom: 13,
          zoomControl: true,
          attributionControl: true
        })

        // Agregar capa de tiles de OpenStreetMap
        window.L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
          maxZoom: 19
        }).addTo(newMap)

        // Crear marcador
        const newMarker = window.L.marker(center, {
          draggable: true
        }).addTo(newMap)

        mapInstanceRef.current = newMap
        markerInstanceRef.current = newMarker

        // Evento cuando se mueve el marcador
        newMarker.on("dragend", function (e: any) {
          const marker = e.target
          const position = marker.getLatLng()
          getAddressFromCoordinates(position.lat, position.lng)
        })

        // Click en el mapa para mover el marcador
        newMap.on("click", function (e: any) {
          newMarker.setLatLng(e.latlng)
          getAddressFromCoordinates(e.latlng.lat, e.latlng.lng)
        })

        // Fix for map rendering in tabs - invalidateSize MUY agresivo
        const invalidateSize = () => {
          if (newMap) {
            try {
              // Invalidar tamaño múltiples veces para asegurar
              newMap.invalidateSize(false) // false = no animar
              newMap.invalidateSize(true)  // true = animar
              
              // Forzar redibujado del mapa
              if (typeof newMap._onResize === 'function') {
                newMap._onResize()
              }
              
              // Forzar actualización de tiles
              newMap.eachLayer((layer: any) => {
                if (layer.redraw) {
                  layer.redraw()
                }
                if (layer._update && typeof layer._update === 'function') {
                  layer._update()
                }
              })
              
              // Forzar actualización del viewport
              if (newMap._resetView) {
                newMap._resetView(newMap.getCenter(), newMap.getZoom())
              }
              
              console.log("[v0] invalidateSize executed, map size:", {
                width: newMap.getSize().x,
                height: newMap.getSize().y
              })
            } catch (e) {
              console.warn("[v0] Error en invalidateSize:", e)
            }
          }
        }
        
        // Múltiples intentos MUY agresivos para asegurar renderizado (especialmente para Android)
        const timeouts: NodeJS.Timeout[] = []
        const delays = [50, 100, 150, 200, 300, 400, 500, 750, 1000, 1500, 2000, 3000, 4000, 5000]
        delays.forEach(delay => {
          timeouts.push(setTimeout(invalidateSize, delay))
        })
        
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
        console.log("[v0] Map initialized successfully")

      } catch (error) {
        console.error("[v0] Error initializing map:", error)
        clearTimeout(timeoutId)
        setError("Error al inicializar el mapa: " + (error instanceof Error ? error.message : "Error desconocido"))
        setIsLoading(false)
      }
    }

    // Función para verificar y cargar cuando el contenedor esté listo
    const checkAndLoad = () => {
      if (!mapRef.current) {
        setTimeout(checkAndLoad, 100)
        return
      }

      // Verificar dimensiones del contenedor
      const rect = mapRef.current.getBoundingClientRect()
      if (rect.width === 0 || rect.height === 0) {
        // Si no tiene dimensiones, esperar un poco más (puede estar en un tab oculto)
        setTimeout(checkAndLoad, 200)
        return
      }

      // El contenedor está listo, cargar Leaflet
      loadLeaflet()
    }

    // Función para detectar cuando el tab se vuelve visible
    const handleTabVisibility = () => {
      if (!mapRef.current) return
      
      const rect = mapRef.current.getBoundingClientRect()
      const computedStyle = window.getComputedStyle(mapRef.current)
      const isVisible = computedStyle.display !== 'none' && 
                       computedStyle.visibility !== 'hidden' &&
                       rect.width > 0 && rect.height > 0
      
      if (isVisible && !mapInstanceRef.current && window.L) {
        console.log("[v0] Tab visible, inicializando mapa...")
        initializeMap()
      } else if (isVisible && mapInstanceRef.current) {
        // Si el mapa ya existe pero no está renderizado correctamente
        setTimeout(() => {
          if (mapInstanceRef.current) {
            mapInstanceRef.current.invalidateSize()
          }
        }, 100)
      }
    }

    // Observer para detectar cuando el contenedor se hace visible (útil para tabs)
    let visibilityObserver: IntersectionObserver | null = null
    if (mapRef.current) {
      visibilityObserver = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting && entry.intersectionRatio > 0) {
              handleTabVisibility()
            }
          })
        },
        { threshold: 0.1 }
      )
      visibilityObserver.observe(mapRef.current)
    }

    // También observar cambios en el padre (útil para tabs de Radix UI)
    let parentObserver: MutationObserver | null = null
    if (mapRef.current?.parentElement) {
      // Observar el padre y todos los ancestros hasta encontrar el TabsContent
      let currentParent = mapRef.current.parentElement
      let tabsContentFound = false
      
      while (currentParent && !tabsContentFound) {
        // Verificar si es un TabsContent o tiene data-state
        if (currentParent.getAttribute('data-state') !== null || 
            currentParent.classList.contains('TabsContent') ||
            currentParent.querySelector('[data-state]')) {
          tabsContentFound = true
          
          parentObserver = new MutationObserver(() => {
            handleTabVisibility()
          })
          parentObserver.observe(currentParent, {
            attributes: true,
            attributeFilter: ['class', 'data-state', 'hidden', 'style'],
            childList: false,
            subtree: false
          })
          break
        }
        currentParent = currentParent.parentElement
      }
      
      // Si no encontramos TabsContent, observar el padre directo
      if (!tabsContentFound && mapRef.current.parentElement) {
        parentObserver = new MutationObserver(() => {
          handleTabVisibility()
        })
        parentObserver.observe(mapRef.current.parentElement, {
          attributes: true,
          attributeFilter: ['class', 'data-state', 'hidden', 'style'],
          childList: false,
          subtree: false
        })
      }
    }

    // Esperar un poco para que el DOM se renderice
    const timer = setTimeout(() => {
      checkAndLoad()
    }, 300)

    return () => {
      clearTimeout(timeoutId)
      clearTimeout(timer)
      if (visibilityObserver && mapRef.current) {
        visibilityObserver.unobserve(mapRef.current)
      }
      if (parentObserver && mapRef.current?.parentElement) {
        parentObserver.disconnect()
      }
    }
  }, [initialLat, initialLng, isVisible])

  const getAddressFromCoordinates = async (lat: number, lng: number) => {
    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`,
        {
          headers: {
            'User-Agent': 'WorkTimeTracker/1.0'
          }
        }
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
            'User-Agent': 'WorkTimeTracker/1.0'
          }
        }
      )
      const data = await response.json()
      
      if (data && data[0]) {
        const lat = parseFloat(data[0].lat)
        const lng = parseFloat(data[0].lon)
        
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
            className="w-full relative"
            style={{ 
              height: "400px",
              minHeight: "400px",
              maxHeight: "400px",
              position: "relative",
              overflow: "hidden"
            }}
          >
            <div 
              ref={mapRef}
              style={{ 
                height: "100%", 
                width: "100%",
                borderRadius: "7px",
                WebkitUserSelect: "none",
                userSelect: "none",
                minHeight: "400px",
                position: "absolute",
                top: 0,
                left: 0,
                right: 0,
                bottom: 0
              }}
            />
          </div>
        </CardContent>
      </Card>
      
      <p className="text-xs text-gray-500 text-center">
        Haz click en el mapa o arrastra el marcador para seleccionar la ubicación exacta
      </p>
    </div>
  )
}
