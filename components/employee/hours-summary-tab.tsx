"use client"

import { useEffect, useState } from "react"
import { createClient } from "@/lib/supabase/client"
import { Clock, Calendar, TrendingUp, Zap, RefreshCw } from "lucide-react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"

interface HoursSummaryTabProps {
  userId: string
  companyId: string
}

interface HoursSummary {
  dailyHours: number
  weeklyHours: number
  annualHours: number
  overtimeHours: number
  nightHours: number
}

export function HoursSummaryTab({ userId, companyId }: HoursSummaryTabProps) {
  const [loading, setLoading] = useState(true)
  const [summary, setSummary] = useState<HoursSummary>({
    dailyHours: 0,
    weeklyHours: 0,
    annualHours: 0,
    overtimeHours: 0,
    nightHours: 0,
  })
  const supabase = createClient()

  const calculateHours = (records: any[]): number => {
    return records.reduce((total, record) => {
      let hours = 0

      // Calcular horas de la primera parte del turno
      if (record.clock_in_time && record.clock_out_time) {
        const clockIn = new Date(record.clock_in_time)
        const clockOut = new Date(record.clock_out_time)
        hours += (clockOut.getTime() - clockIn.getTime()) / (1000 * 60 * 60)
      }

      // Calcular horas de la segunda parte del turno (turno partido)
      if (record.afternoon_clock_in_time && record.afternoon_clock_out_time) {
        const afternoonIn = new Date(record.afternoon_clock_in_time)
        const afternoonOut = new Date(record.afternoon_clock_out_time)
        hours += (afternoonOut.getTime() - afternoonIn.getTime()) / (1000 * 60 * 60)
      }

      return total + hours
    }, 0)
  }

  const loadHoursSummary = async () => {
    try {
      setLoading(true)

      // Fechas de referencia
      const now = new Date()
      const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate())

      // Inicio de la semana (lunes)
      const dayOfWeek = now.getDay()
      const daysToMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1
      const weekStart = new Date(todayStart)
      weekStart.setDate(todayStart.getDate() - daysToMonday)

      // Inicio del año
      const yearStart = new Date(now.getFullYear(), 0, 1)

      // Obtener registros del día
      const { data: dailyRecords } = await supabase
        .from("time_records")
        .select("*")
        .eq("user_id", userId)
        .eq("company_id", companyId)
        .gte("clock_in_time", todayStart.toISOString())
        .not("clock_out_time", "is", null)

      // Obtener registros de la semana
      const { data: weeklyRecords } = await supabase
        .from("time_records")
        .select("*")
        .eq("user_id", userId)
        .eq("company_id", companyId)
        .gte("clock_in_time", weekStart.toISOString())
        .not("clock_out_time", "is", null)

      // Obtener registros del año
      const { data: annualRecords } = await supabase
        .from("time_records")
        .select("*")
        .eq("user_id", userId)
        .eq("company_id", companyId)
        .gte("clock_in_time", yearStart.toISOString())
        .not("clock_out_time", "is", null)

      // Calcular horas diarias
      const dailyHours = calculateHours(dailyRecords || [])

      // Calcular horas semanales
      const weeklyHours = calculateHours(weeklyRecords || [])

      // Calcular horas anuales
      const annualHours = calculateHours(annualRecords || [])

      // Calcular horas extras (hours_type = 'extraordinary')
      const overtimeRecords = (annualRecords || []).filter((r) => r.hours_type === "extraordinary")
      const overtimeHours = calculateHours(overtimeRecords)

      // Calcular horas nocturnas (hours_type = 'night')
      const nightRecords = (annualRecords || []).filter((r) => r.hours_type === "night")
      const nightHours = calculateHours(nightRecords)

      setSummary({
        dailyHours,
        weeklyHours,
        annualHours,
        overtimeHours,
        nightHours,
      })
    } catch (error) {
      console.error("[v0] Error loading hours summary:", error)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (userId && companyId) {
      loadHoursSummary()
    }
  }, [userId, companyId])

  const formatHours = (hours: number): string => {
    const h = Math.floor(hours)
    const m = Math.round((hours - h) * 60)
    return `${h}h ${m}m`
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center p-12">
        <RefreshCw className="h-8 w-8 animate-spin text-blue-600" />
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* Resumen del día */}
      <Card className="bg-gradient-to-br from-blue-50 to-cyan-50 border-blue-200">
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-600">
              <Clock className="h-5 w-5 text-white" />
            </div>
            <div>
              <CardTitle className="text-lg">Hoy</CardTitle>
              <CardDescription>Horas trabajadas hoy</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="text-3xl font-bold text-blue-600">{formatHours(summary.dailyHours)}</div>
        </CardContent>
      </Card>

      {/* Resumen semanal */}
      <Card className="bg-gradient-to-br from-green-50 to-emerald-50 border-green-200">
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-green-600">
              <Calendar className="h-5 w-5 text-white" />
            </div>
            <div>
              <CardTitle className="text-lg">Esta Semana</CardTitle>
              <CardDescription>Horas acumuladas esta semana</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="text-3xl font-bold text-green-600">{formatHours(summary.weeklyHours)}</div>
        </CardContent>
      </Card>

      {/* Resumen anual */}
      <Card className="bg-gradient-to-br from-purple-50 to-pink-50 border-purple-200">
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-purple-600">
              <TrendingUp className="h-5 w-5 text-white" />
            </div>
            <div>
              <CardTitle className="text-lg">Este Año</CardTitle>
              <CardDescription>Total de horas en {new Date().getFullYear()}</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="text-3xl font-bold text-purple-600">{formatHours(summary.annualHours)}</div>
        </CardContent>
      </Card>

      {/* Horas extras y nocturnas */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Card className="bg-gradient-to-br from-orange-50 to-amber-50 border-orange-200">
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-orange-600">
                <Zap className="h-4 w-4 text-white" />
              </div>
              <div>
                <CardTitle className="text-base">Horas Extras</CardTitle>
                <CardDescription className="text-xs">Acumuladas este año</CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-orange-600">{formatHours(summary.overtimeHours)}</div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-indigo-50 to-blue-50 border-indigo-200">
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600">
                <Clock className="h-4 w-4 text-white" />
              </div>
              <div>
                <CardTitle className="text-base">Horas Nocturnas</CardTitle>
                <CardDescription className="text-xs">Acumuladas este año</CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-indigo-600">{formatHours(summary.nightHours)}</div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
