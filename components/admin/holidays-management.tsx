"use client"

import { useState, useEffect } from "react"
import { createClient } from "@/lib/supabase/client"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { CalendarIcon, Plus, Trash2, AlertCircle, Download } from "lucide-react"
import { Alert, AlertDescription } from "@/components/ui/alert"

interface Holiday {
  id: string
  date: string
  name: string
  is_national: boolean
  location: string | null
}

interface HolidaysManagementProps {
  companyId: string
  userId: string
}

export function HolidaysManagement({ companyId, userId }: HolidaysManagementProps) {
  const [loading, setLoading] = useState(true)
  const [holidays, setHolidays] = useState<Holiday[]>([])
  const [newHoliday, setNewHoliday] = useState({ date: "", name: "", location: "" })
  const [adding, setAdding] = useState(false)
  const [importing, setImporting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const supabase = createClient()

  useEffect(() => {
    loadHolidays()
  }, [companyId])

  const loadHolidays = async () => {
    try {
      const { data, error } = await supabase
        .from("holidays")
        .select("*")
        .eq("company_id", companyId)
        .order("date", { ascending: true })

      if (error) throw error
      setHolidays(data || [])
    } catch (err) {
      console.error("[v0] Error cargando festivos:", err)
      setError("Error al cargar los festivos")
    } finally {
      setLoading(false)
    }
  }

  // Función para calcular Viernes Santo (variable)
  const getGoodFriday = (year: number): string => {
    // Algoritmo de Gauss para calcular Pascua
    const a = year % 19
    const b = Math.floor(year / 100)
    const c = year % 100
    const d = Math.floor(b / 4)
    const e = b % 4
    const f = Math.floor((b + 8) / 25)
    const g = Math.floor((b - f + 1) / 3)
    const h = (19 * a + b - d - g + 15) % 30
    const i = Math.floor(c / 4)
    const k = c % 4
    const l = (32 + 2 * e + 2 * i - h - k) % 7
    const m = Math.floor((a + 11 * h + 22 * l) / 451)
    const month = Math.floor((h + l - 7 * m + 114) / 31)
    const day = ((h + l - 7 * m + 114) % 31) + 1
    
    // Viernes Santo es 2 días antes de Pascua
    const easterDate = new Date(year, month - 1, day)
    const goodFriday = new Date(easterDate)
    goodFriday.setDate(easterDate.getDate() - 2)
    
    return goodFriday.toISOString().split('T')[0]
  }

  // Festivos nacionales de España
  const getSpainNationalHolidays = (year: number): Array<{ date: string; name: string }> => {
    const holidays = [
      { date: `${year}-01-01`, name: "Año Nuevo" },
      { date: `${year}-01-06`, name: "Epifanía del Señor (Día de Reyes)" },
      { date: getGoodFriday(year), name: "Viernes Santo" },
      { date: `${year}-05-01`, name: "Día del Trabajador" },
      { date: `${year}-08-15`, name: "Asunción de la Virgen" },
      { date: `${year}-10-12`, name: "Fiesta Nacional de España" },
      { date: `${year}-11-01`, name: "Todos los Santos" },
      { date: `${year}-12-06`, name: "Día de la Constitución" },
      { date: `${year}-12-08`, name: "Inmaculada Concepción" },
      { date: `${year}-12-25`, name: "Navidad" },
    ]
    return holidays
  }

  const handleImportSpain = async () => {
    if (!confirm("¿Importar todos los festivos nacionales de España para 2025 y 2026? Se añadirán solo los que no existan ya.")) {
      return
    }

    setImporting(true)
    setError(null)

    try {
      const holidays2025 = getSpainNationalHolidays(2025)
      const holidays2026 = getSpainNationalHolidays(2026)
      const allHolidays = [...holidays2025, ...holidays2026]

      // Obtener festivos existentes para evitar duplicados
      const existingDates = new Set(holidays.map(h => h.date))

      // Filtrar solo los que no existen
      const holidaysToAdd = allHolidays.filter(h => !existingDates.has(h.date))

      if (holidaysToAdd.length === 0) {
        setError("Todos los festivos de España ya están importados")
        setImporting(false)
        return
      }

      // Insertar en lotes para mejor rendimiento
      const batchSize = 10
      let successCount = 0
      let errorCount = 0

      for (let i = 0; i < holidaysToAdd.length; i += batchSize) {
        const batch = holidaysToAdd.slice(i, i + batchSize)
        
        const holidaysData = batch.map(holiday => ({
          company_id: companyId,
          date: holiday.date,
          name: holiday.name,
          location: null,
          is_national: true,
          created_by: userId,
        }))

        try {
          const { error: insertError } = await supabase.from("holidays").insert(holidaysData)

          if (insertError) {
            console.error("[v0] Error insertando lote:", insertError)
            // Intentar insertar uno por uno si falla el lote
            for (const holiday of batch) {
              try {
                const { error: singleError } = await supabase.from("holidays").insert({
                  company_id: companyId,
                  date: holiday.date,
                  name: holiday.name,
                  location: null,
                  is_national: true,
                  created_by: userId,
                })
                if (!singleError) {
                  successCount++
                } else {
                  errorCount++
                }
              } catch (e) {
                errorCount++
              }
            }
          } else {
            successCount += batch.length
          }
        } catch (err) {
          console.error("[v0] Error en lote:", err)
          errorCount += batch.length
        }
      }

      await loadHolidays()

      if (errorCount > 0) {
        setError(`Importados ${successCount} festivos. ${errorCount} no se pudieron importar (posiblemente duplicados).`)
      } else {
        setError(null)
        alert(`✅ Se importaron ${successCount} festivos nacionales de España correctamente`)
      }
    } catch (err: any) {
      console.error("[v0] Error importando festivos:", err)
      setError(`Error al importar festivos: ${err.message || "Error desconocido"}`)
    } finally {
      setImporting(false)
    }
  }

  const handleAdd = async () => {
    // Validación de campos obligatorios
    if (!newHoliday.date || !newHoliday.name.trim()) {
      setError("La fecha y el nombre son obligatorios")
      return
    }

    // Validación segura de fecha
    let selectedDate: Date
    try {
      const dateStr = newHoliday.date + "T00:00:00"
      selectedDate = new Date(dateStr)
      
      // Verificar que la fecha es válida
      if (isNaN(selectedDate.getTime())) {
        setError("La fecha ingresada no es válida")
        return
      }

      // Verificar formato de fecha (YYYY-MM-DD)
      const dateRegex = /^\d{4}-\d{2}-\d{2}$/
      if (!dateRegex.test(newHoliday.date)) {
        setError("El formato de fecha no es válido. Use YYYY-MM-DD")
        return
      }
    } catch (err) {
      console.error("[v0] Error validando fecha:", err)
      setError("Error al procesar la fecha. Por favor, verifique el formato.")
      return
    }

    // Validar que la fecha no sea en el pasado (opcional)
    try {
      const today = new Date()
      today.setHours(0, 0, 0, 0)
      selectedDate.setHours(0, 0, 0, 0)
      
      if (selectedDate < today) {
        const confirmPast = confirm("Estás añadiendo un festivo en el pasado. ¿Continuar?")
        if (!confirmPast) {
          return
        }
      }
    } catch (err) {
      console.error("[v0] Error comparando fechas:", err)
      // Continuar aunque falle la comparación
    }

    setAdding(true)
    setError(null)

    try {
      // Validar y limpiar datos antes de insertar
      const holidayData = {
        company_id: companyId,
        date: newHoliday.date.trim(),
        name: newHoliday.name.trim(),
        location: newHoliday.location?.trim() || null,
        created_by: userId,
        is_national: !newHoliday.location?.trim(),
      }

      // Validación adicional de datos
      if (!holidayData.date || !holidayData.name) {
        throw new Error("La fecha y el nombre son obligatorios")
      }

      const { error: insertError } = await supabase.from("holidays").insert(holidayData)

      if (insertError) {
        console.error("[v0] Error detallado al añadir festivo:", insertError)
        throw insertError
      }

      setNewHoliday({ date: "", name: "", location: "" })
      setError(null)
      await loadHolidays()
    } catch (err: any) {
      console.error("[v0] Error añadiendo festivo:", err)
      
      // Manejo seguro de errores
      if (err?.code === "23505") {
        setError("Ya existe un festivo para esta fecha. Por favor, elige otra fecha.")
      } else if (err?.message?.includes("permission") || err?.message?.includes("Permission")) {
        setError("No tienes permisos para añadir festivos. Contacta al administrador.")
      } else if (err?.message) {
        setError(`Error al añadir el festivo: ${err.message}`)
      } else {
        setError("Error desconocido al añadir el festivo. Por favor, inténtalo de nuevo.")
      }
    } finally {
      setAdding(false)
    }
  }

  const handleDelete = async (id: string) => {
    try {
      const { error } = await supabase.from("holidays").delete().eq("id", id)

      if (error) throw error
      await loadHolidays()
    } catch (err) {
      console.error("[v0] Error eliminando festivo:", err)
      setError("Error al eliminar el festivo")
    }
  }

  if (loading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Días Festivos</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">Cargando...</p>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-start justify-between gap-4">
          <div className="flex-1">
            <CardTitle className="flex items-center gap-2">
              <CalendarIcon className="h-5 w-5 text-red-600" />
              Gestión de Días Festivos
            </CardTitle>
            <CardDescription>Los empleados no recibirán recordatorios de fichaje en días festivos</CardDescription>
          </div>
          <Button
            onClick={handleImportSpain}
            disabled={importing}
            variant="outline"
            size="sm"
            className="flex-shrink-0"
            title="Importar festivos nacionales de España para 2025 y 2026"
          >
            {importing ? (
              <>
                <div className="mr-2 h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
                Importando...
              </>
            ) : (
              <>
                <Download className="h-4 w-4 mr-2" />
                Importar España
              </>
            )}
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="rounded-lg border p-3 sm:p-4 space-y-3">
          <h3 className="font-medium text-sm">Añadir festivo</h3>
          <div className="grid gap-3 grid-cols-1 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="date" className="text-xs font-medium">
                Fecha <span className="text-red-500">*</span>
              </Label>
              <Input
                id="date"
                type="date"
                value={newHoliday.date}
                onChange={(e) => {
                  setNewHoliday({ ...newHoliday, date: e.target.value })
                  setError(null)
                }}
                disabled={adding}
                className="w-full"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="name" className="text-xs font-medium">
                Nombre <span className="text-red-500">*</span>
              </Label>
              <Input
                id="name"
                placeholder="Ej: Día de Reyes"
                value={newHoliday.name}
                onChange={(e) => {
                  setNewHoliday({ ...newHoliday, name: e.target.value })
                  setError(null)
                }}
                disabled={adding}
                className="w-full"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="location" className="text-xs font-medium">
                Ubicación <span className="text-xs text-muted-foreground">(opcional)</span>
              </Label>
              <Input
                id="location"
                placeholder="Ej: Madrid, Andalucía..."
                value={newHoliday.location}
                onChange={(e) => {
                  setNewHoliday({ ...newHoliday, location: e.target.value })
                  setError(null)
                }}
                disabled={adding}
                className="w-full"
              />
            </div>
          </div>
          <Button 
            onClick={handleAdd} 
            disabled={adding || !newHoliday.date || !newHoliday.name.trim()} 
            size="sm" 
            className="w-full bg-green-600 hover:bg-green-700 text-white"
          >
            {adding ? (
              <>
                <div className="mr-2 h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                Añadiendo...
              </>
            ) : (
              <>
                <Plus className="h-4 w-4 mr-2" />
                Añadir festivo
              </>
            )}
          </Button>
        </div>

        {error && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <div className="space-y-2">
          <h3 className="font-medium text-sm">Festivos registrados ({holidays.length})</h3>
          {holidays.length === 0 ? (
            <div className="rounded-lg border-2 border-dashed p-6 text-center">
              <CalendarIcon className="mx-auto h-8 w-8 text-muted-foreground mb-2" />
              <p className="text-sm text-muted-foreground">No hay festivos registrados</p>
              <p className="text-xs text-muted-foreground mt-1">Añade festivos para que los empleados no reciban recordatorios esos días</p>
            </div>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {holidays.map((holiday) => {
                // Visualización segura de fechas
                let holidayDate: Date | null = null
                let isPast = false
                let isToday = false
                let formattedDate = "Fecha inválida"

                try {
                  if (holiday.date) {
                    holidayDate = new Date(holiday.date + "T00:00:00")
                    
                    // Verificar que la fecha es válida
                    if (!isNaN(holidayDate.getTime())) {
                      const today = new Date()
                      today.setHours(0, 0, 0, 0)
                      holidayDate.setHours(0, 0, 0, 0)
                      
                      isPast = holidayDate < today
                      isToday = holidayDate.toDateString() === today.toDateString()
                      
                      // Formatear fecha de forma segura
                      try {
                        formattedDate = holidayDate.toLocaleDateString("es-ES", {
                          weekday: "long",
                          year: "numeric",
                          month: "long",
                          day: "numeric",
                        })
                      } catch (formatError) {
                        console.warn("[v0] Error formateando fecha:", formatError)
                        formattedDate = holiday.date // Fallback a la fecha original
                      }
                    } else {
                      formattedDate = holiday.date // Fallback si la fecha no es válida
                    }
                  }
                } catch (err) {
                  console.error("[v0] Error procesando fecha del festivo:", err, holiday)
                  formattedDate = holiday.date || "Fecha desconocida"
                }
                
                return (
                  <div 
                    key={holiday.id} 
                    className={`flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 rounded-lg border p-3 bg-background ${
                      isToday ? "border-green-500 bg-green-50/50" : isPast ? "opacity-60" : ""
                    }`}
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-medium text-sm">
                          {holiday.name || "Festivo sin nombre"}
                        </p>
                        {holiday.location && (
                          <span className="text-xs text-muted-foreground bg-muted px-2 py-0.5 rounded">
                            {holiday.location}
                          </span>
                        )}
                        {isToday && (
                          <span className="text-xs font-medium text-green-700 bg-green-100 px-2 py-0.5 rounded">
                            Hoy
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground mt-1">
                        {formattedDate}
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        if (confirm(`¿Eliminar el festivo "${holiday.name}"?`)) {
                          handleDelete(holiday.id)
                        }
                      }}
                      className="text-red-600 hover:text-red-700 hover:bg-red-50 self-start sm:self-center flex-shrink-0"
                    >
                      <Trash2 className="h-4 w-4" />
                      <span className="ml-1 sm:hidden">Eliminar</span>
                    </Button>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
