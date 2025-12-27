'use server'

export async function getVapidKey() {
  return process.env["NEXT_PUBLIC_FIREBASE_VAPID_KEY"]
}
