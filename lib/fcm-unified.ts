import { Capacitor } from "@capacitor/core"
import { fcmNative } from "./fcm-native"
import { requestFCMToken, saveFCMToken, removeFCMToken, onForegroundMessage } from "./fcm-utils"

/**
 * Servicio unificado para FCM que funciona en web y Android
 */
export const fcmUnified = {
  /**
   * Inicializa FCM según la plataforma
   */
  async initialize() {
    if (!Capacitor.isNativePlatform()) {
      console.log("[v0] Inicializando FCM web")
      // El FCM web se inicializa automáticamente en fcm-utils
    } else {
      console.log("[v0] FCM nativo se inicializará cuando el usuario lo solicite")
    }
  },

  /**
   * Solicita permisos y obtiene token según la plataforma
   */
  async requestPermissionAndGetToken(userId: string, companyId: string): Promise<string | null> {
    if (Capacitor.isNativePlatform()) {
      const granted = await fcmNative.requestPermission()
      if (!granted) {
        return null
      }
      // El token se guardará automáticamente en el listener de registro
      return "native-token-registered"
    } else {
      const token = await requestFCMToken()
      if (token) {
        await saveFCMToken(userId, companyId, token)
      }
      return token
    }
  },

  /**
   * Desactiva las notificaciones
   */
  async disableNotifications(token: string) {
    await removeFCMToken(token)
  },

  /**
   * Configura listener para mensajes en primer plano
   */
  onMessage(callback: (payload: any) => void) {
    if (!Capacitor.isNativePlatform()) {
      return onForegroundMessage(callback)
    } else {
      fcmNative.onNotificationReceived(callback)
      return () => {}
    }
  },

  /**
   * Verifica si es plataforma nativa
   */
  isNativePlatform(): boolean {
    return Capacitor.isNativePlatform()
  },
}
