# 📋 Cambios Realizados - Para Aplicar en v0

Este documento contiene todos los cambios realizados para que puedas aplicarlos en v0 y mantener sincronizadas ambas APKs (web y Android).

---

## 🔄 1. Actualización en Tiempo Real - Panel Admin

### Archivo: `app/admin/page.tsx`

#### Cambios realizados:

1. **Importar `useRef`**:
```typescript
import { useState, useEffect, useCallback, useRef } from "react"
```

2. **Agregar referencia para timeout** (después de las declaraciones de estado):
```typescript
const refreshTimeoutRef = useRef<NodeJS.Timeout | null>(null)
```

3. **Modificar `fetchData` para aceptar parámetro `skipLoading`**:
```typescript
const fetchData = useCallback(async (skipLoading = false) => {
  const supabase = createClient()
  if (!skipLoading) {
    setIsLoading(true)
  }
  // ... resto del código ...
  
  // Al final, en el finally:
  } finally {
    if (!skipLoading) {
      setIsLoading(false)
    }
  }
}, [selectedCompanyId])
```

4. **Agregar suscripción en tiempo real** (después del useEffect que llama a fetchData):
```typescript
// Suscripción en tiempo real a cambios en time_records
useEffect(() => {
  if (!selectedCompanyId || companyLoading) return

  const supabase = createClient()

  // Suscripción a cambios en time_records
  const channel = supabase
    .channel(`time_records_changes_${selectedCompanyId}`)
    .on(
      "postgres_changes",
      {
        event: "*", // INSERT, UPDATE, DELETE
        schema: "public",
        table: "time_records",
        filter: `company_id=eq.${selectedCompanyId}`,
      },
      (payload) => {
        console.log("[v0] 🔔 Cambio detectado en time_records:", payload.eventType, payload.new || payload.old)
        
        // Limpiar timeout anterior si existe (debounce)
        if (refreshTimeoutRef.current) {
          clearTimeout(refreshTimeoutRef.current)
        }
        
        // Refrescar datos cuando hay cambios (con un pequeño delay para evitar múltiples refrescos)
        // skipLoading=true para no mostrar el spinner durante actualizaciones en tiempo real
        refreshTimeoutRef.current = setTimeout(() => {
          fetchData(true)
        }, 500)
      },
    )
    .subscribe((status) => {
      console.log("[v0] Estado de suscripción en tiempo real:", status)
      if (status === "SUBSCRIBED") {
        console.log("[v0] ✅ Suscripción activa - Los cambios se actualizarán automáticamente")
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        console.error("[v0] ❌ Error en suscripción. Verifica que Realtime esté habilitado en Supabase")
      }
    })

  // Limpiar suscripción y timeout al desmontar
  return () => {
    console.log("[v0] Limpiando suscripción en tiempo real")
    if (refreshTimeoutRef.current) {
      clearTimeout(refreshTimeoutRef.current)
      refreshTimeoutRef.current = null
    }
    supabase.removeChannel(channel)
  }
}, [selectedCompanyId, companyLoading, fetchData])
```

---

## 📱 2. Permisos de Ubicación en Segundo Plano - Android

### Archivo: `android/app/src/main/AndroidManifest.xml`

#### Agregar estos permisos (dentro de `<manifest>`):

```xml
<!-- Permissions -->
<uses-permission android:name="android.permission.INTERNET" />
<uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />
<uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />
<uses-permission android:name="android.permission.ACCESS_BACKGROUND_LOCATION" />
<uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
<uses-permission android:name="android.permission.FOREGROUND_SERVICE_LOCATION" />
<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
<uses-permission android:name="android.permission.WAKE_LOCK" />
<uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
```

---

## 🔔 3. Permisos de Notificaciones Push - Android

### Archivo: `lib/permissions.ts`

#### Modificar función `requestNotificationPermission`:

```typescript
export async function requestNotificationPermission(): Promise<boolean> {
  try {
    console.log("[v0] Solicitando permisos de notificaciones...")

    if (isNativePlatform()) {
      // En Android 13+ (API 33+), usar PushNotifications para solicitar POST_NOTIFICATIONS
      if (Capacitor.getPlatform() === "android") {
        try {
          const { PushNotifications } = await import("@capacitor/push-notifications")
          
          const permission = await PushNotifications.checkPermissions()
          console.log("[v0] Estado actual de permisos de push notifications:", permission)

          if (permission.receive === "granted") {
            console.log("[v0] Permisos de notificaciones push ya concedidos")
            return true
          }

          const result = await PushNotifications.requestPermissions()
          console.log("[v0] Resultado de solicitud de push notifications:", result)
          
          if (result.receive === "granted") {
            console.log("[v0] ✅ Permisos de notificaciones push concedidos")
            return true
          } else {
            console.log("[v0] ⚠️ Permisos de notificaciones push no concedidos")
            return false
          }
        } catch (pushError) {
          console.log("[v0] Error con PushNotifications, usando LocalNotifications como fallback:", pushError)
        }
      }

      // Fallback: usar LocalNotifications (para notificaciones locales)
      const permission = await LocalNotifications.checkPermissions()
      console.log("[v0] Estado actual de permisos de notificaciones locales:", permission)

      if (permission.display === "granted") {
        console.log("[v0] Permisos de notificaciones locales ya concedidos")
        return true
      }

      const result = await LocalNotifications.requestPermissions()
      console.log("[v0] Resultado de solicitud de notificaciones locales:", result)
      return result.display === "granted"
    }

    // Fallback para web
    if (!("Notification" in window)) {
      console.log("[v0] Notificaciones no disponibles en este dispositivo")
      return false
    }

    if (Notification.permission === "granted") {
      console.log("[v0] Permiso de notificaciones ya concedido")
      return true
    }

    if (Notification.permission === "denied") {
      console.log("[v0] Permisos de notificaciones denegados")
      return false
    }

    const permission = await Notification.requestPermission()
    console.log("[v0] Resultado de solicitud de notificaciones:", permission)
    return permission === "granted"
  } catch (error) {
    console.error("[v0] Error al solicitar permisos de notificaciones:", error)
    return false
  }
}
```

