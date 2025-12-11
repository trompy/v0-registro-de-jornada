"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { ChevronLeft, ChevronRight, Calendar } from "lucide-react"
import { cn } from "@/lib/utils"
import { createClient } from "@/lib/supabase/client"
import type { JSX } from "react/jsx-runtime" // Import JSX to fix the undeclared variable error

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
  holidays?: string[] // Array de fechas de festivos en formato YYYY-MM-DD
  companyId?: string // Para cargar festivos si no se pasan
}

export function VacationCalendar({
  vacationRequests,
  selectedDates = [],
  onDateSelect,
  readOnly = false,
  holidays: holidaysProp,
  companyId,
}: VacationCalendarProps) {
  const [currentDate, setCurrentDate] = useState(new Date())
  const [selectedRange, setSelectedRange] = useState<string[]>(selectedDates)
  const [hoveredDate, setHoveredDate] = useState<string | null>(null)
  const [holidays, setHolidays] = useState<string[]>(holidaysProp || [])
  const supabase = createClient()

  // Cargar festivos si no se pasan como prop y hay companyId
  useEffect(() => {
    if (!holidaysProp && companyId) {
      loadHolidays()
    } else if (holidaysProp) {
      setHolidays(holidaysProp)
    }
  }, [companyId, holidaysProp])

  const loadHolidays = async () => {
    if (!companyId) return
    try {
      const { data, error } = await supabase
        .from("holidays")
        .select("date")
        .eq("company_id", companyId)

      if (error) {
        console.error("[v0] Error cargando festivos:", error)
        return
      }

      const holidayDates = (data || []).map((h) => h.date)
      setHolidays(holidayDates)
    } catch (error) {
      console.error("[v0] Error cargando festivos:", error)
    }
  }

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

  const getDaysInMonth = (date: Date) => {
    const year = date.getFullYear()
    const month = date.getMonth()
    const firstDay = new Date(year, month, 1)
    const lastDay = new Date(year, month + 1, 0)
    const daysInMonth = lastDay.getDate()
    let startingDayOfWeek = firstDay.getDay() - 1
    // Si es domingo (0), convertir a 6 para que aparezca al final
    if (startingDayOfWeek === -1) startingDayOfWeek = 6

    return { daysInMonth, startingDayOfWeek, year, month }
  }

  const getDateStatus = (dateStr: string): VacationDay["status"] => {
    const date = new Date(dateStr)
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    date.setHours(0, 0, 0, 0)

    // Check if it's a past date
    if (date < today) return "past"

    // Check if it's a weekend (sábado=6, domingo=0)
    const dayOfWeek = date.getDay()
    const isWeekend = dayOfWeek === 0 || dayOfWeek === 6

    // Check if it's a holiday
    const isHoliday = holidays.includes(dateStr)

    // Si es festivo o fin de semana, retornar "holiday" (se mostrará como festivo/domingo)
    if (isHoliday || isWeekend) return "holiday"

    // Check if it's selected
    if (selectedRange.includes(dateStr)) return "selected"

    // Check vacation requests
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
    if (status === "past" || status === "holiday" || status === "pending" || status === "approved") {
      return
    }

    let newRange: string[]

    if (selectedRange.length === 0) {
      // First date selected
      newRange = [dateStr]
    } else if (selectedRange.length === 1) {
      // Second date selected - create range
      const start = new Date(selectedRange[0])
      const end = new Date(dateStr)

      if (end < start) {
        // Swap if end is before start
        newRange = createDateRange(end, start)
      } else {
        newRange = createDateRange(start, end)
      }
    } else {
      // Reset and start new selection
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

      // Only include weekdays
      if (dayOfWeek !== 0 && dayOfWeek !== 6) {
        range.push(dateStr)
      }

      current.setDate(current.getDate() + 1)
    }

    const endDateStr = end.toISOString().split("T")[0]
    const endDayOfWeek = end.getDay()
    if (endDayOfWeek !== 0 && endDayOfWeek !== 6) {
      range.push(endDateStr)
    }

    return range
  }

  const renderCalendar = () => {
    const { daysInMonth, startingDayOfWeek, year, month } = getDaysInMonth(currentDate)
    const days: JSX.Element[] = []

    // Add empty cells for days before the first day of the month
    for (let i = 0; i < startingDayOfWeek; i++) {
      days.push(<div key={`empty-${i}`} className="aspect-square" />)
    }

    // Add cells for each day of the month
    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`
      const status = getDateStatus(dateStr)
      const isHovered = hoveredDate === dateStr

      days.push(
        <button
          key={day}
          type="button"
          onClick={() => handleDateClick(dateStr)}
          onMouseEnter={() => setHoveredDate(dateStr)}
          onMouseLeave={() => setHoveredDate(null)}
          disabled={readOnly || status === "past" || status === "holiday"}
          className={cn(
            "aspect-square p-2 text-sm rounded-lg transition-all relative",
            "hover:ring-2 hover:ring-primary hover:ring-offset-1",
            "disabled:cursor-not-allowed disabled:opacity-50",
            {
              "bg-gray-100 text-gray-400": status === "past",
              "bg-red-100 text-red-800": status === "holiday",
              "bg-blue-100 text-blue-800 font-semibold": status === "selected",
              "bg-yellow-100 text-yellow-800": status === "pending",
              "bg-green-100 text-green-800": status === "approved",
              "bg-red-100 text-red-800": status === "rejected",
              "hover:bg-blue-50": status === "available" && !readOnly,
              "ring-2 ring-primary": isHovered && !readOnly,
            },
          )}
        >
          {day}
          {status === "holiday" && (
            <div className="absolute bottom-1 left-1/2 -translate-x-1/2 text-[8px] text-red-600 font-bold">
              {new Date(dateStr).getDay() === 0 ? "D" : "F"}
            </div>
          )}
          {status === "pending" && (
            <div className="absolute bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-yellow-600" />
          )}
          {status === "approved" && (
            <div className="absolute bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-green-600" />
          )}
          {status === "rejected" && (
            <div className="absolute bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-red-600" />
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
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            <Calendar className="h-5 w-5" />
            {monthNames[currentDate.getMonth()]} {currentDate.getFullYear()}
          </CardTitle>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={goToToday}>
              Hoy
            </Button>
            <Button variant="outline" size="icon" onClick={previousMonth}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button variant="outline" size="icon" onClick={nextMonth}>
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Legend */}
        <div className="flex flex-wrap gap-2 text-xs">
          <Badge variant="outline" className="bg-blue-100 text-blue-800">
            Seleccionado
          </Badge>
          <Badge variant="outline" className="bg-yellow-100 text-yellow-800">
            Pendiente
          </Badge>
          <Badge variant="outline" className="bg-green-100 text-green-800">
            Aprobado
          </Badge>
          <Badge variant="outline" className="bg-red-100 text-red-800">
            Rechazado
          </Badge>
          <Badge variant="outline" className="bg-red-100 text-red-800">
            Festivo/Domingo
          </Badge>
          <Badge variant="outline" className="bg-gray-100 text-gray-600">
            Pasado
          </Badge>
        </div>

        {/* Calendar Grid */}
        <div className="grid grid-cols-7 gap-1">
          {/* Cambiar encabezados para que la semana empieza en lunes */}
          {["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"].map((day) => (
            <div key={day} className="text-center text-sm font-medium text-muted-foreground p-2">
              {day}
            </div>
          ))}

          {/* Calendar days */}
          {renderCalendar()}
        </div>

        {/* Selected range info */}
        {selectedRange.length > 0 && !readOnly && (
          <div className="bg-blue-50 p-3 rounded-lg">
            <p className="text-sm text-blue-800">
              <strong>Días seleccionados:</strong> {selectedRange.length} días laborables
            </p>
            {selectedRange.length > 0 && (
              <p className="text-xs text-blue-600 mt-1">
                {new Date(selectedRange[0]).toLocaleDateString("es-ES")} -{" "}
                {new Date(selectedRange[selectedRange.length - 1]).toLocaleDateString("es-ES")}
              </p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
