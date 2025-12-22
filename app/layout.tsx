import type React from "react"
import type { Metadata } from "next"
import { Geist, Geist_Mono } from "next/font/google"
import { Toaster } from "sonner"
import "./globals.css"
import { ConditionalCompanyProvider } from "@/components/conditional-company-provider"
import ClientAnalytics from "@/components/client-analytics"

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
  const isNative = false // Will be determined on client side

  return (
    <html lang="es">
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
      </head>
      <body className={`font-sans antialiased`}>
        <ConditionalCompanyProvider>{children}</ConditionalCompanyProvider>
        <ClientAnalytics />
        <Toaster richColors closeButton position="top-center" />
      </body>
    </html>
  )
}