#### Modificar función `requestBackgroundLocationPermission`:

```typescript
export async function requestBackgroundLocationPermission(): Promise<boolean> {
  try {
    if (!isNativePlatform()) {
      console.log("[v0] Permisos de ubicación en segundo plano no disponibles en web")
      return true
    }

    // Solo en Android
    if (Capacitor.getPlatform() !== "android") {
      console.log("[v0] Permisos de ubicación en segundo plano solo necesarios en Android")
      return true
    }

    console.log("[v0] Solicitando permisos de ubicación en segundo plano...")

    // Primero asegurarse de que tenemos permisos de primer plano
    const foregroundGranted = await requestForegroundLocationPermission()
    if (!foregroundGranted) {
      console.log("[v0] No se pueden solicitar permisos de segundo plano sin permisos de primer plano")
      return false
    }

    // Intentar usar el plugin de BackgroundGeolocation para solicitar permisos
    try {
      const BackgroundGeolocation = await import("@capacitor-community/background-geolocation")
      const permissions = await BackgroundGeolocation.BackgroundGeolocation.requestPermissions()
      console.log("[v0] Resultado de permisos de BackgroundGeolocation:", permissions)

      if (permissions && permissions.location === "granted") {
        console.log("[v0] ✅ Permisos de ubicación en segundo plano concedidos")
        return true
      } else {
        console.log("[v0] ⚠️ Permisos de ubicación en segundo plano no concedidos")
        
        // En Android 10+, mostrar diálogo y abrir configuración
        if (Capacitor.getPlatform() === "android") {
          const message = 
            "Para que el fichaje automático funcione en segundo plano, necesitas otorgar el permiso de ubicación 'Siempre'.\n\n" +
            "¿Quieres abrir la configuración de la app ahora?"
          
          if (confirm(message)) {
            try {
              // Intentar abrir la configuración de la app
              const { App } = await import("@capacitor/app")
              await App.openUrl({ url: "app-settings:" })
              console.log("[v0] Abriendo configuración de la app...")
            } catch (error) {
              console.log("[v0] No se pudo abrir configuración automáticamente")
              console.log("[v0] El usuario debe ir manualmente a:")
              console.log("[v0] Configuración > Aplicaciones > Registro de Jornada > Permisos > Ubicación")
              console.log("[v0] Y seleccionar 'Permitir todo el tiempo'")
            }
          }
        }
        
        return false
      }
    } catch (bgError) {
      console.log("[v0] Plugin BackgroundGeolocation no disponible, usando método alternativo")
      
      // Fallback: mostrar instrucciones al usuario
      console.log("[v0] Para habilitar ubicación en segundo plano:")
      console.log("[v0] 1. Ve a Configuración > Aplicaciones > Registro de Jornada")
      console.log("[v0] 2. Toca en 'Permisos'")
      console.log("[v0] 3. Toca en 'Ubicación'")
      console.log("[v0] 4. Selecciona 'Permitir todo el tiempo'")
      
      return false
    }
  } catch (error) {
    console.error("[v0] Error al solicitar permisos de ubicación en segundo plano:", error)
    return false
  }
}
```

#### Agregar import al inicio del archivo:

```typescript
import { Geolocation } from "@capacitor/geolocation"
import { LocalNotifications } from "@capacitor/local-notifications"
import { Capacitor } from "@capacitor/core"
import { App } from "@capacitor/app"
```

---

## ✅ Resumen de Cambios

1. **Panel Admin**: Actualización en tiempo real cuando alguien ficha
2. **Android Manifest**: Permisos de ubicación en segundo plano agregados
3. **Permisos**: Mejoras en solicitud de permisos de notificaciones y ubicación

---

## 🔧 Configuración Adicional Requerida en Supabase

Para que la actualización en tiempo real funcione, ejecuta en Supabase SQL Editor:

```sql
ALTER PUBLICATION supabase_realtime ADD TABLE time_records;
```

---

## 📝 Notas

- Todos estos cambios son compatibles con web y Android
- Los cambios en `lib/permissions.ts` funcionan tanto en web como en Android
- La suscripción en tiempo real funciona en ambas plataformas
- Los permisos de Android solo se aplican cuando se compila la APK

