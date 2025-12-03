import type React from "react"
import { FCMAutoInitializer } from "@/components/fcm-auto-initializer"

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <div>
      <FCMAutoInitializer />
      {children}
    </div>
  )
}
