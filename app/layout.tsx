import type React from "react"
import type { Metadata } from "next"
import { Geist, Geist_Mono } from "next/font/google"
import { Analytics } from "@vercel/analytics/next"
import { Toaster } from "sonner"
import "./globals.css"
import { ConditionalCompanyProvider } from "@/components/conditional-company-provider"
import { Capacitor } from "@capacitor/core"

const _geist = Geist({ subsets: ["latin"] })
const _geistMono = Geist_Mono({ subsets: ["latin"] })

export const metadata: Metadata = {
  title: "Control de Jornada",
  description: "Sistema de registro de jornada laboral",
  generator: "v0.app",
  viewport: {
    width: "device-width",
    initialScale: 1,
    maximumScale: 1,
    userScalable: false,
  },
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  const isNative = typeof window !== "undefined" && Capacitor.isNativePlatform()

  return (
    <html lang="es">
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
      </head>
      <body className={`font-sans antialiased`}>
        <ConditionalCompanyProvider>{children}</ConditionalCompanyProvider>
        {!isNative && <Analytics />}
        <Toaster richColors closeButton position="top-center" />
      </body>
    </html>
  )
}
