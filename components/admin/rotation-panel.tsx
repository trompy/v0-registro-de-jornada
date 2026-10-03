"use client"

import { useCallback, useEffect, useState } from "react"
import { createClient } from "@/lib/supabase/client"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { toast } from "sonner"
import { Plus, Trash2, Save, RefreshCw, CalendarClock, Users, AlertTriangle } from "lucide-react"
import { RotationCalendar } from "@/components/rotation-calendar"

const DIAS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"]

interface Rotation {
  id: string
  name: string
  anchor_monday: string
  is_active: boolean
}
interface Position {
  id: string
  position: number
  label: string
}
interface Segment {
  iso_dow: number
  start_time: string
  end_time: string
}
interface MemberRow {
  id: string
  user_id: string
  start_position: number
  full_name: string
}
interface Employee {
  id: string
  full_name: string
}
interface ExceptionRow {
  id: string
  user_id: string
  exception_date: string
  is_day_off: boolean
  segments: { start: string; end: string }[] | null
  full_name: string
}

interface Props {
  companyId: string
  adminId: string
}

function fmtDate(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, "0")
  const dd = String(d.getDate()).padStart(2, "0")
  return `${y}-${m}-${dd}`
}

function mondayOf(d: Date): string {
  const day = d.getDay()
  const diff = day === 0 ? 6 : day - 1
  return fmtDate(new Date(d.getFullYear(), d.getMonth(), d.getDate() - diff))
}

function weeksSince(anchor: string, monday: string): number {
  const a = new Date(anchor + "T00:00:00").getTime()
  const m = new Date(monday + "T00:00:00").getTime()
  return Math.floor((m - a) / (7 * 24 * 3600 * 1000))
}

function posForWeek(startPos: number, weeks: number, count: number): number {
  return ((((startPos - 1 + weeks) % count) + count) % count) + 1
}

function parseSegments(text: string): { start: string; end: string }[] | null {
  const t = text.trim()
  if (!t) return null
  const out: { start: string; end: string }[] = []
  for (const p of t.split(",")) {
    const m = p.trim().match(/^(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})$/)
    if (!m) return null
    out.push({ start: m[1], end: m[2] })
  }
  return out
}

