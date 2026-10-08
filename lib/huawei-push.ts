import { registerPlugin } from "@capacitor/core"

/**
 * Plugin nativo de Huawei Push Kit (HMS).
 * Solo funciona en dispositivos Huawei con HMS Core.
 * Requiere android/app/src/main/assets/agconnect-services.json.
 */
export interface HuaweiPushPlugin {
  /** Obtiene el token de Push Kit (HCM). Lanza error si no está configurado. */
  getToken(): Promise<{ token: string }>
  /** Indica si el JSON de AGC está presente en la APK. */
  isConfigured(): Promise<{ configured: boolean }>
}

const HuaweiPush = registerPlugin<HuaweiPushPlugin>("HuaweiPushPlugin")

export default HuaweiPush
