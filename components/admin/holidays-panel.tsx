"use client"

import { useCallback, useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Trash2, RefreshCw, Plus } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import {
  SPANISH_REGIONS,
  syncHolidaysFromNager,
  getCompanyHolidays,
  getCompanyRegion,
  setCompanyRegion,
  addLocalHoliday,
  deleteHoliday,
  countLocalHolidays,
  MAX_LOCAL_HOLIDAYS,
  type SpanishHoliday,
} from "@/lib/spanish-holidays"

export function HolidaysPanel() {
  const [companyId, setCompanyId] = useState<string | null>(null)
  const [region, setRegion] = useState<string>("")
  const [savedRegion, setSavedRegion] = useState<string>("")
  const [year, setYear] = useState<number>(new Date().getFullYear())
  const [holidays, setHolidays] = useState<SpanishHoliday[]>([])
  const [localCount, setLocalCount] = useState(0)
  const [localDate, setLocalDate] = useState("")
  const [localName, setLocalName] = useState("")
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async (cid: string, y: number) => {
    const [list, count] = await Promise.all([getCompanyHolidays(cid, y), countLocalHolidays(cid, y)])
    setHolidays(list)
    setLocalCount(count)
  }, [])

  useEffect(() => {
    const init = async () => {
      const supabase = createClient()
      const { data: auth } = await supabase.auth.getUser()
      if (!auth.user) return
      const { data: profile } = await supabase.from("profiles").select("company_id").eq("id", auth.user.id).single()
      if (!profile?.company_id) return
      setCompanyId(profile.company_id)
      const r = await getCompanyRegion(profile.company_id)
      setRegion(r || "")
      setSavedRegion(r || "")
      await refresh(profile.company_id, new Date().getFullYear())
    }
    init()
  }, [refresh])

  const handleSync = async () => {
    if (!companyId || !region) return
    setLoading(true)
    setError(null)
    setMessage(null)
    try {
      if (region !== savedRegion) {
        await setCompanyRegion(companyId, region)
        setSavedRegion(region)
      }
      const n = await syncHolidaysFromNager(companyId, region, year)
      await refresh(companyId, year)
      setMessage(`✅ ${n} festivos sincronizados para ${year}`)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al sincronizar festivos")
    } finally {
      setLoading(false)
    }
  }

  const handleAddLocal = async () => {
    if (!companyId || !localDate) return
    setLoading(true)
    setError(null)
    setMessage(null)
    try {
      await addLocalHoliday(companyId, localDate, localName)
      setLocalDate("")
      setLocalName("")
      await refresh(companyId, year)
      setMessage("✅ Festivo local añadido")
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al añadir festivo local")
    } finally {
      setLoading(false)
    }
  }

  const handleDelete = async (date: string, type: string) => {
    if (!companyId) return
    await deleteHoliday(companyId, date, type)
    await refresh(companyId, year)
  }

  const typeLabel = { national: "Nacional", regional: "Regional", local: "Local" }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Festivos</CardTitle>
        <CardDescription>
          Sincroniza los festivos nacionales y regionales, y añade hasta {MAX_LOCAL_HOLIDAYS} festivos locales por año
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Región + sincronización */}
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-[1fr_120px_auto]">
            <div className="space-y-1.5">
              <Label>Comunidad Autónoma</Label>
              <Select value={region} onValueChange={setRegion}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecciona región..." />
                </SelectTrigger>
                <SelectContent>
                  {SPANISH_REGIONS.map((r) => (
                    <SelectItem key={r.code} value={r.code}>
                      {r.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Año</Label>
              <Input
                type="number"
                value={year}
                min={2020}
                max={2100}
                onChange={(e) => setYear(Number.parseInt(e.target.value) || new Date().getFullYear())}
              />
            </div>
            <div className="flex items-end">
              <Button onClick={handleSync} disabled={loading || !region} className="gap-2">
                <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
                Sincronizar
              </Button>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            Descarga los festivos nacionales y de la comunidad seleccionada desde date.nager.at (fuente oficial BOE). Si
            cambias de región, vuelve a sincronizar.
          </p>
        </div>

        {/* Festivo local */}
        <div className="space-y-3 rounded-lg border p-4">
          <div className="flex items-center justify-between">
            <Label>Festivo local (máx. {MAX_LOCAL_HOLIDAYS}/año)</Label>
            <span className="text-xs text-muted-foreground">{localCount}/{MAX_LOCAL_HOLIDAYS} usados en {year}</span>
          </div>
          <div className="grid gap-3 sm:grid-cols-[160px_1fr_auto]">
            <Input type="date" value={localDate} onChange={(e) => setLocalDate(e.target.value)} />
            <Input
              placeholder="Nombre (ej: Día de la patronal local)"
              value={localName}
              onChange={(e) => setLocalName(e.target.value)}
            />
            <Button
              onClick={handleAddLocal}
              disabled={loading || !localDate || localCount >= MAX_LOCAL_HOLIDAYS}
              className="gap-2"
            >
              <Plus className="h-4 w-4" />
              Añadir
            </Button>
          </div>
        </div>

        {message && <div className="rounded-lg bg-green-50 p-3 text-sm text-green-800">{message}</div>}
        {error && <div className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{error}</div>}

        {/* Listado */}
        <div className="space-y-2">
          <Label>Festivos de {year} ({holidays.length})</Label>
          {holidays.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No hay festivos todavía. Selecciona tu comunidad y pulsa "Sincronizar".
            </p>
          ) : (
            <div className="max-h-72 space-y-1.5 overflow-y-auto">
              {holidays.map((h) => (
                <div
                  key={`${h.date}-${h.type}`}
                  className="flex items-center justify-between rounded-md border px-3 py-2 text-sm"
                >
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-xs text-muted-foreground">{h.date}</span>
                    <span className="font-medium">{h.name}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                        h.type === "national"
                          ? "bg-red-100 text-red-700"
                          : h.type === "regional"
                            ? "bg-orange-100 text-orange-700"
                            : "bg-blue-100 text-blue-700"
                      }`}
                    >
                      {typeLabel[h.type]}
                    </span>
                    <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => handleDelete(h.date, h.type)}>
                      <Trash2 className="h-3.5 w-3.5 text-destructive" />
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
