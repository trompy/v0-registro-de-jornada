import type { CapacitorConfig } from "@capacitor/cli"

const config: CapacitorConfig = {
  appId: "com.baadudox.registrojornada",
  appName: "Registro de Jornada",
  webDir: "out",
  server: {
    // Sin configuración de server para que cargue desde assets locales
    // androidScheme: "https", // Comentado - usa el esquema por defecto
    // hostname: "app", // Comentado para producción - carga desde assets locales
    iosScheme: "capacitor",
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 2000,
      backgroundColor: "#ffffff",
      showSpinner: false,
    },
    PushNotifications: {
      presentationOptions: ["badge", "sound", "alert"],
    },
    Geolocation: {
      permissions: {
        location: "always",
      },
    },
    BackgroundGeolocation: {
      // Configuración para Android
      android: {
        // Mantener el servicio activo incluso cuando la app se cierra
        stopOnTerminate: false,
        // Iniciar automáticamente al encender el dispositivo
        startOnBoot: true,
        // Usar servicio en primer plano (foreground service)
        enableHeadless: true,
        // Configuración de notificación persistente
        notification: {
          title: "Fichaje Automático Activo",
          text: "Rastreando ubicación para fichaje automático",
          color: "#4CAF50",
          channelName: "Fichaje Automático",
          priority: 2, // PRIORITY_HIGH
        },
      },
    },
  },
  android: {
    allowMixedContent: true,
    captureInput: true,
    webContentsDebuggingEnabled: true,
  },
}

export default config
