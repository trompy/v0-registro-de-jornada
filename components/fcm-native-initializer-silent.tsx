"use client"

import { useEffect } from "react"
import { Capacitor } from "@capacitor/core"
import { fcmNative } from "@/lib/fcm-native"
import { createBrowserClient } from "@supabase/ssr"

/**
 * Componente silencioso que inicializa FCM automáticamente al cargar la app
 * No muestra UI, solo solicita permisos y registra el token en segundo plano
 * Se ejecuta inmediatamente cuando se monta, sin necesidad de entrar a ajustes
 */
export function FCMNativeInitializerSilent() {
  useEffect(() => {
    const initializeFCM = async () => {
      // Solo ejecutar en plataforma nativa
      if (!Capacitor.isNativePlatform()) {
        return
      }

      try {
        console.log("[v0] Inicializando FCM automáticamente...")
        
        // Inicializar listeners de FCM
        await fcmNative.initialize()
        
        // Verificar si ya tenemos permisos y registrar automáticamente
        try {
          const { PushNotifications } = await import("@capacitor/push-notifications")
          const permStatus = await PushNotifications.checkPermissions()
          
          if (permStatus.receive === 'granted') {
            console.log("[v0] Permisos ya concedidos, registrando token FCM...")
            await PushNotifications.register()
          } else {
            console.log("[v0] Permisos no concedidos aún. El usuario puede activarlos desde Ajustes.")
          }
        } catch (e) {
          console.error("[v0] Error verificando permisos:", e)
        }
      } catch (error) {
        console.error("[v0] Error inicializando FCM:", error)
      }
    }

    initializeFCM()
  }, [])

  // Escuchar cambios de auth para re-registrar el token cuando el usuario hace login
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return

    const supabase = createBrowserClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL || "https://hvprrajzvzsgmrfitmbb.supabase.co",
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imh2cHJyYWp6dnpzZ21yZml0bWJiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjEwMzYwNjUsImV4cCI6MjA3NjYxMjA2NX0.36kodYoVio8_Ki1s6GqW3357eZGf7s2KMSKRl8JDUxg"
    )

    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (event === 'SIGNED_IN' && session?.user) {
        console.log("[v0] Usuario logueado en nativo, re-registrando token FCM...")
        // Intentar guardar token pendiente si existe
        await fcmNative.retryPendingToken()
        
        try {
          const { PushNotifications } = await import("@capacitor/push-notifications")
          const permStatus = await PushNotifications.checkPermissions()
          if (permStatus.receive === 'granted') {
            await PushNotifications.register()
            console.log("[v0] Token FCM re-registrado después del login")
          }
        } catch (e) {
          console.error("[v0] Error re-registrando token después del login:", e)
        }
      }
    })

    return () => {
      subscription.unsubscribe()
    }
  }, [])

  // Este componente no renderiza nada visible
  return null
}





