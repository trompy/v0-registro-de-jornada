import { createClient } from "./supabase/client"
import { holidayTypeLabel, type HolidayType } from "./holiday-utils"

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
  type: HolidayType
}

export const MAX_LOCAL_HOLIDAYS = 2

/** Convenios colectivos más habituales. Solo una ETIQUETA: las fechas que cada
 *  convenio fija como festivo varían por provincia y por año, por eso se dan de
 *  alta a mano en el panel (sin tope) en vez de venir precargadas. */
export interface SpanishConvenio {
  code: string
  label: string
}

export const SPANISH_CONVENIOS: SpanishConvenio[] = [
  { code: "metal", label: "Metal (industria, tecnología y servicios)" },
  { code: "construccion", label: "Construcción" },
  { code: "comercio", label: "Comercio" },
  { code: "hosteleria", label: "Hostelería" },
  { code: "alimentacion", label: "Industria alimentaria" },
  { code: "transporte", label: "Transporte y logística" },
  { code: "automocion", label: "Motor y automoción" },
  { code: "quimica", label: "Industria química" },
  { code: "electricidad", label: "Electricidad y electrónica" },
  { code: "textil", label: "Textil y confección" },
  { code: "papel", label: "Papel y cartón" },
  { code: "madera", label: "Madera, mueble y corcho" },
  { code: "seguridad", label: "Seguridad privada" },
  { code: "limpieza", label: "Limpieza y desinfección" },
  { code: "sanidad", label: "Sanidad privada" },
  { code: "educacion", label: "Educación" },
  { code: "admin", label: "Administración y oficinas" },
  { code: "farmacia", label: "Farmacia" },
  { code: "cooperativas", label: "Cooperativas" },
  { code: "otro", label: "Otro / personalizado" },
]

export const CONVENIO_OTRO = "otro"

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
  const { data, error } = await supabase
    .from("companies")
    .update({ holidays_region: regionCode })
    .eq("id", companyId)
    .select("id")
  if (error) throw error
  // PostgREST no da error si RLS deja 0 filas: sin este check el guardado falla en silencio.
  if (!data || data.length === 0) throw new Error("No se pudo guardar la región (permisos de la empresa)")
}

export async function getCompanyConvenio(companyId: string): Promise<string | null> {
  const supabase = createClient()
  const { data } = await supabase.from("companies").select("convenio").eq("id", companyId).single()
  return data?.convenio || null
}

export async function setCompanyConvenio(companyId: string, convenio: string): Promise<void> {
  const supabase = createClient()
  const { data, error } = await supabase
    .from("companies")
    .update({ convenio: convenio || null })
    .eq("id", companyId)
    .select("id")
  if (error) throw error
  if (!data || data.length === 0) throw new Error("No se pudo guardar el convenio (permisos de la empresa)")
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

/** Nº de festivos de convenio dados de alta en el año (sin tope). */
export async function countConvenioHolidays(companyId: string, year: number): Promise<number> {
  const supabase = createClient()
  const { count } = await supabase
    .from("holidays")
    .select("id", { count: "exact", head: true })
    .eq("company_id", companyId)
    .eq("type", "convenio")
    .gte("date", `${year}-01-01`)
    .lte("date", `${year}-12-31`)
  return count || 0
}

/**
 * Añade un festivo de convenio. SIN límite: los días que fija cada convenio
 * colectivo los da de alta el administrador, que es quien conoce el texto.
 * La tabla tiene UNIQUE(company_id, date), así que comprobamos antes para
 * devolver un mensaje claro en vez del error 23505 de Postgres.
 */
export async function addConvenioHoliday(companyId: string, date: string, name: string): Promise<void> {
  const supabase = createClient()

  const { data: existing, error: existingError } = await supabase
    .from("holidays")
    .select("name, type")
    .eq("company_id", companyId)
    .eq("date", date)
    .maybeSingle()
  if (existingError) throw existingError
  if (existing) {
    throw new Error(
      `Ya hay un festivo el ${date}: "${existing.name}" (${holidayTypeLabel(existing.type)}). Solo puede haber uno por fecha.`,
    )
  }

  const { error } = await supabase.from("holidays").insert({
    company_id: companyId,
    date,
    name: name.trim() || "Festivo de convenio",
    type: "convenio",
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

