import { createClient } from "./supabase/client"

export interface SpanishRegion {
  code: string
  label: string
}

export const SPANISH_REGIONS: SpanishRegion[] = [
  { code: "ES-AN", label: "Andalucía" },
  { code: "ES-AR", label: "Aragón" },
  { code: "ES-AS", label: "Asturias" },
  { code: "ES-CN", label: "Canarias" },
  { code: "ES-CB", label: "Cantabria" },
  { code: "ES-CL", label: "Castilla y León" },
  { code: "ES-CM", label: "Castilla-La Mancha" },
  { code: "ES-CT", label: "Cataluña" },
  { code: "ES-EX", label: "Extremadura" },
  { code: "ES-GA", label: "Galicia" },
  { code: "ES-IB", label: "Baleares" },
  { code: "ES-RI", label: "La Rioja" },
  { code: "ES-MD", label: "Madrid" },
  { code: "ES-MC", label: "Murcia" },
  { code: "ES-NC", label: "Navarra" },
  { code: "ES-PV", label: "País Vasco" },
  { code: "ES-VC", label: "Comunidad Valenciana" },
  { code: "ES-CE", label: "Ceuta" },
  { code: "ES-ML", label: "Melilla" },
]

export interface SpanishHoliday {
  date: string // YYYY-MM-DD
  name: string
  type: "national" | "regional" | "local"
}

export const MAX_LOCAL_HOLIDAYS = 2

/**
 * Descarga los festivos de España desde date.nager.at (gratis, sin API key),
 * filtra los nacionales + los de la comunidad indicada y los guarda en la tabla holidays.
 * Los festivos "local" añadidos a mano se conservan.
 *
 * Nota: Nager v3 NO soporta /ES-AN (devuelve 404). El endpoint /ES ya devuelve
 * los festivos regionales de todas las comunidades con el campo counties (ej: ["ES-AN"]).
 */
export async function syncHolidaysFromNager(companyId: string, regionCode: string, year: number): Promise<number> {
  const response = await fetch(`https://date.nager.at/api/v3/PublicHolidays/${year}/ES`)
  if (!response.ok) {
    throw new Error(`Nager.Date respondió ${response.status}`)
  }
  const data: { date: string; localName: string; name: string; global: boolean; counties?: string[] | null }[] =
    await response.json()

  // Nacionales (global) + regionales de la comunidad seleccionada
  const relevant = data.filter((h) => h.global || (h.counties || []).includes(regionCode))

  const supabase = createClient()

  // Borrar los automáticos del año (conserva los locales)
  await supabase
    .from("holidays")
    .delete()
    .eq("company_id", companyId)
    .in("type", ["national", "regional"])
    .gte("date", `${year}-01-01`)
    .lte("date", `${year}-12-31`)

  const seen = new Set<string>()
  const rows = relevant
    .map((h) => ({
      company_id: companyId,
      date: h.date,
      name: h.localName || h.name || "Festivo",
      type: (h.global ? "national" : "regional") as "national" | "regional",
    }))
    .filter((r) => {
      const key = `${r.date}|${r.type}`
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })

  if (rows.length === 0) return 0

  const { error } = await supabase.from("holidays").insert(rows)
  if (error) throw error
  return rows.length
}

export async function getCompanyHolidays(companyId: string, year: number): Promise<SpanishHoliday[]> {
  const supabase = createClient()
  const { data, error } = await supabase
    .from("holidays")
    .select("date, name, type")
    .eq("company_id", companyId)
    .gte("date", `${year}-01-01`)
    .lte("date", `${year}-12-31`)
    .order("date")
  if (error) throw error
  return (data || []) as SpanishHoliday[]
}

export async function getCompanyRegion(companyId: string): Promise<string | null> {
  const supabase = createClient()
  const { data } = await supabase.from("companies").select("holidays_region").eq("id", companyId).single()
  return data?.holidays_region || null
}

export async function setCompanyRegion(companyId: string, regionCode: string): Promise<void> {
  const supabase = createClient()
  const { error } = await supabase.from("companies").update({ holidays_region: regionCode }).eq("id", companyId)
  if (error) throw error
}

export async function countLocalHolidays(companyId: string, year: number): Promise<number> {
  const supabase = createClient()
  const { count } = await supabase
    .from("holidays")
    .select("id", { count: "exact", head: true })
    .eq("company_id", companyId)
    .eq("type", "local")
    .gte("date", `${year}-01-01`)
    .lte("date", `${year}-12-31`)
  return count || 0
}

export async function addLocalHoliday(companyId: string, date: string, name: string): Promise<void> {
  const year = Number(date.split("-")[0])
  const count = await countLocalHolidays(companyId, year)
  if (count >= MAX_LOCAL_HOLIDAYS) {
    throw new Error(`Máximo ${MAX_LOCAL_HOLIDAYS} festivos locales por año`)
  }
  const supabase = createClient()
  const { error } = await supabase.from("holidays").insert({
    company_id: companyId,
    date,
    name: name.trim() || "Festivo local",
    type: "local",
  })
  if (error) throw error
}

export async function deleteHoliday(companyId: string, date: string, type: string): Promise<void> {
  const supabase = createClient()
  const { error } = await supabase
    .from("holidays")
    .delete()
    .eq("company_id", companyId)
    .eq("date", date)
    .eq("type", type)
  if (error) throw error
}

