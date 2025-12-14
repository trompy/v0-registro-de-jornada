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
  allow_work: boolean
}

interface HolidaysManagementProps {
  companyId: string
  userId: string
}

const SPANISH_HOLIDAYS_2025 = [
  { date: "2025-01-01", name: "Año Nuevo", allow_work: false },
  { date: "2025-01-06", name: "Epifanía del Señor", allow_work: false },
  { date: "2025-04-18", name: "Viernes Santo", allow_work: false },
  { date: "2025-05-01", name: "Fiesta del Trabajo", allow_work: false },
  { date: "2025-08-15", name: "Asunción de la Virgen", allow_work: false },
  { date: "2025-10-12", name: "Fiesta Nacional de España", allow_work: false },
  { date: "2025-11-01", name: "Todos los Santos", allow_work: false },
  { date: "2025-12-06", name: "Día de la Constitución Española", allow_work: false },
  { date: "2025-12-08", name: "Inmaculada Concepción", allow_work: false },
  { date: "2025-12-25", name: "Natividad del Señor", allow_work: false },
]

const SPANISH_HOLIDAYS_2026 = [
  { date: "2026-01-01", name: "Año Nuevo", allow_work: false },
  { date: "2026-01-06", name: "Epifanía del Señor", allow_work: false },
  { date: "2026-04-03", name: "Viernes Santo", allow_work: false },
  { date: "2026-05-01", name: "Fiesta del Trabajo", allow_work: false },
  { date: "2026-08-15", name: "Asunción de la Virgen", allow_work: false },
  { date: "2026-10-12", name: "Fiesta Nacional de España", allow_work: false },
  { date: "2026-11-01", name: "Todos los Santos", allow_work: false },
  { date: "2026-12-06", name: "Día de la Constitución Española", allow_work: false },
  { date: "2026-12-08", name: "Inmaculada Concepción", allow_work: false },
  { date: "2026-12-25", name: "Natividad del Señor", allow_work: false },
]

