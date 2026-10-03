"use client"

import { useEffect, useState } from "react"
import { Analytics } from "@vercel/analytics/next"
import { Capacitor } from "@capacitor/core"

export default function ClientAnalytics() {
  const [isNative, setIsNative] = useState(false)

  useEffect(() => {
    setIsNative(Capacitor.isNativePlatform())
  }, [])

  if (isNative) {
    return null
  }

  return <Analytics />
}
