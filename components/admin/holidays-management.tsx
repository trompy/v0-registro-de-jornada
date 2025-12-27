"use client"

import { useState, useEffect } from "react"
import { createClient } from "@/lib/supabase/client"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { CalendarIcon, Plus, Trash2, AlertCircle } from "lucide-react"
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

  const handleAdd = async () => {
    if (!newHoliday.date || !newHoliday.name) {
      setError("Fecha y nombre son obligatorios")
      return
    }

    setAdding(true)
    setError(null)

    try {
      const { error } = await supabase.from("holidays").insert({
        company_id: companyId,
        date: newHoliday.date,
        name: newHoliday.name,
        location: newHoliday.location || null,
        created_by: userId,
        is_national: !newHoliday.location,
      })

      if (error) throw error

      setNewHoliday({ date: "", name: "", location: "" })
      await loadHolidays()
    } catch (err: any) {
      console.error("[v0] Error añadiendo festivo:", err)
      if (err.code === "23505") {
        setError("Ya existe un festivo para esta fecha")
      } else {
        setError("Error al añadir el festivo")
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
        <CardTitle className="flex items-center gap-2">
          <CalendarIcon className="h-5 w-5 text-red-600" />
          Gestión de Días Festivos
        </CardTitle>
        <CardDescription>Los empleados no recibirán recordatorios de fichaje en días festivos</CardDescription>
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
                  <div>
                    <p className="font-medium text-sm">
                      {holiday.name}
                      {holiday.location && (
                        <span className="text-xs text-muted-foreground ml-2">({holiday.location})</span>
                      )}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(holiday.date + "T00:00:00").toLocaleDateString("es-ES", {
                        weekday: "long",
                        year: "numeric",
                        month: "long",
                        day: "numeric",
                      })}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleDelete(holiday.id)}
                    className="text-red-600 hover:text-red-700 hover:bg-red-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
