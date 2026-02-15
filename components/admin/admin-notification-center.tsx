"use client"

import { useEffect, useMemo, useState } from "react"
import { Bell, BellOff, Clock } from "lucide-react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Badge } from "@/components/ui/badge"
import { useCompany } from "@/lib/company-context"
import { Capacitor } from "@capacitor/core"
import { FCMNativeInitializer } from "@/components/fcm-native-initializer"
import { FCMTokenManager } from "@/components/fcm-token-manager"
import {
  AdminNotificationHistoryItem,
  AdminNotificationSettings,
  AdminNotificationType,
  loadAdminNotificationHistory,
  loadAdminNotificationSettings,
  saveAdminNotificationSettings,
  clearAdminNotificationHistory,
} from "@/lib/admin-notification-storage"

const TYPE_LABELS: Record<AdminNotificationType, string> = {
  clock_in: "Fichaje Entrada",
  clock_out: "Fichaje Salida",
  correction: "Correcciones",
}

interface AdminNotificationCenterProps {
  userId: string
}

export function AdminNotificationCenter({ userId }: AdminNotificationCenterProps) {
  const { selectedCompanyId } = useCompany()
  const [history, setHistory] = useState<AdminNotificationHistoryItem[]>([])
  const [settings, setSettings] = useState<AdminNotificationSettings | null>(null)

  const isReady = Boolean(selectedCompanyId && settings)

  useEffect(() => {
    if (!selectedCompanyId) return
    setSettings(loadAdminNotificationSettings(selectedCompanyId, userId))
    setHistory(loadAdminNotificationHistory(selectedCompanyId, userId))

    const refreshHistory = () => {
      if (!selectedCompanyId) return
      setHistory(loadAdminNotificationHistory(selectedCompanyId, userId))
    }
    const refreshSettings = () => {
      if (!selectedCompanyId) return
      setSettings(loadAdminNotificationSettings(selectedCompanyId, userId))
    }

    window.addEventListener("admin-notification-history-updated", refreshHistory)
    window.addEventListener("admin-notification-settings-updated", refreshSettings)
    return () => {
      window.removeEventListener("admin-notification-history-updated", refreshHistory)
      window.removeEventListener("admin-notification-settings-updated", refreshSettings)
    }
  }, [selectedCompanyId, userId])

  const toggleSetting = (key: keyof AdminNotificationSettings, value: boolean) => {
    if (!selectedCompanyId || !settings) return
    const next = { ...settings, [key]: value }
    setSettings(next)
    saveAdminNotificationSettings(selectedCompanyId, userId, next)
  }

  const toggleType = (type: AdminNotificationType, value: boolean) => {
    if (!selectedCompanyId || !settings) return
    const next = { ...settings, types: { ...settings.types, [type]: value } }
    setSettings(next)
    saveAdminNotificationSettings(selectedCompanyId, userId, next)
  }

  const toggleChannel = (channel: keyof AdminNotificationSettings["channels"], value: boolean) => {
    if (!selectedCompanyId || !settings) return
    const next = { ...settings, channels: { ...settings.channels, [channel]: value } }
    setSettings(next)
    saveAdminNotificationSettings(selectedCompanyId, userId, next)
  }

  const handleClearHistory = () => {
    if (!selectedCompanyId) return
    clearAdminNotificationHistory(selectedCompanyId, userId)
    setHistory([])
  }

  const latestCount = useMemo(() => history.length, [history])

  return (
    <div className="space-y-4">
      {Capacitor.isNativePlatform() ? <FCMNativeInitializer mode="full" /> : <FCMTokenManager />}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            {settings?.enabled ? <Bell className="h-5 w-5 text-green-600" /> : <BellOff className="h-5 w-5" />}
            Panel de Avisos
          </CardTitle>
          <CardDescription>Configura qué avisos recibir y revisa el historial</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="font-medium">Notificaciones activas</div>
              <p className="text-sm text-muted-foreground">Activa o pausa todos los avisos</p>
            </div>
            <Switch checked={Boolean(settings?.enabled)} onCheckedChange={(v) => toggleSetting("enabled", v)} />
          </div>

          <div className="grid gap-3 md:grid-cols-3">
            {Object.entries(TYPE_LABELS).map(([type, label]) => (
              <div key={type} className="flex items-center justify-between rounded-lg border p-3">
                <div className="text-sm font-medium">{label}</div>
                <Switch
                  checked={Boolean(settings?.types[type as AdminNotificationType])}
                  onCheckedChange={(v) => toggleType(type as AdminNotificationType, v)}
                  disabled={!settings?.enabled}
                />
              </div>
            ))}
          </div>

          <div className="grid gap-3 md:grid-cols-4">
            <div className="flex items-center justify-between rounded-lg border p-3">
              <div className="text-sm font-medium">Toast</div>
              <Switch
                checked={Boolean(settings?.channels.toast)}
                onCheckedChange={(v) => toggleChannel("toast", v)}
                disabled={!settings?.enabled}
              />
            </div>
            <div className="flex items-center justify-between rounded-lg border p-3">
              <div className="text-sm font-medium">Sonido</div>
              <Switch
                checked={Boolean(settings?.channels.sound)}
                onCheckedChange={(v) => toggleChannel("sound", v)}
                disabled={!settings?.enabled}
              />
            </div>
            <div className="flex items-center justify-between rounded-lg border p-3">
              <div className="text-sm font-medium">Vibración</div>
              <Switch
                checked={Boolean(settings?.channels.vibrate)}
                onCheckedChange={(v) => toggleChannel("vibrate", v)}
                disabled={!settings?.enabled}
              />
            </div>
            <div className="flex items-center justify-between rounded-lg border p-3">
              <div className="text-sm font-medium">Notificación nativa</div>
              <Switch
                checked={Boolean(settings?.channels.native)}
                onCheckedChange={(v) => toggleChannel("native", v)}
                disabled={!settings?.enabled}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-muted-foreground" />
              Historial de avisos
              <Badge variant="secondary">{latestCount}</Badge>
            </CardTitle>
            <CardDescription>Últimos avisos recibidos en este dispositivo</CardDescription>
          </div>
          <Button variant="outline" size="sm" onClick={handleClearHistory} disabled={!isReady || history.length === 0}>
            Limpiar
          </Button>
        </CardHeader>
        <CardContent>
          {history.length === 0 ? (
            <div className="text-sm text-muted-foreground">No hay avisos todavía.</div>
          ) : (
            <ScrollArea className="h-[320px] pr-4">
              <div className="space-y-2">
                {history.map((item) => (
                  <div key={item.id} className="rounded-lg border p-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="font-medium text-sm">{item.title}</div>
                      <Badge variant="outline">{TYPE_LABELS[item.type]}</Badge>
                    </div>
                    <div className="mt-1 text-sm text-muted-foreground">{item.body}</div>
                    <div className="mt-2 text-xs text-muted-foreground">
                      {new Date(item.createdAt).toLocaleString("es-ES")}
                    </div>
                  </div>
                ))}
              </div>
            </ScrollArea>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

