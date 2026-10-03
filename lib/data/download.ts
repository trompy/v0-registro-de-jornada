import { createClient } from "@/lib/supabase/client"
import { toast } from "sonner"

export async function handleDownloadMyData(userId: string) {
  try {
    const supabase = createClient()

    // Obtener todos los datos del usuario
    const { data: timeRecords } = await supabase
      .from("time_records")
      .select("*")
      .eq("user_id", userId)
      .order("clock_in_time", { ascending: false })

    const { data: consents } = await supabase.from("geolocation_consents").select("*").eq("user_id", userId)

    const { data: audits } = await supabase.from("geolocation_consent_audit").select("*").eq("user_id", userId)

    const { data: profile } = await supabase.from("profiles").select("*").eq("id", userId).single()

    // Crear el objeto con todos los datos
    const myData = {
      exported_at: new Date().toISOString(),
      user_id: userId,
      profile: profile,
      time_records: timeRecords,
      geolocation_consents: consents,
      consent_audit: audits,
      data_summary: {
        total_time_records: timeRecords?.length || 0,
        total_consents: consents?.length || 0,
        total_audit_logs: audits?.length || 0,
      },
    }

    // Crear y descargar el archivo JSON
    const blob = new Blob([JSON.stringify(myData, null, 2)], { type: "application/json" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `mis-datos-${new Date().toISOString().split("T")[0]}.json`
    a.click()
    URL.revokeObjectURL(url)

    toast.success("Datos descargados correctamente", {
      description: "Se ha descargado un archivo JSON con todos tus datos",
    })

    return true
  } catch (error) {
    console.error("Error descargando datos:", error)
    toast.error("Error al descargar tus datos")
    return false
  }
}
