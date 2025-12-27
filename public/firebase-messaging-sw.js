// Service Worker para manejar notificaciones FCM en segundo plano
// Este archivo debe estar en la carpeta public para que sea accesible

importScripts("https://www.gstatic.com/firebasejs/10.7.1/firebase-app-compat.js")
importScripts("https://www.gstatic.com/firebasejs/10.7.1/firebase-messaging-compat.js")

// Declaración de la variable firebase
const firebase = self.firebase

// Configuración de Firebase (se debe reemplazar con las credenciales reales)
firebase.initializeApp({
   apiKey: "AIzaSyAtURuB4VlDAflvck7x5peLcTT9yaXs5ms",
  authDomain: "registro-jornada-f61b4.firebaseapp.com",
  projectId: "registro-jornada-f61b4",
  storageBucket: "registro-jornada-f61b4.firebasestorage.app",
  messagingSenderId: "394105544855",
  appId: "1:394105544855:web:de19b94501f7d6a17b09d2"
})

const messaging = firebase.messaging()

// Manejar notificaciones en segundo plano
messaging.onBackgroundMessage((payload) => {
  console.log("[FCM SW] Received background message:", payload)

  const notificationTitle = payload.notification?.title || "Nueva notificación"
  const notificationOptions = {
    body: payload.notification?.body || "",
    icon: "/icon-192x192.png",
    badge: "/icon-192x192.png",
    data: payload.data,
    tag: payload.data?.type || "default",
    requireInteraction: false,
  }

  self.registration.showNotification(notificationTitle, notificationOptions)
})

// Manejar clics en notificaciones
self.addEventListener("notificationclick", (event) => {
  console.log("[FCM SW] Notification clicked:", event.notification)

  event.notification.close()

  // Abrir la app cuando se hace clic en la notificación
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      // Si ya hay una ventana abierta, enfocarla
      for (const client of clientList) {
        if (client.url.includes(self.location.origin) && "focus" in client) {
          return client.focus()
        }
      }
      // Si no hay ventana abierta, abrir una nueva
      if (clients.openWindow) {
        return clients.openWindow("/")
      }
    }),
  )
})
