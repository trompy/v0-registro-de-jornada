"use client"

import { useEffect, useState } from "react"

export default function DiagnosticoPage() {
  const [logs, setLogs] = useState<string[]>([])

  const addLog = (message: string) => {
    console.log("[DIAGNOSTICO]", message)
    setLogs((prev) => [...prev, `${new Date().toLocaleTimeString()}: ${message}`])
  }

  useEffect(() => {
    addLog("Página de diagnóstico cargada")

    // Verificar Capacitor
    if (typeof window !== "undefined") {
      addLog("Window está disponible")

      // @ts-ignore
      if (window.Capacitor) {
        addLog("Capacitor está disponible")
        // @ts-ignore
        addLog(`Platform: ${window.Capacitor.getPlatform()}`)
      } else {
        addLog("ERROR: Capacitor NO está disponible")
      }
    }

    // Verificar variables de entorno
    addLog(`SUPABASE_URL: ${process.env.NEXT_PUBLIC_SUPABASE_URL ? "Disponible" : "NO disponible"}`)
    addLog(`SUPABASE_ANON_KEY: ${process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ? "Disponible" : "NO disponible"}`)

    // Verificar Firebase
    addLog(`FIREBASE_API_KEY: ${process.env.NEXT_PUBLIC_FIREBASE_API_KEY ? "Disponible" : "NO disponible"}`)

    // Test de red
    addLog("Iniciando test de red...")
    fetch("https://www.google.com", { mode: "no-cors" })
      .then(() => addLog("Test de red: OK"))
      .catch((err) => addLog(`Test de red: ERROR - ${err.message}`))
  }, [])

  return (
    <div style={{ padding: "20px", fontFamily: "monospace", fontSize: "12px" }}>
      <h1 style={{ color: "green" }}>Diagnóstico de la App</h1>
      <p>Si ves esto, React está funcionando correctamente.</p>

      <div style={{ marginTop: "20px", backgroundColor: "#f0f0f0", padding: "10px", borderRadius: "5px" }}>
        <h2>Logs:</h2>
        {logs.map((log, index) => (
          <div key={index} style={{ marginBottom: "5px", borderBottom: "1px solid #ccc", paddingBottom: "5px" }}>
            {log}
          </div>
        ))}
      </div>
    </div>
  )
}
