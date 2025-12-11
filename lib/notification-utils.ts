// Reproducir sonido de notificación
function playNotificationSound() {
  try {
    // Crear un tono simple usando Web Audio API
    const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)()
    const oscillator = audioContext.createOscillator()
    const gainNode = audioContext.createGain()

    oscillator.connect(gainNode)
    gainNode.connect(audioContext.destination)

    // Configurar tono agradable
    oscillator.frequency.value = 800 // Frecuencia en Hz
    oscillator.type = "sine"

    // Fade in/out para evitar clicks
    gainNode.gain.setValueAtTime(0, audioContext.currentTime)
    gainNode.gain.linearRampToValueAtTime(0.3, audioContext.currentTime + 0.1)
    gainNode.gain.linearRampToValueAtTime(0, audioContext.currentTime + 0.4)

    oscillator.start(audioContext.currentTime)
    oscillator.stop(audioContext.currentTime + 0.4)

    console.log("[v0] Sonido de notificación reproducido")
  } catch (error) {
    console.log("[v0] No se pudo reproducir sonido:", error)
  }
}

// Vibrar dispositivo
function vibrateDevice() {
  try {
    if ("vibrate" in navigator) {
      // Patrón más distintivo: vibrar 300ms, pausa 200ms, vibrar 300ms, pausa 200ms, vibrar 300ms
      navigator.vibrate([300, 200, 300, 200, 300])
      console.log("[v0] Vibración activada con patrón distintivo")
    }
  } catch (error) {
    console.log("[v0] No se pudo vibrar:", error)
  }
}

async function showNativeNotification(title: string, body: string) {
  try {
    const { LocalNotifications } = await import("@capacitor/local-notifications")

    const permission = await LocalNotifications.checkPermissions()
    if (permission.display !== "granted") {
      const request = await LocalNotifications.requestPermissions()
      if (request.display !== "granted") {
        console.log("[v0] Permisos de notificación denegados")
        return false
      }
    }

    await LocalNotifications.schedule({
      notifications: [
        {
          title,
          body,
          id: Date.now(),
          schedule: { at: new Date(Date.now() + 100) },
          sound: "default",
          smallIcon: "ic_stat_icon_config_sample",
          iconColor: "#488AFF",
          extra: {
            type: "clock_notification",
            vibrate: true,
          },
        },
      ],
    })

    console.log("[v0] Notificación nativa mostrada con vibración")
    return true
  } catch (error) {
    console.log("[v0] Notificaciones nativas no disponibles, usando fallback:", error)
    return false
  }
}

import { toast } from "sonner"

// Mostrar toast en pantalla cuando la app está abierta
function showInAppToast(title: string, body: string, type: "success" | "info" = "success") {
  try {
    if (type === "success") {
      toast.success(title, {
        description: body,
        duration: 5000,
        position: "top-center",
      })
    } else {
      toast.info(title, {
        description: body,
        duration: 5000,
        position: "top-center",
      })
    }
    console.log("[v0] Toast en pantalla mostrado")
  } catch (error) {
    console.log("[v0] Error al mostrar toast:", error)
  }
}

// Mostrar notificación completa con sonido y vibración
export async function showClockNotification(title: string, body: string, options?: { silent?: boolean }) {
  console.log("[v0] Mostrando notificación:", title, body)

  // Mostrar toast en pantalla si la app está abierta
  if (document.visibilityState === "visible") {
    showInAppToast(title, body, "success")
  }

  // Intentar notificación nativa
  const nativeShown = await showNativeNotification(title, body)

  // Reproducir sonido y vibrar (a menos que sea silenciosa)
  if (!options?.silent) {
    playNotificationSound()
    vibrateDevice()
  }

  if (!nativeShown && "Notification" in window) {
    if (Notification.permission === "granted") {
      try {
        const notification = new Notification(title, {
          body,
          icon: "/icon.png",
          badge: "/icon.png",
          vibrate: [200, 100, 200],
          requireInteraction: false,
          silent: options?.silent || false,
        })

        // Auto-cerrar después de 5 segundos
        setTimeout(() => {
          notification.close()
        }, 5000)

        console.log("[v0] Notificación visual del navegador mostrada")
      } catch (error) {
        console.log("[v0] Error al mostrar notificación visual:", error)
      }
    } else if (Notification.permission === "default") {
      // Solicitar permisos si aún no se han solicitado
      try {
        const permission = await Notification.requestPermission()
        if (permission === "granted") {
          // Intentar mostrar la notificación de nuevo
          showClockNotification(title, body, options)
        }
      } catch (error) {
        console.log("[v0] Error al solicitar permisos de notificación:", error)
      }
    }
  }
}

// Solicitar permisos de notificación al inicio
export async function requestNotificationPermission(): Promise<boolean> {
  if (!("Notification" in window)) {
    console.log("[v0] Las notificaciones no están soportadas en este navegador")
    return false
  }

  if (Notification.permission === "granted") {
    return true
  }

  if (Notification.permission === "default") {
    try {
      const permission = await Notification.requestPermission()
      return permission === "granted"
    } catch (error) {
      console.log("[v0] Error al solicitar permisos de notificación:", error)
      return false
    }
  }

  return false
}