export function RotationPanel({ companyId, adminId }: Props) {
  const supabase = createClient()
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [rotation, setRotation] = useState<Rotation | null>(null)
  const [positions, setPositions] = useState<Position[]>([])
  const [segments, setSegments] = useState<Record<string, Segment[]>>({})
  const [members, setMembers] = useState<MemberRow[]>([])
  const [employees, setEmployees] = useState<Employee[]>([])
  const [exceptions, setExceptions] = useState<ExceptionRow[]>([])

  const [newName, setNewName] = useState("Rotación semanal")
  const [newAnchor, setNewAnchor] = useState(mondayOf(new Date()))
  const [newCount, setNewCount] = useState("3")

  const [newUserId, setNewUserId] = useState("")
  const [newUserPos, setNewUserPos] = useState("1")

  const [excUserId, setExcUserId] = useState("")
  const [excDate, setExcDate] = useState(fmtDate(new Date()))
  const [excDayOff, setExcDayOff] = useState(false)
  const [excSegments, setExcSegments] = useState("")

  const load = useCallback(async () => {
    if (!companyId) return
    setLoading(true)
    try {
      const { data: rotData } = await supabase
        .from("schedule_rotations")
        .select("id, name, anchor_monday, is_active")
        .eq("company_id", companyId)
        .limit(1)
      const r = rotData && rotData.length > 0 ? (rotData[0] as Rotation) : null
      setRotation(r)
      setPositions([])
      setSegments({})
      setMembers([])
      setExceptions([])
      if (!r) return

      const { data: posData } = await supabase
        .from("rotation_positions")
        .select("id, position, label")
        .eq("rotation_id", r.id)
        .order("position")
      const posList = (posData ?? []) as Position[]
      setPositions(posList)

      const ids = posList.map((p) => p.id)
      if (ids.length > 0) {
        const { data: segData } = await supabase
          .from("rotation_position_segments")
          .select("id, position_id, iso_dow, start_time, end_time")
          .in("position_id", ids)
        const grouped: Record<string, Segment[]> = {}
        for (const s of (segData ?? []) as any[]) {
          const pid = s.position_id as string
          if (!grouped[pid]) grouped[pid] = []
          grouped[pid].push({
            iso_dow: s.iso_dow,
            start_time: String(s.start_time).slice(0, 5),
            end_time: String(s.end_time).slice(0, 5),
          })
        }
        setSegments(grouped)
      }

      const { data: memData } = await supabase
        .from("rotation_members")
        .select("id, user_id, start_position, profiles(full_name)")
        .eq("rotation_id", r.id)
        .order("start_position")
      setMembers(
        ((memData ?? []) as any[]).map((m) => ({
          id: m.id,
          user_id: m.user_id,
          start_position: m.start_position,
          full_name: m.profiles?.full_name ?? "—",
        })),
      )

      const { data: empData } = await supabase
        .from("profiles")
        .select("id, full_name")
        .eq("company_id", companyId)
        .order("full_name")
      setEmployees((empData ?? []) as Employee[])

      const { data: excData } = await supabase
        .from("schedule_exceptions")
        .select("id, user_id, exception_date, is_day_off, segments, profiles(full_name)")
        .eq("company_id", companyId)
        .gte("exception_date", fmtDate(new Date()))
        .order("exception_date", { ascending: true })
        .limit(100)
      setExceptions(
        ((excData ?? []) as any[]).map((e) => ({
          id: e.id,
          user_id: e.user_id,
          exception_date: e.exception_date,
          is_day_off: e.is_day_off,
          segments: e.segments,
          full_name: e.profiles?.full_name ?? "—",
        })),
      )
    } catch (e) {
      console.error(e)
      toast.error("Error cargando la rotación")
    } finally {
      setLoading(false)
    }
  }, [companyId, supabase])

  useEffect(() => {
    load()
  }, [load])

  const posCount = positions.length
  const weeks = rotation ? weeksSince(rotation.anchor_monday, mondayOf(new Date())) : 0
  const memberIds = new Set(members.map((m) => m.user_id))
  const availableEmployees = employees.filter((e) => !memberIds.has(e.id))

  async function createRotation() {
    if (!newName.trim() || !newAnchor) {
      toast.error("Nombre y fecha son obligatorios")
      return
    }
    if (new Date(newAnchor + "T00:00:00").getDay() !== 1) {
      toast.error("El ancla debe ser un LUNES")
      return
    }
    setSaving(true)
    const { data, error } = await supabase
      .from("schedule_rotations")
      .insert({
        company_id: companyId,
        name: newName.trim(),
        anchor_monday: newAnchor,
        is_active: true,
        created_by: adminId,
      })
      .select("id")
      .single()
    if (error || !data) {
      toast.error("Error creando rotación: " + (error?.message ?? ""))
      setSaving(false)
      return
    }
    const n = Math.max(2, Math.min(8, parseInt(newCount) || 3))
    const rows = Array.from({ length: n }, (_, i) => ({
      rotation_id: data.id,
      position: i + 1,
      label: `Puesto ${i + 1}`,
    }))
    const { error: e2 } = await supabase.from("rotation_positions").insert(rows)
    if (e2) toast.error("Error creando puestos: " + e2.message)
    else toast.success("Rotación creada")
    setSaving(false)
    load()
  }

  async function saveSettings() {
    if (!rotation) return
    if (new Date(rotation.anchor_monday + "T00:00:00").getDay() !== 1) {
      toast.error("El ancla debe ser un LUNES")
      return
    }
    setSaving(true)
    const { error } = await supabase
      .from("schedule_rotations")
      .update({
        name: rotation.name,
        anchor_monday: rotation.anchor_monday,
        is_active: rotation.is_active,
      })
      .eq("id", rotation.id)
    if (error) toast.error("Error guardando: " + error.message)
    else toast.success("Configuración guardada")
    setSaving(false)
    load()
  }

  function updateSegment(pid: string, seg: Segment, field: "start_time" | "end_time", value: string) {
    setSegments((prev) => ({
      ...prev,
      [pid]: (prev[pid] ?? []).map((s) => (s === seg ? { ...s, [field]: value } : s)),
    }))
  }
  function removeSegment(pid: string, seg: Segment) {
    setSegments((prev) => ({ ...prev, [pid]: (prev[pid] ?? []).filter((s) => s !== seg) }))
  }
  function addSegment(pid: string, dow: number) {
    setSegments((prev) => ({
      ...prev,
      [pid]: [...(prev[pid] ?? []), { iso_dow: dow, start_time: "08:00", end_time: "14:00" }],
    }))
  }

  async function saveSegments(positionId: string) {
    setSaving(true)
    const rows = (segments[positionId] ?? []).map((s) => ({
      position_id: positionId,
      iso_dow: s.iso_dow,
      start_time: s.start_time,
      end_time: s.end_time,
    }))
    const { error: delErr } = await supabase
      .from("rotation_position_segments")
      .delete()
      .eq("position_id", positionId)
    if (delErr) {
      toast.error("Error al guardar tramos: " + delErr.message)
      setSaving(false)
      return
    }
    if (rows.length > 0) {
      const { error } = await supabase.from("rotation_position_segments").insert(rows)
      if (error) {
        toast.error("Error al guardar tramos: " + error.message)
        setSaving(false)
        return
      }
    }
    toast.success("Tramos guardados")
    setSaving(false)
    load()
  }

  async function addMember() {
    if (!rotation || !newUserId) {
      toast.error("Selecciona un empleado")
      return
    }
    setSaving(true)
    await supabase
      .from("rotation_members")
      .delete()
      .eq("rotation_id", rotation.id)
      .eq("user_id", newUserId)
    const { error } = await supabase.from("rotation_members").insert({
      rotation_id: rotation.id,
      user_id: newUserId,
      start_position: parseInt(newUserPos) || 1,
    })
    if (error) toast.error("Error añadiendo miembro: " + error.message)
    else toast.success("Empleado añadido a la rotación")
    setNewUserId("")
    setSaving(false)
    load()
  }

  async function updateMemberPosition(memberId: string, pos: number) {
    const { error } = await supabase
      .from("rotation_members")
      .update({ start_position: pos })
      .eq("id", memberId)
    if (error) toast.error("Error actualizando puesto: " + error.message)
    else {
      toast.success("Puesto inicial actualizado")
      load()
    }
  }

  async function removeMember(memberId: string) {
    const { error } = await supabase.from("rotation_members").delete().eq("id", memberId)
    if (error) toast.error("Error quitando miembro: " + error.message)
    else {
      toast.success("Miembro quitado")
      load()
    }
  }

  async function addException() {
    if (!excUserId || !excDate) {
      toast.error("Empleado y fecha obligatorios")
      return
    }
    let segs: { start: string; end: string }[] | null = null
    if (!excDayOff) {
      const parsed = parseSegments(excSegments)
      if (!parsed) {
        toast.error('Formato de tramos: "08:00-13:00, 16:30-19:30" (o marca día libre)')
        return
      }
      segs = parsed
    }
    setSaving(true)
    const { error } = await supabase.from("schedule_exceptions").upsert(
      {
        user_id: excUserId,
        company_id: companyId,
        exception_date: excDate,
        is_day_off: excDayOff,
        segments: segs,
        created_by: adminId,
      },
      { onConflict: "user_id,exception_date" },
    )
    if (error) toast.error("Error guardando excepción: " + error.message)
    else toast.success("Excepción guardada")
    setExcSegments("")
    setExcDayOff(false)
    setSaving(false)
    load()
  }

  async function deleteException(id: string) {
    const { error } = await supabase.from("schedule_exceptions").delete().eq("id", id)
    if (error) toast.error("Error borrando excepción: " + error.message)
    else {
      toast.success("Excepción eliminada")
      load()
    }
  }

  if (loading) {
    return (
      <Card>
        <CardContent className="py-10 text-center text-sm text-muted-foreground">
          Cargando rotación...
        </CardContent>
      </Card>
    )
  }

  // ===== Sin rotación: formulario de creación =====
  if (!rotation) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CalendarClock className="h-5 w-5" /> Rotación de puestos
          </CardTitle>
          <CardDescription>
            Crea una rotación semanal: cada empleado rota de puesto cada semana (1→2→3→1...). Si no
            creas una, el horario sigue saliendo del centro de trabajo como hasta ahora.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-end gap-3">
          <div className="space-y-1">
            <Label>Nombre</Label>
            <Input value={newName} onChange={(e) => setNewName(e.target.value)} className="w-56" />
          </div>
          <div className="space-y-1">
            <Label>Lunes de inicio (ancla)</Label>
            <Input type="date" value={newAnchor} onChange={(e) => setNewAnchor(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label>Nº de puestos</Label>
            <Input
              type="number"
              min={2}
              max={8}
              value={newCount}
              onChange={(e) => setNewCount(e.target.value)}
              className="w-24"
            />
          </div>
          <Button onClick={createRotation} disabled={saving}>
            <Plus className="h-4 w-4 mr-1" /> Crear rotación
          </Button>
        </CardContent>
      </Card>
    )
  }

  // ===== Con rotación =====
  return (
    <div className="space-y-4">
      {weeks < 0 && (
        <div className="flex items-center gap-2 text-sm text-amber-600 bg-amber-50 border border-amber-200 rounded-lg p-3">
          <AlertTriangle className="h-4 w-4" />
          El ancla es futura: la rotación empezará a contar desde el {rotation.anchor_monday}.
        </div>
      )}

      {/* Configuración */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base flex items-center gap-2">
            <CalendarClock className="h-4 w-4" /> Configuración de la rotación
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap items-end gap-3">
          <div className="space-y-1">
            <Label>Nombre</Label>
            <Input
              value={rotation.name}
              onChange={(e) => setRotation({ ...rotation, name: e.target.value })}
              className="w-56"
            />
          </div>
          <div className="space-y-1">
            <Label>Lunes de inicio (ancla)</Label>
            <Input
              type="date"
              value={rotation.anchor_monday}
              onChange={(e) => setRotation({ ...rotation, anchor_monday: e.target.value })}
            />
          </div>
          <label className="flex items-center gap-2 text-sm pb-2">
            <input
              type="checkbox"
              checked={rotation.is_active}
              onChange={(e) => setRotation({ ...rotation, is_active: e.target.checked })}
            />
            Activa
          </label>
          <Button onClick={saveSettings} disabled={saving}>
            <Save className="h-4 w-4 mr-1" /> Guardar
          </Button>
          <Button variant="outline" onClick={load} disabled={saving}>
            <RefreshCw className="h-4 w-4 mr-1" /> Refrescar
          </Button>
        </CardContent>
      </Card>

      {/* Miembros */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base flex items-center gap-2">
            <Users className="h-4 w-4" /> Empleados en rotación
          </CardTitle>
          <CardDescription>
            Semana {weeks} desde el ancla. El puesto inicial define en qué puesto empieza cada uno.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {members.length === 0 && (
            <p className="text-sm text-muted-foreground">
              Todavía no hay empleados en la rotación.
            </p>
          )}
          {members.map((m) => {
            const cur = posCount > 0 ? posForWeek(m.start_position, weeks, posCount) : null
            const next = posCount > 0 ? posForWeek(m.start_position, weeks + 1, posCount) : null
            return (
              <div
                key={m.id}
                className="flex items-center gap-2 flex-wrap py-1.5 border-b last:border-0"
              >
                <span className="flex-1 min-w-[140px] text-sm font-medium">{m.full_name}</span>
                <Select
                  value={String(m.start_position)}
                  onValueChange={(v) => updateMemberPosition(m.id, parseInt(v))}
                >
                  <SelectTrigger className="h-8 w-[170px] text-xs">
                    <SelectValue placeholder="Puesto inicial" />
                  </SelectTrigger>
                  <SelectContent>
                    {positions.map((p) => (
                      <SelectItem key={p.id} value={String(p.position)}>
                        {p.label} (inicio)
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {cur && <Badge>Esta semana: Puesto {cur}</Badge>}
                {next && <Badge variant="secondary">Próxima: Puesto {next}</Badge>}
                <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => removeMember(m.id)}>
                  <Trash2 className="h-4 w-4 text-red-500" />
                </Button>
              </div>
            )
          })}

          <div className="flex items-end gap-2 pt-2 flex-wrap">
            <div className="space-y-1">
              <Label>Añadir empleado</Label>
              <Select value={newUserId} onValueChange={setNewUserId}>
                <SelectTrigger className="h-9 w-56">
                  <SelectValue placeholder="Selecciona empleado" />
                </SelectTrigger>
                <SelectContent>
                  {availableEmployees.map((e) => (
                    <SelectItem key={e.id} value={e.id}>
                      {e.full_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Puesto inicial</Label>
              <Select value={newUserPos} onValueChange={setNewUserPos}>
                <SelectTrigger className="h-9 w-36">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {positions.map((p) => (
                    <SelectItem key={p.id} value={String(p.position)}>
                      {p.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button onClick={addMember} disabled={saving || !newUserId}>
              <Plus className="h-4 w-4 mr-1" /> Añadir
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Puestos y tramos */}
      <div className="space-y-4">
        {positions.map((p) => {
          const segs = segments[p.id] ?? []
          return (
            <Card key={p.id}>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <CardTitle className="text-base">{p.label}</CardTitle>
                  <Button size="sm" onClick={() => saveSegments(p.id)} disabled={saving}>
                    <Save className="h-4 w-4 mr-1" /> Guardar tramos
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-1.5">
                {DIAS.map((dia, i) => {
                  const dow = i + 1
                  const daySegs = segs
                    .filter((s) => s.iso_dow === dow)
                    .sort((a, b) => a.start_time.localeCompare(b.start_time))
                  return (
                    <div key={dow} className="flex items-center gap-2 flex-wrap">
                      <span className="w-24 text-xs font-medium text-muted-foreground">{dia}</span>
                      {daySegs.map((s, idx) => (
                        <div key={idx} className="flex items-center gap-1">
                          <Input
                            type="time"
                            className="h-8 w-[100px] text-xs"
                            value={s.start_time}
                            onChange={(e) => updateSegment(p.id, s, "start_time", e.target.value)}
                          />
                          <span className="text-xs">–</span>
                          <Input
                            type="time"
                            className="h-8 w-[100px] text-xs"
                            value={s.end_time}
                            onChange={(e) => updateSegment(p.id, s, "end_time", e.target.value)}
                          />
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7"
                            onClick={() => removeSegment(p.id, s)}
                          >
                            <Trash2 className="h-3.5 w-3.5 text-red-500" />
                          </Button>
                        </div>
                      ))}
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 text-xs"
                        onClick={() => addSegment(p.id, dow)}
                      >
                        <Plus className="h-3 w-3 mr-0.5" /> Tramo
                      </Button>
                    </div>
                  )
                })}
              </CardContent>
            </Card>
          )
        })}
      </div>

      {/* Calendario de rotacion */}
      <RotationCalendar companyId={companyId} />

      {/* Excepciones */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Excepciones puntuales</CardTitle>
          <CardDescription>
            Modifican el horario de UN empleado en UN día concreto (ganan a la rotación).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-end gap-2 flex-wrap">
            <div className="space-y-1">
              <Label>Empleado</Label>
              <Select value={excUserId} onValueChange={setExcUserId}>
                <SelectTrigger className="h-9 w-56">
                  <SelectValue placeholder="Selecciona empleado" />
                </SelectTrigger>
                <SelectContent>
                  {employees.map((e) => (
                    <SelectItem key={e.id} value={e.id}>
                      {e.full_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Fecha</Label>
              <Input type="date" value={excDate} onChange={(e) => setExcDate(e.target.value)} />
            </div>
            <label className="flex items-center gap-2 text-sm pb-2">
              <input type="checkbox" checked={excDayOff} onChange={(e) => setExcDayOff(e.target.checked)} />
              Día libre
            </label>
            {!excDayOff && (
              <div className="space-y-1">
                <Label>Tramos (HH:MM-HH:MM, separados por comas)</Label>
                <Input
                  value={excSegments}
                  onChange={(e) => setExcSegments(e.target.value)}
                  placeholder="08:00-13:00, 16:30-19:30"
                  className="w-72"
                />
              </div>
            )}
            <Button onClick={addException} disabled={saving || !excUserId}>
              <Save className="h-4 w-4 mr-1" /> Guardar excepción
            </Button>
          </div>

          {exceptions.length > 0 && (
            <div className="space-y-1">
              {exceptions.map((x) => (
                <div key={x.id} className="flex items-center gap-2 text-sm py-1 border-b last:border-0">
                  <Badge variant="outline">{x.exception_date}</Badge>
                  <span className="flex-1">{x.full_name}</span>
                  {x.is_day_off ? (
                    <Badge variant="destructive">Día libre</Badge>
                  ) : (
                    <span className="text-xs text-muted-foreground">
                      {(x.segments ?? []).map((s) => `${s.start}-${s.end}`).join(", ")}
                    </span>
                  )}
                  <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => deleteException(x.id)}>
                    <Trash2 className="h-3.5 w-3.5 text-red-500" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
