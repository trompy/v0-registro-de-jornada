// Configuración centralizada de Firebase
import { initializeApp, getApps, type FirebaseApp } from "firebase/app"
import { getMessaging, type Messaging, isSupported } from "firebase/messaging"

let firebaseApp: FirebaseApp | null = null
let messaging: Messaging | null = null

export const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain:
    process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || `${process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID}.firebaseapp.com`,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket:
    process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET ||
    `${process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID}.firebasestorage.app`,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
}

export function getFirebaseApp(): FirebaseApp | null {
  if (typeof window === "undefined") return null

  if (!firebaseApp && getApps().length === 0) {
    // Verificar que todas las variables estén configuradas
    if (
      firebaseConfig.apiKey &&
      firebaseConfig.authDomain &&
      firebaseConfig.projectId &&
      firebaseConfig.storageBucket &&
      firebaseConfig.messagingSenderId &&
      firebaseConfig.appId
    ) {
      try {
        firebaseApp = initializeApp(firebaseConfig)
        console.log("[FCM] Firebase inicializado correctamente")
      } catch (error) {
        console.error("[FCM] Error al inicializar Firebase:", error)
        return null
      }
    } else {
      console.warn("[FCM] Firebase no configurado - faltan variables de entorno")
      return null
    }
  } else if (getApps().length > 0) {
    firebaseApp = getApps()[0]
  }

  return firebaseApp
}

export async function getFirebaseMessaging(): Promise<Messaging | null> {
  if (typeof window === "undefined") return null

  const app = getFirebaseApp()
  if (!app) return null

  if (!messaging) {
    const supported = await isSupported()
    if (supported) {
      try {
        messaging = getMessaging(app)
        console.log("[FCM] Messaging inicializado correctamente")
      } catch (error) {
        console.error("[FCM] Error al inicializar Messaging:", error)
        return null
      }
    } else {
      console.warn("[FCM] FCM no soportado en este navegador")
      return null
    }
  }

  return messaging
}

export function isFirebaseConfigured(): boolean {
  return !!(
    firebaseConfig.apiKey &&
    firebaseConfig.authDomain &&
    firebaseConfig.projectId &&
    firebaseConfig.storageBucket &&
    firebaseConfig.messagingSenderId &&
    firebaseConfig.appId
  )
}
