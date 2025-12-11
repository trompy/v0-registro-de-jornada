"use client"

import { useState, useEffect, useRef } from "react"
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
    maplibregl: any
  }
}

const defaultCenter = {
  lat: 40.4168,
  lng: -3.7038, // Madrid
}

export function LocationMapMaplibre({ onLocationSelect, initialLat, initialLng }: LocationMapProps) {
  const [searchQuery, setSearchQuery] = useState("")
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [markerPosition, setMarkerPosition] = useState<{ lat: number; lng: number } | null>(null)
  const [selectedAddress, setSelectedAddress] = useState("")
  const [debugInfo, setDebugInfo] = useState<string[]>([])
  const mapRef = useRef<HTMLDivElement>(null)
  const mapInstanceRef = useRef<any>(null)
  const markerInstanceRef = useRef<any>(null)
  const loadMapLibreRef = useRef<(() => void) | null>(null)
  
  const addDebugInfo = (info: string) => {
    console.log("[MapLibre]", info)
    setDebugInfo(prev => [...prev.slice(-4), `${new Date().toLocaleTimeString()}: ${info}`])
  }

  useEffect(() => {
    // Verificar visibilidad del contenedor antes de inicializar
    const checkVisibility = () => {
      if (!mapRef.current) return false
      
      const rect = mapRef.current.getBoundingClientRect()
      const computedStyle = window.getComputedStyle(mapRef.current)
      const parent = mapRef.current.parentElement
      const parentStyle = parent ? window.getComputedStyle(parent) : null
      
      // Verificar que el elemento y su padre sean visibles
      const isElementVisible = computedStyle.display !== 'none' && 
                               computedStyle.visibility !== 'hidden' &&
                               computedStyle.opacity !== '0'
      const isParentVisible = !parentStyle || (
        parentStyle.display !== 'none' && 
        parentStyle.visibility !== 'hidden' &&
        parentStyle.opacity !== '0'
      )
      
      const hasDimensions = rect.width > 0 && rect.height > 0
      const isInViewport = rect.top < window.innerHeight && rect.bottom > 0 &&
                          rect.left < window.innerWidth && rect.right > 0
      
      return isElementVisible && isParentVisible && hasDimensions && isInViewport
    }

    let retryCount = 0
    const MAX_RETRIES = 50 // 50 intentos * 200ms = 10 segundos máximo

    const loadMapLibre = (forceReload = false) => {
      // Si ya está cargando y no es un reload forzado, no hacer nada
      if (!forceReload && (document.querySelector('script[src*="maplibre-gl.js"]') || window.maplibregl)) {
        addDebugInfo("MapLibre ya está cargando o cargado, omitiendo...")
        return
      }
      addDebugInfo("Iniciando carga de MapLibre")
      
      // Esperar a que el contenedor sea visible (útil para modales y tabs)
      if (!checkVisibility()) {
        retryCount++
        if (retryCount < MAX_RETRIES) {
          addDebugInfo(`Contenedor no visible, reintentando... (${retryCount}/${MAX_RETRIES})`)
          setTimeout(loadMapLibre, 200)
          return
        } else {
          // Si después de muchos intentos no es visible, intentar inicializar de todas formas
          addDebugInfo("Contenedor no visible después de muchos intentos, procediendo de todas formas...")
        }
      }
      
      addDebugInfo("Contenedor visible, verificando MapLibre...")

      if (window.maplibregl) {
        addDebugInfo("MapLibre ya cargado, inicializando mapa")
        initializeMap()
        return
      }
      
      addDebugInfo("MapLibre no encontrado, cargando scripts...")

      // Cargar CSS
      const existingCSS = document.querySelector('link[href*="maplibre-gl.css"]')
      if (!existingCSS) {
        addDebugInfo("Cargando CSS de MapLibre...")
        const link = document.createElement("link")
        link.rel = "stylesheet"
        link.href = "https://unpkg.com/maplibre-gl@3.6.2/dist/maplibre-gl.css"
        link.onload = () => addDebugInfo("CSS cargado correctamente")
        link.onerror = () => {
          addDebugInfo("ERROR: No se pudo cargar CSS")
          setError("Error al cargar estilos del mapa. Verifica tu conexión a internet.")
        }
        document.head.appendChild(link)
      } else {
        addDebugInfo("CSS ya existe")
      }

      // Cargar JS
      const existingScript = document.querySelector('script[src*="maplibre-gl.js"]')
      if (existingScript) {
        addDebugInfo("Script ya existe, esperando carga...")
        let attempts = 0
        const checkInterval = setInterval(() => {
          attempts++
          if (window.maplibregl) {
            addDebugInfo(`MapLibre cargado después de ${attempts} intentos`)
            clearInterval(checkInterval)
            initializeMap()
          } else if (attempts > 150) { // 15 segundos
            addDebugInfo("TIMEOUT: MapLibre no se cargó después de 15 segundos")
            clearInterval(checkInterval)
            setError("Error al cargar MapLibre. Verifica tu conexión.")
            setIsLoading(false)
          }
        }, 100)
        return
      }

      addDebugInfo("Creando script de MapLibre...")
      const script = document.createElement("script")
      script.src = "https://unpkg.com/maplibre-gl@3.6.2/dist/maplibre-gl.js"
      script.async = true
      script.crossOrigin = "anonymous"
      
      script.onload = () => {
        addDebugInfo("Script onload ejecutado")
        // Timeout para verificar que MapLibre se cargó
        let checkCount = 0
        const maxChecks = 20 // 2 segundos máximo
        const checkInterval = setInterval(() => {
          checkCount++
          if (window.maplibregl) {
            addDebugInfo("MapLibre disponible, inicializando mapa")
            clearInterval(checkInterval)
            setTimeout(() => initializeMap(), 100)
          } else if (checkCount >= maxChecks) {
            addDebugInfo("ERROR: window.maplibregl no está disponible después de onload")
            clearInterval(checkInterval)
            setError("MapLibre no se inicializó correctamente. Verifica tu conexión a internet.")
            setIsLoading(false)
          }
        }, 100)
      }
      
      script.onerror = (e) => {
        const errorMsg = `ERROR al cargar script: ${e?.type || 'unknown'} - ${e?.target?.src || 'unknown src'}`
        addDebugInfo(errorMsg)
        console.error("[MapLibre] Script error:", e)
        setError("Error al cargar MapLibre. Verifica tu conexión a internet y que la app tenga permisos de red.")
        setIsLoading(false)
      }
      
      // Agregar timeout adicional para detectar si el script nunca carga
      const scriptTimeout = setTimeout(() => {
        if (!window.maplibregl) {
          addDebugInfo("TIMEOUT: Script no cargó después de 20 segundos")
          setError("El mapa está tardando demasiado en cargar. Verifica tu conexión a internet.")
          setIsLoading(false)
        }
      }, 20000)
      
      // Limpiar timeout cuando se carga
      const originalOnload = script.onload
      script.onload = () => {
        clearTimeout(scriptTimeout)
        if (originalOnload) originalOnload()
      }
      
      addDebugInfo("Agregando script al DOM...")
      try {
        document.head.appendChild(script)
        addDebugInfo("Script agregado, esperando carga...")
      } catch (err) {
        addDebugInfo(`ERROR al agregar script al DOM: ${err}`)
        setError("Error al inicializar el mapa. Por favor, recarga la página.")
        setIsLoading(false)
      }
    }
    
    // Guardar referencia para poder llamarla desde fuera
    loadMapLibreRef.current = loadMapLibre

    // Observer para detectar cambios de visibilidad (útil para modales y tabs)
    let observer: IntersectionObserver | null = null
    let parentObserver: MutationObserver | null = null
    
    const tryInitialize = () => {
      if (!mapInstanceRef.current) {
        if (window.maplibregl) {
          addDebugInfo("MapLibre disponible, intentando inicializar...")
          initializeMap()
        } else {
          addDebugInfo("MapLibre no disponible aún, cargando...")
          loadMapLibre()
        }
      } else if (mapInstanceRef.current) {
        // Si ya está inicializado, solo hacer resize
        setTimeout(() => {
          if (mapInstanceRef.current) {
            mapInstanceRef.current.resize()
          }
        }, 300)
      }
    }
    
    if (mapRef.current) {
      // Observer para detectar cuando el elemento entra en viewport
      observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting && entry.intersectionRatio > 0) {
              addDebugInfo("Mapa visible en viewport, intentando inicializar...")
              tryInitialize()
            }
          })
        },
        { threshold: 0.1 }
      )
      observer.observe(mapRef.current)
      
      // Observer para detectar cambios en el padre (útil para tabs de Radix UI)
      // Buscar el TabsContent que contiene este mapa
      let currentParent = mapRef.current.parentElement
      let tabsContentFound = false
      
      while (currentParent && !tabsContentFound) {
        // Verificar si es un TabsContent o tiene data-state
        const dataState = currentParent.getAttribute('data-state')
        const hasTabsClass = currentParent.classList.contains('TabsContent') || 
                            currentParent.querySelector('[data-state]')
        
        if (dataState !== null || hasTabsClass) {
          tabsContentFound = true
          addDebugInfo(`TabsContent encontrado, data-state: ${dataState}`)
          
          parentObserver = new MutationObserver((mutations) => {
            mutations.forEach((mutation) => {
              if (mutation.type === 'attributes' && mutation.attributeName === 'data-state') {
                const newState = currentParent?.getAttribute('data-state')
                addDebugInfo(`Tab cambió a estado: ${newState}`)
                
                // Si el tab se hace activo (no 'inactive' o 'closed')
                if (newState === 'active' || newState === null) {
                  const rect = mapRef.current?.getBoundingClientRect()
                  const style = window.getComputedStyle(mapRef.current!)
                  if (rect && rect.width > 0 && rect.height > 0 && 
                      style.display !== 'none' && style.visibility !== 'hidden') {
                    addDebugInfo("Tab activo y mapa visible, inicializando...")
                    setTimeout(() => {
                      tryInitialize()
                      // Forzar carga si aún no se ha cargado
                      if (!window.maplibregl && !document.querySelector('script[src*="maplibre-gl.js"]')) {
                        loadMapLibre()
                      }
                    }, 300)
                  }
                }
              }
            })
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
        addDebugInfo("TabsContent no encontrado, observando padre directo")
        parentObserver = new MutationObserver(() => {
          const rect = mapRef.current?.getBoundingClientRect()
          const style = window.getComputedStyle(mapRef.current!)
          if (rect && rect.width > 0 && rect.height > 0 && 
              style.display !== 'none' && style.visibility !== 'hidden') {
            addDebugInfo("Cambio detectado en padre, verificando inicialización...")
            setTimeout(tryInitialize, 100)
          }
        })
        parentObserver.observe(mapRef.current.parentElement, {
          attributes: true,
          attributeFilter: ['class', 'data-state', 'hidden', 'style'],
          childList: false,
          subtree: false
        })
      }
    }

    // Iniciar carga después de un pequeño delay
    // En Android, esperar un poco más para asegurar que el tab es visible
    const initDelay = Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android' ? 500 : 200
    const initTimer = setTimeout(() => {
      if (mapRef.current) {
        addDebugInfo(`Iniciando carga después de ${initDelay}ms (Android: ${Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android'})`)
        loadMapLibre()
      } else {
        addDebugInfo("mapRef.current no disponible después del delay")
      }
    }, initDelay)

    return () => {
      if (observer && mapRef.current) {
        observer.unobserve(mapRef.current)
      }
      if (parentObserver && mapRef.current?.parentElement) {
        parentObserver.disconnect()
      }
      if (initTimer) {
        clearTimeout(initTimer)
      }
      if (markerInstanceRef.current) {
        markerInstanceRef.current.remove()
        markerInstanceRef.current = null
      }
      if (mapInstanceRef.current) {
        // Limpiar observer de visibilidad si existe
        const visibilityObserver = (mapInstanceRef.current as any)?._visibilityObserver
        if (visibilityObserver && mapRef.current) {
          visibilityObserver.unobserve(mapRef.current)
        }
        mapInstanceRef.current.remove()
        mapInstanceRef.current = null
      }
    }
  }, [initialLat, initialLng])

  let initRetryCount = 0
  const MAX_INIT_RETRIES = 30 // 30 intentos * 200ms = 6 segundos máximo

  const initializeMap = () => {
    if (!mapRef.current) {
      initRetryCount++
      if (initRetryCount < MAX_INIT_RETRIES) {
        addDebugInfo(`mapRef.current no disponible, reintentando... (${initRetryCount}/${MAX_INIT_RETRIES})`)
        setTimeout(initializeMap, 200)
      } else {
        addDebugInfo("ERROR: mapRef.current no disponible después de muchos intentos")
        setError("No se pudo encontrar el contenedor del mapa. Por favor, recarga la página.")
        setIsLoading(false)
      }
      return
    }
    
    if (!window.maplibregl) {
      initRetryCount++
      if (initRetryCount < MAX_INIT_RETRIES) {
        addDebugInfo(`window.maplibregl no disponible, reintentando... (${initRetryCount}/${MAX_INIT_RETRIES})`)
        setTimeout(initializeMap, 200)
      } else {
        addDebugInfo("ERROR: window.maplibregl no disponible después de muchos intentos")
        setError("Error al cargar MapLibre. Verifica tu conexión a internet.")
        setIsLoading(false)
      }
      return
    }
    
    // Resetear contador si llegamos aquí
    initRetryCount = 0
    
    addDebugInfo("Inicializando mapa MapLibre...")

    try {
      const center = markerPosition || (initialLat && initialLng ? [initialLng, initialLat] : [defaultCenter.lng, defaultCenter.lat])
      
      const map = new window.maplibregl.Map({
        container: mapRef.current,
        style: {
          version: 8,
          sources: {
            'raster-tiles': {
              type: 'raster',
              tiles: [
                'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
              ],
              tileSize: 256,
              attribution: '© OpenStreetMap contributors'
            }
          },
          layers: [
            {
              id: 'simple-tiles',
              type: 'raster',
              source: 'raster-tiles',
              minzoom: 0,
              maxzoom: 22
            }
          ]
        },
        center: center,
        zoom: markerPosition ? 15 : 13,
      })

      mapInstanceRef.current = map

      // Click en el mapa
      map.on('click', (e: any) => {
        const lng = e.lngLat.lng
        const lat = e.lngLat.lat
        setMarkerPosition({ lat, lng })
        updateMarker(lat, lng)
        getAddressFromCoordinates(lat, lng)
      })

      // Crear marcador
      if (initialLat && initialLng) {
        const pos = { lat: initialLat, lng: initialLng }
        setMarkerPosition(pos)
        createMarker(initialLng, initialLat)
        getAddressFromCoordinates(initialLat, initialLng)
      } else {
        setMarkerPosition(defaultCenter)
        createMarker(defaultCenter.lng, defaultCenter.lat)
      }

      // Forzar redibujado múltiple para asegurar que se renderice correctamente
      // Especialmente importante cuando el mapa está en un tab oculto inicialmente
      const resizeDelays = [100, 200, 300, 500, 750, 1000, 1500, 2000]
      resizeDelays.forEach(delay => {
        setTimeout(() => {
          if (mapInstanceRef.current) {
            try {
              mapInstanceRef.current.resize()
            } catch (e) {
              console.warn("[MapLibre] Error en resize:", e)
            }
          }
        }, delay)
      })

      // Observer para detectar cuando el mapa se hace visible (útil para tabs)
      if (mapRef.current) {
        const visibilityObserver = new IntersectionObserver(
          (entries) => {
            entries.forEach((entry) => {
              if (entry.isIntersecting && entry.intersectionRatio > 0) {
                setTimeout(() => {
                  if (mapInstanceRef.current) {
                    mapInstanceRef.current.resize()
                  }
                }, 200)
              }
            })
          },
          { threshold: 0.1 }
        )
        visibilityObserver.observe(mapRef.current)
        
        // Guardar observer para limpieza
        ;(mapInstanceRef.current as any)._visibilityObserver = visibilityObserver
      }

      addDebugInfo("Mapa inicializado correctamente")
      setIsLoading(false)
      setError(null)
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : "Error desconocido"
      addDebugInfo(`ERROR al inicializar: ${errorMsg}`)
      console.error("Error initializing MapLibre:", err)
      setError("Error al inicializar el mapa: " + errorMsg)
      setIsLoading(false)
    }
  }

  const createMarker = (lng: number, lat: number) => {
    if (!mapInstanceRef.current || !window.maplibregl) return

    if (markerInstanceRef.current) {
      markerInstanceRef.current.remove()
    }

    const el = document.createElement('div')
    el.className = 'marker'
    el.style.width = '30px'
    el.style.height = '30px'
    el.style.borderRadius = '50%'
    el.style.backgroundColor = '#3b82f6'
    el.style.border = '3px solid white'
    el.style.cursor = 'pointer'
    el.style.boxShadow = '0 2px 4px rgba(0,0,0,0.3)'

    const marker = new window.maplibregl.Marker({
      element: el,
      draggable: true
    })
      .setLngLat([lng, lat])
      .addTo(mapInstanceRef.current)

    marker.on('dragend', () => {
      const lngLat = marker.getLngLat()
      const lat = lngLat.lat
      const lng = lngLat.lng
      setMarkerPosition({ lat, lng })
      getAddressFromCoordinates(lat, lng)
    })

    markerInstanceRef.current = marker
  }

  const updateMarker = (lat: number, lng: number) => {
    if (markerInstanceRef.current) {
      markerInstanceRef.current.setLngLat([lng, lat])
    } else {
      createMarker(lng, lat)
    }
  }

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
        setSelectedAddress(data.display_name)
        onLocationSelect(lat, lng, data.display_name)
      } else {
        const address = `Ubicación: ${lat.toFixed(6)}, ${lng.toFixed(6)}`
        setSelectedAddress(address)
        onLocationSelect(lat, lng, address)
      }
    } catch (error) {
      console.error("Error getting address:", error)
      const address = `Ubicación: ${lat.toFixed(6)}, ${lng.toFixed(6)}`
      setSelectedAddress(address)
      onLocationSelect(lat, lng, address)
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
        const pos = { lat, lng }
        
        setMarkerPosition(pos)
        if (mapInstanceRef.current) {
          mapInstanceRef.current.flyTo({
            center: [lng, lat],
            zoom: 16
          })
        }
        updateMarker(lat, lng)
        onLocationSelect(lat, lng, data[0].display_name)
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
        const pos = { lat, lng }
        
        setMarkerPosition(pos)
        if (mapInstanceRef.current) {
          mapInstanceRef.current.flyTo({
            center: [lng, lat],
            zoom: 16
          })
        }
        updateMarker(lat, lng)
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
            <p className="text-sm text-red-600 font-bold">{error}</p>
            <p className="text-xs text-gray-600">
              Si el problema persiste, verifica:
            </p>
            <ul className="text-xs text-gray-500 text-left list-disc list-inside space-y-1">
              <li>Conexión a internet activa</li>
              <li>Permisos de red en Configuración → Apps</li>
              <li>Intenta cambiar a otra pestaña y volver</li>
            </ul>
            {debugInfo.length > 0 && (
              <div className="text-xs text-gray-500 text-left max-h-32 overflow-y-auto bg-gray-100 p-2 rounded w-full">
                <p className="font-semibold mb-1">Debug Info:</p>
                {debugInfo.map((info, idx) => (
                  <p key={idx} className="font-mono text-[10px]">{info}</p>
                ))}
              </div>
            )}
            <div className="flex gap-2">
              <Button onClick={() => { setError(null); setIsLoading(true); setTimeout(() => window.location.reload(), 100) }} variant="outline" size="sm">
                Reintentar
              </Button>
              <Button onClick={() => { 
                setError(null); 
                setIsLoading(true); 
                setDebugInfo([]);
                // Limpiar scripts existentes
                const existingScript = document.querySelector('script[src*="maplibre-gl.js"]')
                if (existingScript) {
                  existingScript.remove()
                }
                delete (window as any).maplibregl
                // Recargar
                if (loadMapLibreRef.current) {
                  setTimeout(() => loadMapLibreRef.current!(true), 100)
                }
              }} variant="outline" size="sm">
                Recargar Mapa
              </Button>
            </div>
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
            <p className="text-xs text-gray-400">Descargando MapLibre desde internet...</p>
            {debugInfo.length > 0 && (
              <div className="text-xs text-gray-400 text-left max-h-24 overflow-y-auto bg-gray-50 p-2 rounded mt-2 w-full">
                <p className="font-semibold mb-1 text-gray-600">Estado:</p>
                {debugInfo.map((info, idx) => (
                  <p key={idx} className="font-mono text-[10px]">{info}</p>
                ))}
              </div>
            )}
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



