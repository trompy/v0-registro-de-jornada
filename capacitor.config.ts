import type { CapacitorConfig } from "@capacitor/cli"

const config: CapacitorConfig = {
  appId: "com.baadudox.registrojornada",
  appName: "Registro de Jornada",
  webDir: "out",
  server: {
    androidScheme: "https",
    hostname: "app",
    iosScheme: "capacitor",
    allowNavigation: ["https://unpkg.com", "https://*.tile.openstreetmap.org", "https://nominatim.openstreetmap.org"],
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
