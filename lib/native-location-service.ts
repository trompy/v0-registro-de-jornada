import { registerPlugin } from "@capacitor/core"

export interface LocationServicePlugin {
  startService(): Promise<void>
  stopService(): Promise<void>
  configureService(options: {
    userId: string
    companyId: string
    supabaseUrl: string
    supabaseKey: string
  }): Promise<void>
  setAutoClockEnabled(options: { enabled: boolean }): Promise<void>
  setWorkCenter(options: { latitude: number; longitude: number; radius: number }): Promise<void>
  getLocation(): Promise<{
    latitude: number
    longitude: number
    accuracy: number
    timestamp: number
  }>
  isAtWorkCenter(): Promise<{ isAtWorkCenter: boolean }>
}

const LocationService = registerPlugin<LocationServicePlugin>("LocationServicePlugin")

export default LocationService
