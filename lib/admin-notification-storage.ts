export type AdminNotificationType = "clock_in" | "clock_out" | "correction"

export type AdminNotificationChannel = "toast" | "sound" | "vibrate" | "native"

export interface AdminNotificationSettings {
  enabled: boolean
  types: Record<AdminNotificationType, boolean>
  channels: Record<AdminNotificationChannel, boolean>
}

export interface AdminNotificationHistoryItem {
  id: string
  type: AdminNotificationType
  title: string
  body: string
  createdAt: string
}

const DEFAULT_SETTINGS: AdminNotificationSettings = {
  enabled: true,
  types: {
    clock_in: true,
    clock_out: true,
    correction: true,
  },
  channels: {
    toast: true,
    sound: true,
    vibrate: true,
    native: true,
  },
}

function getSettingsKey(companyId: string, userId: string) {
  return `admin_notification_settings_${companyId}_${userId}`
}

function getHistoryKey(companyId: string, userId: string) {
  return `admin_notification_history_${companyId}_${userId}`
}

function safeParse<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback
  try {
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

export function loadAdminNotificationSettings(companyId: string, userId: string): AdminNotificationSettings {
  if (typeof window === "undefined") return DEFAULT_SETTINGS
  const raw = window.localStorage.getItem(getSettingsKey(companyId, userId))
  return { ...DEFAULT_SETTINGS, ...safeParse(raw, DEFAULT_SETTINGS) }
}

export function saveAdminNotificationSettings(
  companyId: string,
  userId: string,
  settings: AdminNotificationSettings,
) {
  if (typeof window === "undefined") return
  window.localStorage.setItem(getSettingsKey(companyId, userId), JSON.stringify(settings))
  window.dispatchEvent(new CustomEvent("admin-notification-settings-updated"))
}

export function loadAdminNotificationHistory(companyId: string, userId: string): AdminNotificationHistoryItem[] {
  if (typeof window === "undefined") return []
  const raw = window.localStorage.getItem(getHistoryKey(companyId, userId))
  return safeParse(raw, [])
}

export function appendAdminNotificationHistory(
  companyId: string,
  userId: string,
  item: AdminNotificationHistoryItem,
) {
  if (typeof window === "undefined") return
  const history = loadAdminNotificationHistory(companyId, userId)
  const next = [item, ...history].slice(0, 200)
  window.localStorage.setItem(getHistoryKey(companyId, userId), JSON.stringify(next))
  window.dispatchEvent(new CustomEvent("admin-notification-history-updated"))
}

export function clearAdminNotificationHistory(companyId: string, userId: string) {
  if (typeof window === "undefined") return
  window.localStorage.setItem(getHistoryKey(companyId, userId), JSON.stringify([]))
  window.dispatchEvent(new CustomEvent("admin-notification-history-updated"))
}