export function HolidaysManagement({ companyId, userId }: HolidaysManagementProps) {
  const [loading, setLoading] = useState(true)
  const [holidays, setHolidays] = useState<Holiday[]>([])
  const [newHoliday, setNewHoliday] = useState({ date: "", name: "", location: "", allow_work: false })
  const [adding, setAdding] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const supabase = createClient()

  useEffect(() => {
    if (companyId) {
      loadHolidays()
    }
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
    } finally {
      setLoading(false)
    }
  }

  const handleImportSpanishHolidays = async () => {
    if (!confirm("¿Quieres importar los festivos nacionales de España para 2025 y 2026?")) return

    setAdding(true)
    setError(null)

    try {
      const holidaysToImport = [...SPANISH_HOLIDAYS_2025, ...SPANISH_HOLIDAYS_2026].map((h) => ({
        company_id: companyId,
        date: h.date,
        name: h.name,
        created_by: userId,
        is_national: true,
        location: null,
        allow_work: h.allow_work,
      }))

      const { error } = await supabase.from("holidays").upsert(holidaysToImport, { onConflict: "company_id,date" })

      if (error) throw error

      await loadHolidays()
      alert("Festivos importados correctamente")
    } catch (err) {
      console.error("[v0] Error importando festivos:", err)
      setError("Error al importar festivos")
    } finally {
      setAdding(false)
    }
  }

  const handleAdd = async () => {
    if (!newHoliday.date || !newHoliday.name) {
      setError("Fecha y nombre son obligatorios")
      return
    }

    setAdding(true)
    setError(null)

    try {
      const dateString = String(newHoliday.date)

      const { error } = await supabase.from("holidays").insert({
        company_id: companyId,
        date: dateString,
        name: newHoliday.name,
        location: newHoliday.location || null,
        created_by: userId,
        is_national: !newHoliday.location,
        allow_work: newHoliday.allow_work,
      })

      if (error) throw error

      setNewHoliday({ date: "", name: "", location: "", allow_work: false })
      await loadHolidays()
    } catch (err: any) {
      console.error("[v0] Error añadiendo festivo:", err)
      if (err.code === "23505") {
        setError("Ya existe un festivo para esta fecha")
      } else {
        setError("Error al añadir el festivo: " + (err.message || "Desconocido"))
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

  const handleToggleAllowWork = async (holidayId: string, currentValue: boolean) => {
    try {
      const { error } = await supabase.from("holidays").update({ allow_work: !currentValue }).eq("id", holidayId)

      if (error) throw error
      await loadHolidays()
    } catch (err) {
      console.error("[v0] Error actualizando festivo:", err)
      setError("Error al actualizar el festivo")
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
        <CardTitle className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CalendarIcon className="h-5 w-5 text-red-600" />
            Gestión de Días Festivos
          </div>
          <Button variant="outline" size="sm" onClick={handleImportSpanishHolidays} disabled={adding}>
            <Download className="h-4 w-4 mr-2" />
            <span className="hidden sm:inline">España</span>
            <span className="sm:hidden">Importar</span>
          </Button>
        </CardTitle>
        <CardDescription>
          Gestiona los días festivos. Por defecto, los empleados no pueden fichar en festivos. Puedes permitir trabajo
          en festivos específicos sin eliminarlos.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="rounded-lg border p-4 space-y-3">
          <h3 className="font-medium text-sm">Añadir festivo</h3>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label htmlFor="date" className="text-xs">
                Fecha
              </Label>
              <Input
                id="date"
                type="date"
                value={newHoliday.date}
                onChange={(e) => setNewHoliday({ ...newHoliday, date: e.target.value })}
                disabled={adding}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="name" className="text-xs">
                Nombre
              </Label>
              <Input
                id="name"
                placeholder="Día de Reyes"
                value={newHoliday.name}
                onChange={(e) => setNewHoliday({ ...newHoliday, name: e.target.value })}
                disabled={adding}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="location" className="text-xs">
                Ubicación (opcional)
              </Label>
              <Input
                id="location"
                placeholder="Madrid"
                value={newHoliday.location}
                onChange={(e) => setNewHoliday({ ...newHoliday, location: e.target.value })}
                disabled={adding}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="allow_work" className="text-xs">
                Permitir trabajo
              </Label>
              <input
                id="allow_work"
                type="checkbox"
                checked={newHoliday.allow_work}
                onChange={(e) => setNewHoliday({ ...newHoliday, allow_work: e.target.checked })}
                disabled={adding}
              />
            </div>
          </div>
          <Button onClick={handleAdd} disabled={adding} size="sm" className="w-full">
            <Plus className="h-4 w-4 mr-2" />
            {adding ? "Añadiendo..." : "Añadir festivo"}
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
            <p className="text-sm text-muted-foreground py-4 text-center">No hay festivos registrados</p>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {holidays.map((holiday) => (
                <div key={holiday.id} className="flex items-center justify-between rounded-lg border p-3 bg-background">
                  <div className="flex-1">
                    <p className="font-medium text-sm">
                      {holiday.name}
                      {holiday.location && (
                        <span className="text-xs text-muted-foreground ml-2">({holiday.location})</span>
                      )}
                      {holiday.allow_work && (
                        <span className="ml-2 text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full">
                          Trabajo permitido
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {holiday.date
                        ? new Date(holiday.date + "T00:00:00").toLocaleDateString("es-ES", {
                            weekday: "long",
                            year: "numeric",
                            month: "long",
                            day: "numeric",
                          })
                        : "Fecha inválida"}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleToggleAllowWork(holiday.id, holiday.allow_work)}
                      className={holiday.allow_work ? "border-green-300 text-green-700" : ""}
                    >
                      {holiday.allow_work ? "Bloquear trabajo" : "Permitir trabajo"}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDelete(holiday.id)}
                      className="text-red-600 hover:text-red-700 hover:bg-red-50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
