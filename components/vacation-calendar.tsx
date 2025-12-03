"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { ChevronLeft, ChevronRight, Calendar, Sun, Sparkles } from "lucide-react"
import { cn } from "@/lib/utils"
import { createClient } from "@/lib/supabase/client"
import type { JSX } from "react/jsx-runtime"

interface VacationDay {
  date: string
  status: "available" | "pending" | "approved" | "rejected" | "selected" | "weekend" | "past" | "holiday"
  requestId?: string
}

interface VacationCalendarProps {
  vacationRequests: any[]
  selectedDates?: string[]
  onDateSelect?: (dates: string[]) => void
  readOnly?: boolean
  companyId?: string
}

export function VacationCalendar({
  vacationRequests,
  selectedDates = [],
  onDateSelect,
  readOnly = false,
  companyId,
}: VacationCalendarProps) {
  const [currentDate, setCurrentDate] = useState(new Date())
  const [selectedRange, setSelectedRange] = useState<string[]>(selectedDates)
  const [hoveredDate, setHoveredDate] = useState<string | null>(null)
  const [holidays, setHolidays] = useState<string[]>([])
  const supabase = createClient()

  const monthNames = [
    "Enero",
    "Febrero",
    "Marzo",
    "Abril",
    "Mayo",
    "Junio",
    "Julio",
    "Agosto",
    "Septiembre",
    "Octubre",
    "Noviembre",
    "Diciembre",
  ]

  useEffect(() => {
    const loadHolidays = async () => {
      if (!companyId) return

      try {
        const { data } = await supabase.from("holidays").select("date").eq("company_id", companyId)

        if (data) {
          setHolidays(data.map((h) => h.date))
        }
      } catch (error) {
        console.error("[v0] Error loading holidays:", error)
      }
    }

    loadHolidays()
  }, [companyId])

  const getDaysInMonth = (date: Date) => {
    const year = date.getFullYear()
    const month = date.getMonth()
    const firstDay = new Date(year, month, 1)
    const lastDay = new Date(year, month + 1, 0)
    const daysInMonth = lastDay.getDate()
    let startingDayOfWeek = firstDay.getDay() - 1
    if (startingDayOfWeek === -1) startingDayOfWeek = 6

    return { daysInMonth, startingDayOfWeek, year, month }
  }

  const getDateStatus = (dateStr: string): VacationDay["status"] => {
    const date = new Date(dateStr)
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    date.setHours(0, 0, 0, 0)

    if (holidays.includes(dateStr)) return "holiday"

    if (date < today) return "past"

    const dayOfWeek = date.getDay()
    if (dayOfWeek === 0) return "weekend"

    if (selectedRange.includes(dateStr)) return "selected"

    for (const request of vacationRequests) {
      const startDate = new Date(request.start_date)
      const endDate = new Date(request.end_date)
      startDate.setHours(0, 0, 0, 0)
      endDate.setHours(0, 0, 0, 0)

      if (date >= startDate && date <= endDate) {
        return request.status
      }
    }

    return "available"
  }

  const handleDateClick = (dateStr: string) => {
    if (readOnly) return

    const status = getDateStatus(dateStr)
    if (
      status === "past" ||
      status === "weekend" ||
      status === "holiday" ||
      status === "pending" ||
      status === "approved"
    ) {
      return
    }

    let newRange: string[]

    if (selectedRange.length === 0) {
      newRange = [dateStr]
    } else if (selectedRange.length === 1) {
      const start = new Date(selectedRange[0])
      const end = new Date(dateStr)

      if (end < start) {
        newRange = createDateRange(end, start)
      } else {
        newRange = createDateRange(start, end)
      }
    } else {
      newRange = [dateStr]
    }

    setSelectedRange(newRange)
    if (onDateSelect) {
      onDateSelect(newRange)
    }
  }

  const createDateRange = (start: Date, end: Date): string[] => {
    const range: string[] = []
    const current = new Date(start)

    while (current < end) {
      const dateStr = current.toISOString().split("T")[0]
      const dayOfWeek = current.getDay()
      if (dayOfWeek !== 0 && !holidays.includes(dateStr)) {
        range.push(dateStr)
      }

      current.setDate(current.getDate() + 1)
    }

    const endDateStr = end.toISOString().split("T")[0]
    const endDayOfWeek = end.getDay()
    if (endDayOfWeek !== 0 && !holidays.includes(endDateStr)) {
      range.push(endDateStr)
    }

    return range
  }

  const renderCalendar = () => {
    const { daysInMonth, startingDayOfWeek, year, month } = getDaysInMonth(currentDate)
    const days: JSX.Element[] = []

    for (let i = 0; i < startingDayOfWeek; i++) {
      days.push(<div key={`empty-${i}`} className="aspect-square" />)
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`
      const status = getDateStatus(dateStr)
      const isHovered = hoveredDate === dateStr
      const date = new Date(dateStr)
      const dayOfWeek = date.getDay()
      const isToday = new Date().toISOString().split("T")[0] === dateStr

      days.push(
        <button
          key={day}
          type="button"
          onClick={() => handleDateClick(dateStr)}
          onMouseEnter={() => setHoveredDate(dateStr)}
          onMouseLeave={() => setHoveredDate(null)}
          disabled={readOnly || status === "past" || status === "weekend" || status === "holiday"}
          className={cn(
            "aspect-square p-2 text-sm rounded-xl transition-all relative font-medium",
            "hover:scale-105 hover:shadow-md",
            "disabled:cursor-not-allowed",
            {
              "bg-gradient-to-br from-red-500 to-red-600 text-white shadow-lg":
                status === "weekend" || status === "holiday",
              "bg-gradient-to-br from-blue-500 to-blue-600 text-white font-bold shadow-lg": status === "selected",
              "bg-gradient-to-br from-amber-400 to-amber-500 text-white shadow-md": status === "pending",
              "bg-gradient-to-br from-emerald-500 to-emerald-600 text-white shadow-md": status === "approved",
              "bg-gradient-to-br from-gray-400 to-gray-500 text-white shadow-md": status === "rejected",
              "bg-gray-100 text-gray-400 opacity-50": status === "past",
              "hover:bg-gradient-to-br hover:from-blue-50 hover:to-indigo-50 hover:ring-2 hover:ring-blue-400":
                status === "available" && !readOnly,
              "ring-2 ring-blue-500 scale-105": isHovered && !readOnly && status === "available",
              "ring-2 ring-yellow-400": isToday && status === "available",
            },
          )}
        >
          {isToday && status === "available" && (
            <div className="absolute -top-1 -right-1">
              <Sparkles className="h-3 w-3 text-yellow-500 animate-pulse" />
            </div>
          )}

          {dayOfWeek === 0 && <Sun className="absolute top-1 right-1 h-3 w-3 text-white/80" />}

          {day}

          {status === "pending" && (
            <div className="absolute bottom-0.5 left-1/2 -translate-x-1/2 flex gap-0.5">
              <div className="w-1 h-1 rounded-full bg-white animate-pulse" />
            </div>
          )}
          {status === "approved" && (
            <div className="absolute bottom-0.5 left-1/2 -translate-x-1/2">
              <div className="w-1.5 h-1.5 rounded-full bg-white" />
            </div>
          )}
          {status === "holiday" && (
            <div className="absolute bottom-1 left-1/2 -translate-x-1/2 text-[8px] font-bold text-white/90">F</div>
          )}
        </button>,
      )
    }

    return days
  }

  const previousMonth = () => {
    setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() - 1))
  }

  const nextMonth = () => {
    setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1))
  }

  const goToToday = () => {
    setCurrentDate(new Date())
  }

  return (
    <Card className="shadow-lg">
      <CardHeader className="bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-blue-950 dark:to-indigo-950">
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-xl">
            <Calendar className="h-6 w-6 text-blue-600" />
            <span className="bg-gradient-to-r from-blue-600 to-indigo-600 bg-clip-text text-transparent font-bold">
              {monthNames[currentDate.getMonth()]} {currentDate.getFullYear()}
            </span>
          </CardTitle>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={goToToday}
              className="font-semibold hover:bg-blue-100 bg-transparent"
            >
              Hoy
            </Button>
            <Button variant="outline" size="icon" onClick={previousMonth} className="hover:bg-blue-100 bg-transparent">
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button variant="outline" size="icon" onClick={nextMonth} className="hover:bg-blue-100 bg-transparent">
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4 p-6">
        <div className="flex flex-wrap gap-2 text-xs">
          <Badge
            variant="outline"
            className="bg-gradient-to-br from-blue-500 to-blue-600 text-white border-0 shadow-sm"
          >
            Seleccionado
          </Badge>
          <Badge
            variant="outline"
            className="bg-gradient-to-br from-amber-400 to-amber-500 text-white border-0 shadow-sm"
          >
            Pendiente
          </Badge>
          <Badge
            variant="outline"
            className="bg-gradient-to-br from-emerald-500 to-emerald-600 text-white border-0 shadow-sm"
          >
            Aprobado
          </Badge>
          <Badge
            variant="outline"
            className="bg-gradient-to-br from-gray-400 to-gray-500 text-white border-0 shadow-sm"
          >
            Rechazado
          </Badge>
          <Badge variant="outline" className="bg-gradient-to-br from-red-500 to-red-600 text-white border-0 shadow-sm">
            Festivo/Domingo
          </Badge>
          <Badge variant="outline" className="bg-gray-100 text-gray-600">
            Pasado
          </Badge>
        </div>

        <div className="grid grid-cols-7 gap-2">
          {["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"].map((day, index) => (
            <div
              key={day}
              className={cn(
                "text-center text-sm font-bold p-2 rounded-lg",
                index === 6 ? "text-red-600 bg-red-50" : "text-gray-700 bg-gray-50",
              )}
            >
              {day}
            </div>
          ))}

          {renderCalendar()}
        </div>

        {selectedRange.length > 0 && !readOnly && (
          <div className="bg-gradient-to-r from-blue-50 to-indigo-50 p-4 rounded-xl border-2 border-blue-200 shadow-sm">
            <p className="text-sm text-blue-900 font-semibold flex items-center gap-2">
              <Sparkles className="h-4 w-4" />
              <strong>Días seleccionados:</strong> {selectedRange.length} días laborables
            </p>
            {selectedRange.length > 0 && (
              <p className="text-xs text-blue-700 mt-1 font-medium">
                {new Date(selectedRange[0]).toLocaleDateString("es-ES", {
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                })}{" "}
                -{" "}
                {new Date(selectedRange[selectedRange.length - 1]).toLocaleDateString("es-ES", {
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                })}
              </p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
