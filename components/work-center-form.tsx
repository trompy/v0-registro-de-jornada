"use client"

import { useState, useEffect } from "react"
import { createClient } from "@/lib/supabase/client"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Card, CardContent } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Plus, MapPin, Navigation, Map } from 'lucide-react'
import { LocationMap } from "@/components/location-map"
import { LocationMapMaplibre } from "@/components/location-map-maplibre"
import { Capacitor } from "@capacitor/core"

interface WorkCenterFormProps {
  onSuccess: () => void
}

type LocationMethod = "address" | "gps" | "map"

export function WorkCenterForm({ onSuccess }: WorkCenterFormProps) {
  const [formData, setFormData] = useState({
    name: "",
    address: "",
    latitude: "",
    longitude: "",
    max_distance_meters: "100",
    working_days: ["monday", "tuesday", "wednesday", "thursday", "friday"],
    shift_type: "single",
    morning_start: "09:00",
    morning_end: "14:00",
    afternoon_start: "15:00",
    afternoon_end: "18:00",
    max_daily_hours: "8",
    is_active: true
  })
  const [isLoading, setIsLoading] = useState(false)
  const [locationMethod, setLocationMethod] = useState<LocationMethod>("address")
  const [isGettingLocation, setIsGettingLocation] = useState(false)

  // Obtener ubicación por GPS
  const getCurrentLocation = () => {
    setIsGettingLocation(true)
    
    if (!navigator.geolocation) {
      alert("La geolocalización no es compatible con este navegador")
      setIsGettingLocation(false)
      return
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = position.coords.latitude
        const lng = position.coords.longitude
        
        setFormData(prev => ({
          ...prev,
          latitude: lat.toString(),
          longitude: lng.toString()
        }))
        
        // Intentar obtener la dirección a partir de las coordenadas
        fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`)
          .then(response => response.json())
          .then(data => {
            if (data.display_name) {
              setFormData(prev => ({
                ...prev,
                address: data.display_name
              }))
            }
          })
          .catch(() => {
            // Si falla la geocodificación, al menos tenemos las coordenadas
            setFormData(prev => ({
              ...prev,
              address: `Ubicación GPS: ${lat.toFixed(6)}, ${lng.toFixed(6)}`
            }))
          })
          .finally(() => {
            setIsGettingLocation(false)
          })
      },
      (error) => {
        console.error("Error getting location:", error)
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
        setIsGettingLocation(false)
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 60000
      }
    )
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    
    if (!formData.name.trim()) {
      alert("Por favor, ingresa un nombre para el centro de trabajo")
      return
    }

    if (locationMethod === "address" && !formData.address.trim()) {
      alert("Por favor, ingresa una dirección")
      return
    }
    
    if ((locationMethod === "gps" || locationMethod === "map") && (!formData.latitude || !formData.longitude)) {
      alert("Por favor, proporciona las coordenadas de ubicación")
      return
    }

    if (formData.working_days.length === 0) {
      alert("Por favor, selecciona al menos un día de trabajo")
      return
    }

    const supabase = createClient()
    setIsLoading(true)

    try {
      // Obtener usuario actual y su company_id
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) throw new Error("Usuario no autenticado")

      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('company_id, role')
        .eq('id', user.id)
        .single()

      if (profileError || !profile) {
        console.error('[v0] Error fetching profile:', profileError)
        throw new Error("No se pudo obtener el perfil del usuario")
      }

      if (profile.role !== 'admin') {
        throw new Error("Solo los administradores pueden crear centros de trabajo")
      }

      console.log('[v0] Creating work center for company:', profile.company_id)

      const workCenterData = {
        name: formData.name.trim(),
        address: formData.address.trim() || `GPS: ${formData.latitude}, ${formData.longitude}`,
        latitude: formData.latitude ? parseFloat(formData.latitude) : null,
        longitude: formData.longitude ? parseFloat(formData.longitude) : null,
        max_distance_meters: parseInt(formData.max_distance_meters),
        working_days: formData.working_days,
        shift_type: formData.shift_type,
        morning_start: formData.morning_start,
        morning_end: formData.morning_end,
        afternoon_start: formData.shift_type === "split" ? formData.afternoon_start : null,
        afternoon_end: formData.shift_type === "split" ? formData.afternoon_end : null,
        max_daily_hours: parseFloat(formData.max_daily_hours),
        is_active: formData.is_active,
        company_id: profile.company_id,
        created_by: user.id
      }

      console.log('[v0] Inserting work center data:', workCenterData)

      const { data: insertedData, error: insertError } = await supabase
        .from('work_centers')
        .insert(workCenterData)
        .select()
        .single()

      if (insertError) {
        console.error('[v0] Error inserting work center:', insertError)
        throw insertError
      }

      console.log('[v0] Work center created successfully:', insertedData)

      // Reset form
      setFormData({
        name: "",
        address: "",
        latitude: "",
        longitude: "",
        max_distance_meters: "100",
        working_days: ["monday", "tuesday", "wednesday", "thursday", "friday"],
        shift_type: "single",
        morning_start: "09:00",
        morning_end: "14:00",
        afternoon_start: "15:00",
        afternoon_end: "18:00",
        max_daily_hours: "8",
        is_active: true
      })
      
      setLocationMethod("address")

      onSuccess()
      alert("Centro de trabajo creado exitosamente")

    } catch (error: any) {
      console.error("[v0] Error creating work center:", error)
      alert(`Error al crear el centro de trabajo: ${error.message || 'Error desconocido'}`)
    } finally {
      setIsLoading(false)
    }
  }

  const toggleWorkingDay = (day: string) => {
    setFormData(prev => ({
      ...prev,
      working_days: prev.working_days.includes(day)
        ? prev.working_days.filter(d => d !== day)
        : [...prev.working_days, day]
    }))
  }

  const days = [
    { value: "monday", label: "Lunes" },
    { value: "tuesday", label: "Martes" },
    { value: "wednesday", label: "Miércoles" },
    { value: "thursday", label: "Jueves" },
    { value: "friday", label: "Viernes" },
    { value: "saturday", label: "Sábado" },
    { value: "sunday", label: "Domingo" }
  ]

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="name">Nombre del Centro *</Label>
        <Input
          id="name"
          value={formData.name}
          onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
          placeholder="Oficina Central, Sucursal Norte..."
          required
        />
      </div>

      {/* Métodos de ubicación */}
      <div className="space-y-3">
        <Label>Método de ubicación *</Label>
        <Tabs value={locationMethod} onValueChange={(value) => setLocationMethod(value as LocationMethod)}>
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="address" className="gap-2">
              <MapPin className="h-4 w-4" />
              Dirección
            </TabsTrigger>
            <TabsTrigger value="gps" className="gap-2">
              <Navigation className="h-4 w-4" />
              GPS
            </TabsTrigger>
            <TabsTrigger value="map" className="gap-2">
              <Map className="h-4 w-4" />
              Mapa
            </TabsTrigger>
          </TabsList>

          {/* Método: Dirección */}
          <TabsContent value="address" className="space-y-3">
            <div className="space-y-2">
              <Label htmlFor="address">Dirección completa *</Label>
              <Input
                id="address"
                value={formData.address}
                onChange={(e) => setFormData(prev => ({ ...prev, address: e.target.value }))}
                placeholder="Calle, número, ciudad, código postal..."
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="latitude">Latitud (opcional)</Label>
                <Input
                  id="latitude"
                  type="number"
                  step="any"
                  value={formData.latitude}
                  onChange={(e) => setFormData(prev => ({ ...prev, latitude: e.target.value }))}
                  placeholder="40.4168"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="longitude">Longitud (opcional)</Label>
                <Input
                  id="longitude"
                  type="number"
                  step="any"
                  value={formData.longitude}
                  onChange={(e) => setFormData(prev => ({ ...prev, longitude: e.target.value }))}
                  placeholder="-3.7038"
                />
              </div>
            </div>
          </TabsContent>

          {/* Método: GPS */}
          <TabsContent value="gps" className="space-y-3">
            <Card>
              <CardContent className="p-4">
                <div className="text-center space-y-3">
                  <Navigation className="h-8 w-8 text-blue-500 mx-auto" />
                  <div>
                    <p className="font-medium">Ubicación actual por GPS</p>
                    <p className="text-sm text-gray-600">
                      Obtén tu ubicación actual automáticamente
                    </p>
                  </div>
                  <Button
                    type="button"
                    onClick={getCurrentLocation}
                    disabled={isGettingLocation}
                    variant="outline"
                    className="w-full"
                  >
                    {isGettingLocation ? "Obteniendo ubicación..." : "Obtener mi ubicación"}
                  </Button>
                </div>
              </CardContent>
            </Card>
            
            {(formData.latitude || formData.longitude) && (
              <div className="p-3 bg-green-50 border border-green-200 rounded-lg">
                <p className="text-sm font-medium text-green-800">Ubicación obtenida:</p>
                <p className="text-sm text-green-700">
                  Lat: {formData.latitude}, Lng: {formData.longitude}
                </p>
                {formData.address && (
                  <p className="text-sm text-green-700 mt-1">{formData.address}</p>
                )}
              </div>
            )}
          </TabsContent>

          {/* Método: Mapa */}
          <TabsContent value="map" className="space-y-4">
            <div 
              className="rounded-lg border p-1" 
              style={{ 
                height: '400px',
                minHeight: '400px',
                maxHeight: '400px',
                position: 'relative',
                overflow: 'hidden'
              }}
            >
              {Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android' ? (
                <LocationMapMaplibre
                  key={`new-map-maplibre-${locationMethod}`}
                  initialLat={formData.latitude ? parseFloat(formData.latitude) : undefined}
                  initialLng={formData.longitude ? parseFloat(formData.longitude) : undefined}
                  onLocationSelect={(lat, lng, address) => {
                    setFormData(prev => ({
                      ...prev,
                      latitude: lat.toString(),
                      longitude: lng.toString(),
                      address: address
                    }))
                  }}
                />
              ) : (
                <LocationMap 
                  key={`new-map-${locationMethod}`}
                  initialLat={formData.latitude ? parseFloat(formData.latitude) : undefined}
                  initialLng={formData.longitude ? parseFloat(formData.longitude) : undefined}
                  onLocationSelect={(lat, lng, address) => {
                    setFormData(prev => ({
                      ...prev,
                      latitude: lat.toString(),
                      longitude: lng.toString(),
                      address: address
                    }))
                  }}
                />
              )}
            </div>
            
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="map-latitude">Latitud *</Label>
                <Input
                  id="map-latitude"
                  type="number"
                  step="any"
                  value={formData.latitude}
                  onChange={(e) => setFormData(prev => ({ ...prev, latitude: e.target.value }))}
                  placeholder="40.4168"
                  required={locationMethod === "map"}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="map-longitude">Longitud *</Label>
                <Input
                  id="map-longitude"
                  type="number"
                  step="any"
                  value={formData.longitude}
                  onChange={(e) => setFormData(prev => ({ ...prev, longitude: e.target.value }))}
                  placeholder="-3.7038"
                  required={locationMethod === "map"}
                />
              </div>
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="map-address">Dirección</Label>
              <Input
                id="map-address"
                value={formData.address}
                onChange={(e) => setFormData(prev => ({ ...prev, address: e.target.value }))}
                placeholder="Dirección se completará automáticamente..."
              />
            </div>
          </TabsContent>
        </Tabs>
      </div>

      {/* Configuración del centro */}
      <div className="space-y-2">
        <Label htmlFor="max_distance_meters">Distancia máxima (metros) *</Label>
        <Input
          id="max_distance_meters"
          type="number"
          value={formData.max_distance_meters}
          onChange={(e) => setFormData(prev => ({ ...prev, max_distance_meters: e.target.value }))}
          required
        />
        <p className="text-xs text-gray-500">
          Distancia máxima permitida para fichar desde el centro
        </p>
      </div>

      <div className="space-y-2">
        <Label>Días de trabajo *</Label>
        <div className="grid grid-cols-2 gap-2">
          {days.map(day => (
            <div key={day.value} className="flex items-center space-x-2">
              <Switch
                checked={formData.working_days.includes(day.value)}
                onCheckedChange={() => toggleWorkingDay(day.value)}
              />
              <Label className="text-sm">{day.label}</Label>
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="shift_type">Tipo de turno *</Label>
        <Select
          value={formData.shift_type}
          onValueChange={(value: "single" | "split") => setFormData(prev => ({ ...prev, shift_type: value }))}
        >
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="single">Turno continuo</SelectItem>
            <SelectItem value="split">Turno partido</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-2">
          <Label htmlFor="morning_start">Inicio mañana *</Label>
          <Input
            id="morning_start"
            type="time"
            value={formData.morning_start}
            onChange={(e) => setFormData(prev => ({ ...prev, morning_start: e.target.value }))}
            required
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="morning_end">Fin mañana *</Label>
          <Input
            id="morning_end"
            type="time"
            value={formData.morning_end}
            onChange={(e) => setFormData(prev => ({ ...prev, morning_end: e.target.value }))}
            required
          />
        </div>
      </div>

      {formData.shift_type === "split" && (
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-2">
            <Label htmlFor="afternoon_start">Inicio tarde *</Label>
            <Input
              id="afternoon_start"
              type="time"
              value={formData.afternoon_start}
              onChange={(e) => setFormData(prev => ({ ...prev, afternoon_start: e.target.value }))}
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="afternoon_end">Fin tarde *</Label>
            <Input
              id="afternoon_end"
              type="time"
              value={formData.afternoon_end}
              onChange={(e) => setFormData(prev => ({ ...prev, afternoon_end: e.target.value }))}
              required
            />
          </div>
        </div>
      )}

      <div className="space-y-2">
        <Label htmlFor="max_daily_hours">Horas máximas diarias *</Label>
        <Input
          id="max_daily_hours"
          type="number"
          step="0.5"
          value={formData.max_daily_hours}
          onChange={(e) => setFormData(prev => ({ ...prev, max_daily_hours: e.target.value }))}
          required
        />
      </div>

      <div className="flex items-center space-x-2">
        <Switch
          checked={formData.is_active}
          onCheckedChange={(checked) => setFormData(prev => ({ ...prev, is_active: checked }))}
        />
        <Label>Centro activo</Label>
      </div>

      <Button type="submit" className="w-full" disabled={isLoading}>
        <Plus className="h-4 w-4 mr-2" />
        {isLoading ? "Creando..." : "Crear Centro de Trabajo"}
      </Button>
    </form>
  )
}
