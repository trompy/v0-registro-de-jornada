"use client"

import { useEffect, useState } from "react"
import { createClient } from "../lib/supabase/client"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "./ui/alert-dialog"
import { useRouter } from "next/navigation"

export function SessionManager() {
  const [showDuplicateDialog, setShowDuplicateDialog] = useState(false)
  const [existingSessionId, setExistingSessionId] = useState<string | null>(null)
  const [currentSessionToken, setCurrentSessionToken] = useState<string | null>(null)
  const router = useRouter()

  useEffect(() => {
    const supabase = createClient()
    let heartbeatInterval: NodeJS.Timeout

    const initSession = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) return

      const thirtyMinutesAgo = new Date(Date.now() - 30 * 60 * 1000).toISOString()
      await supabase
        .from("user_sessions")
        .update({ is_active: false })
        .eq("user_id", user.id)
        .eq("is_active", true)
        .lt("last_activity", thirtyMinutesAgo)

      // Generate unique session token
      const sessionToken = `${user.id}-${Date.now()}-${Math.random().toString(36).substring(7)}`
      setCurrentSessionToken(sessionToken)

      const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString()
      const { data: existingSessions } = await supabase
        .from("user_sessions")
        .select("id, session_token, created_at, last_activity")
        .eq("user_id", user.id)
        .eq("is_active", true)
        .gte("last_activity", fiveMinutesAgo)
        .order("created_at", { ascending: false })

      if (existingSessions && existingSessions.length > 0) {
        // Found existing RECENT active session
        console.log("[v0] Sesión duplicada detectada:", existingSessions[0])
        setExistingSessionId(existingSessions[0].id)
        setShowDuplicateDialog(true)
        return
      }

      // Create new session
      await supabase.from("user_sessions").insert({
        user_id: user.id,
        session_token: sessionToken,
        device_info: navigator.userAgent,
        is_active: true,
      })

      console.log("[v0] Nueva sesión creada:", sessionToken)

      heartbeatInterval = setInterval(async () => {
        await supabase
          .from("user_sessions")
          .update({ last_activity: new Date().toISOString() })
          .eq("session_token", sessionToken)
          .eq("is_active", true)
      }, 60000) // 60 segundos
    }

    initSession()

    if (typeof window !== "undefined") {
      ;(window as any).__updateSessionActivity = async () => {
        if (currentSessionToken) {
          const supabase = createClient()
          await supabase
            .from("user_sessions")
            .update({ last_activity: new Date().toISOString() })
            .eq("session_token", currentSessionToken)
            .eq("is_active", true)
        }
      }
    }

    // Cleanup on unmount
    return () => {
      if (heartbeatInterval) clearInterval(heartbeatInterval)
      if (currentSessionToken) {
        // Mark session as inactive
        supabase
          .from("user_sessions")
          .update({ is_active: false })
          .eq("session_token", currentSessionToken)
          .then(() => {
            console.log("[v0] Sesión cerrada:", currentSessionToken)
          })
      }
      if (typeof window !== "undefined") {
        delete (window as any).__updateSessionActivity
      }
    }
  }, [])

  const handleCloseOldSession = async () => {
    const supabase = createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) return

    // Close the old session
    if (existingSessionId) {
      await supabase.from("user_sessions").update({ is_active: false }).eq("id", existingSessionId)
    }

    // Create new session
    const sessionToken = `${user.id}-${Date.now()}-${Math.random().toString(36).substring(7)}`
    setCurrentSessionToken(sessionToken)

    await supabase.from("user_sessions").insert({
      user_id: user.id,
      session_token: sessionToken,
      device_info: navigator.userAgent,
      is_active: true,
    })

    setShowDuplicateDialog(false)
  }

  const handleLogout = async () => {
    const supabase = createClient()
    await supabase.auth.signOut()
    router.push("/login")
  }

  return (
    <AlertDialog open={showDuplicateDialog} onOpenChange={setShowDuplicateDialog}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Sesión Activa Detectada</AlertDialogTitle>
          <AlertDialogDescription>
            Ya tienes una sesión activa en otro dispositivo o pestaña. Solo puedes tener una sesión activa a la vez.
            <br />
            <br />
            ¿Deseas cerrar la sesión anterior y continuar aquí?
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={handleLogout}>Cerrar Sesión</AlertDialogCancel>
          <AlertDialogAction onClick={handleCloseOldSession}>Cerrar Sesión Anterior</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
