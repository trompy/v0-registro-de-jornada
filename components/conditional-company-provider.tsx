"use client"

import { usePathname } from "next/navigation"
import { CompanyProvider } from "@/lib/company-context"
import type { ReactNode } from "react"

const PUBLIC_ROUTES = ["/login", "/signup", "/"]

export function ConditionalCompanyProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname()

  const isPublicRoute = PUBLIC_ROUTES.includes(pathname)

  if (isPublicRoute) {
    return <>{children}</>
  }

  return <CompanyProvider>{children}</CompanyProvider>
}
