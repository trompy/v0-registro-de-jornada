import jsPDF from "jspdf"
import autoTable from "jspdf-autotable"
import * as XLSX from "xlsx"
import { Capacitor } from "@capacitor/core"
import { Directory, Encoding, Filesystem } from "@capacitor/filesystem"
import { Share } from "@capacitor/share"

interface TimeRecord {
  id: string
  user_id: string
  clock_in_time: string
  clock_in_address: string | null
  clock_out_time: string | null
  clock_out_address: string | null
  afternoon_clock_in_time?: string | null
  afternoon_clock_out_time?: string | null
  break_minutes?: number | null
  calculated_hours: number | null
  total_hours: number | null
  profiles: {
    full_name: string
    email: string
    company_id?: string
  }
  work_centers?: {
    id: string
    name: string
    max_daily_hours: number
    company_id?: string
  } | null
}

interface DailyRecord {
  date: string
  records: TimeRecord[]
  totalHours: number
  maxHours: number
}

const formatDate = (dateString: string) => {
  const date = new Date(dateString)
  return date.toLocaleDateString("es-ES", {
    weekday: "long",
    day: "2-digit",
    month: "long",
    year: "numeric",
  })
}

const formatTime = (dateString: string) => {
  const date = new Date(dateString)
  return date.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })
}

const formatHours = (hours: number | null) => {
  if (!hours) return "0h 0m"
  const h = Math.floor(hours)
  const m = Math.round((hours - h) * 60)
  return `${h}h ${m}m`
}

// Total de horas en formato HH:MM (legalmente más claro que el decimal "8.85")
const formatHoursAsHHMM = (hours: number | null | undefined): string => {
  if (!hours || hours <= 0) return ""
  const totalMinutes = Math.round(hours * 60)
  const h = Math.floor(totalMinutes / 60)
  const m = totalMinutes % 60
  return `${h}:${String(m).padStart(2, "0")}`
}

// DNI con fallback: si no existe, se indica "Pendiente" en vez de imprimir "null"
const safeDni = (dni: string | null | undefined): string => {
  const v = (dni ?? "").toString().trim()
  return v.length > 0 ? v.toUpperCase() : "Pendiente"
}

// Agrupar registros por día
const groupRecordsByDay = (records: TimeRecord[]): DailyRecord[] => {
  const grouped = new Map<string, TimeRecord[]>()

  records.forEach((record) => {
    const date = new Date(record.clock_in_time).toISOString().split("T")[0]
    if (!grouped.has(date)) {
      grouped.set(date, [])
    }
    grouped.get(date)!.push(record)
  })

  const dailyRecords: DailyRecord[] = []

  grouped.forEach((dayRecords, date) => {
    // Usar calculated_hours si existe, sino total_hours
    const totalHours = dayRecords.reduce((sum, record) => {
      const hours = record.calculated_hours || record.total_hours || 0
      return sum + hours
    }, 0)

    // Obtener max_daily_hours del centro de trabajo (usar el primero si hay varios)
    const maxHours = dayRecords[0]?.work_centers?.max_daily_hours || 8

    // Asegurar que no exceda las horas máximas
    const cappedTotalHours = Math.min(totalHours, maxHours)

    dailyRecords.push({
      date,
      records: dayRecords,
      totalHours: cappedTotalHours,
      maxHours,
    })
  })

  // Ordenar por fecha descendente
  return dailyRecords.sort((a, b) => b.date.localeCompare(a.date))
}

export const exportToMonthlyTimesheet = async (
  records: TimeRecord[],
  employeeName: string,
  companyName: string,
  companyCIF: string,
  month: string,
  year: string,
) => {
  try {
    const recordsByDay = new Map<number, TimeRecord[]>()

    records.forEach((record) => {
      const date = new Date(record.clock_in_time)
      const day = date.getDate()

      if (!recordsByDay.has(day)) {
        recordsByDay.set(day, [])
      }
      recordsByDay.get(day)!.push(record)
    })

    const rows: string[] = []

    // Fila 1: Título centrado (columnas A-G, título en C)
    rows.push(";;REGISTRO DE JORNADA;;;")

    // Fila 2: EMPRESA y TRABAJADOR
    rows.push(`EMPRESA;${companyName};;TRABAJADOR;;`)

    // Fila 3: Espacio y NOMBRE
    rows.push(`;;;NOMBRE:;${employeeName};`)

    // Fila 4: CIF y MES
    rows.push(`CIF:;${companyCIF};;MES:;;`)

    // Fila 5: Mes/Año en columna E
    rows.push(`;;;;${month}/${year};;`)

    // Fila 6: Encabezados parte 1 (HORA INICIO, HORA FIN, TOTAL)
    rows.push(`;;HORA INICIO;HORA FIN;;TOTAL;`)

    // Fila 7: Encabezados parte 2 (DÍA, CENTRO, JORNADA, JORNADA, DESCANSO, HORAS, FIRMA)
    rows.push(`DÍA;CENTRO;JORNADA;JORNADA;DESCANSO;HORAS;FIRMA`)

    // Filas 8-38: Días 1-31
    for (let day = 1; day <= 31; day++) {
      const dayRecords = recordsByDay.get(day) || []

      if (dayRecords.length > 0) {
        // Si hay registros para este día, tomar el primero (o combinar si hay múltiples)
        const record = dayRecords[0]
        const center = record.work_centers?.name || ""
        const startTime = formatTime(record.clock_in_time)
        const endTime = record.clock_out_time ? formatTime(record.clock_out_time) : ""
        const breakTime = "" // Descanso - vacío por ahora
        const totalHours = record.calculated_hours || record.total_hours || 0
        const hoursFormatted = totalHours > 0 ? `${totalHours.toFixed(2)}h` : ""

        rows.push(`${day};${center};${startTime};${endTime};${breakTime};${hoursFormatted};`)
      } else {
        // Día sin registros - fila vacía con solo el número de día
        rows.push(`${day};;;;;`)
      }
    }

    const csvContent = rows.join("\n")
    const filename = `hoja_jornada_${employeeName.replace(/\s+/g, "_")}_${month}_${year}.csv`
    const BOM = "\uFEFF"
    const blob = new Blob([BOM + csvContent], { type: "text/csv;charset=utf-8;" })

    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.setAttribute("href", url)
    link.setAttribute("download", filename)
    link.style.display = "none"
    document.body.appendChild(link)
    link.click()

    setTimeout(() => {
      document.body.removeChild(link)
      URL.revokeObjectURL(url)
    }, 1000)

    return true
  } catch (error) {
    console.error("Error al exportar hoja de jornada:", error)
    throw error
  }
}

export const exportToExcel = async (records: TimeRecord[]) => {
  try {
    const dailyRecords = groupRecordsByDay(records)

    let csvContent = "data:text/csv;charset=utf-8,"
    csvContent += "Fecha,Empleado,Centro,Entrada Mañana,Salida Mañana,Entrada Tarde,Salida Tarde,Horas Trabajadas,Horas Calculadas\n"

    dailyRecords.forEach((day) => {
      csvContent += `\n"${formatDate(day.date)}","","","","","",""\n`

      day.records.forEach((record) => {
        const employee = record.profiles.full_name
        const center = record.work_centers?.name || "N/A"
        const clockIn = formatTime(record.clock_in_time)
        const clockOut = record.clock_out_time ? formatTime(record.clock_out_time) : "En curso"
        const afternoonIn = record.afternoon_clock_in_time ? formatTime(record.afternoon_clock_in_time) : ""
        const afternoonOut = record.afternoon_clock_out_time ? formatTime(record.afternoon_clock_out_time) : ""
        const totalHours = formatHours(record.total_hours)
        const calculatedHours = formatHours(record.calculated_hours)

        csvContent += `"","${employee}","${center}","${clockIn}","${clockOut}","${afternoonIn}","${afternoonOut}","${totalHours}","${calculatedHours}"\n`
      })

      csvContent += `"","","","","TOTAL DÍA:","${formatHours(day.totalHours)}",""\n`
    })

    const filename = `registros_${new Date().toISOString().split("T")[0]}.csv`
    const csvData = csvContent.replace("data:text/csv;charset=utf-8,", "")

    if (isNativeRuntime()) {
      await writeAndShareTextFile(filename, "\uFEFF" + csvData)
      return true
    }

    const blob = new Blob([csvData], { type: "text/csv;charset=utf-8;" })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.setAttribute("href", url)
    link.setAttribute("download", filename)
    link.style.display = "none"
    document.body.appendChild(link)
    link.click()

    setTimeout(() => {
      document.body.removeChild(link)
      URL.revokeObjectURL(url)
    }, 2000)

    return true
  } catch (error) {
    console.error("Error al exportar Excel:", error)
    throw error
  }
}

export const exportToFormattedExcel = async (
  records: TimeRecord[],
  employeeName: string,
  employeeDni: string,
  companyName: string,
  companyCIF: string,
  month: string,
  year: string,
) => {
  try {
    if (typeof XLSX === "undefined" || !XLSX.utils) {
      throw new Error("La librería XLSX no está cargada. Por favor recarga la página.")
    }

    // Filtrar solo los registros del mes/año indicados.
    // Sin este filtro, si el rango abarcaba 2 meses los días del mes 2
    // colisionaban con los del mes 1 (se agrupaba solo por número de día).
    const targetMonth = Number.parseInt(month, 10)
    const targetYear = Number.parseInt(year, 10)
    const monthRecords = records.filter((record) => {
      const d = new Date(record.clock_in_time)
      return d.getMonth() + 1 === targetMonth && d.getFullYear() === targetYear
    })

    const recordsByDay = new Map<number, TimeRecord[]>()
    monthRecords.forEach((record) => {
      const date = new Date(record.clock_in_time)
      const day = date.getDate()
      if (!recordsByDay.has(day)) {
        recordsByDay.set(day, [])
      }
      recordsByDay.get(day)!.push(record)
    })

    const wb = XLSX.utils.book_new()
    const data: any[][] = []

    // Fila 1: Título "REGISTRO DE JORNADA" (centrado en columnas C-E)
    data.push(["", "", "REGISTRO DE JORNADA", "", "", "", ""])

    // Fila 2: EMPRESA y TRABAJADOR
    data.push(["EMPRESA", companyName, "", "TRABAJADOR", "", "", ""])

    // Fila 3: NOMBRE del trabajador
    data.push(["", "", "", "NOMBRE:", employeeName, "", ""])

    // Fila 4: DNI/NIE del trabajador
    data.push(["", "", "", "DNI/NIE:", employeeDni, "", ""])

    // Fila 5: CIF y MES
    data.push(["CIF:", companyCIF, "", "MES:", "", "", ""])

    // Fila 6: Mes/Año
    data.push(["", "", "", "", `${month}/${year}`, "", ""])

    // Fila 7: Encabezados parte 1
    data.push(["", "", "HORA INICIO", "HORA FIN", "HORA INICIO", "HORA FIN", "", "TOTAL", ""])

    // Fila 8: Encabezados parte 2
    data.push([
      "DÍA",
      "CENTRO",
      "MAÑANA",
      "MAÑANA",
      "TARDE",
      "TARDE",
      "DESCANSO",
      "HORAS",
      "FIRMA",
    ])

    // Filas 9-39: Días 1-31
    let monthlyTotalHours = 0
    for (let day = 1; day <= 31; day++) {
      const dayRecords = recordsByDay.get(day) || []

      if (dayRecords.length > 0) {
        const record = dayRecords[0]
        const center = record.work_centers?.name || ""
        const morningIn = formatTime(record.clock_in_time)
        const morningOut = record.clock_out_time ? formatTime(record.clock_out_time) : ""
        const afternoonIn = record.afternoon_clock_in_time ? formatTime(record.afternoon_clock_in_time) : ""
        const afternoonOut = record.afternoon_clock_out_time ? formatTime(record.afternoon_clock_out_time) : ""
        const breakTime = record.break_minutes ? `${record.break_minutes}` : ""
        const totalHours = record.calculated_hours || record.total_hours || 0
        monthlyTotalHours += totalHours
        const hoursFormatted = formatHoursAsHHMM(totalHours)

        data.push([
          day,
          center,
          morningIn,
          morningOut,
          afternoonIn,
          afternoonOut,
          breakTime,
          hoursFormatted,
          "",
        ])
      } else {
        data.push([day, "", "", "", "", "", "", "", ""])
      }
    }

    // Fila de TOTAL mensual (obligatoria para el registro de jornada)
    data.push(["", "TOTAL MES", "", "", "", "", "", formatHoursAsHHMM(monthlyTotalHours), ""])

    // Firma del trabajador
    data.push(["", "", "", "", "", "", "", "", ""])
    data.push(["", "FIRMA DEL TRABAJADOR:", "", "", "", "", "", "", ""])

    // Pie legal (art. 34.9 ET / RDL 8/2019): registro diario + conservación 4 años
    data.push(["", "", "", "", "", "", "", "", ""])
    data.push([
      "",
      "Registro de jornada conforme al art. 34.9 del Estatuto de los Trabajadores (RD-ley 8/2019).",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
    ])
    data.push([
      "",
      "La empresa conservará este registro durante 4 años y lo mantendrá a disposición de los trabajadores y de la Inspección de Trabajo.",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
    ])

    const ws = XLSX.utils.aoa_to_sheet(data)
    const borderStyle = {
      top: { style: "thin", color: { rgb: "000000" } },
      bottom: { style: "thin", color: { rgb: "000000" } },
      left: { style: "thin", color: { rgb: "000000" } },
      right: { style: "thin", color: { rgb: "000000" } },
    }
    const range = XLSX.utils.decode_range(ws["!ref"] || "A1:A1")
    for (let row = range.s.r; row <= range.e.r; row += 1) {
      for (let col = range.s.c; col <= range.e.c; col += 1) {
        const cellAddress = XLSX.utils.encode_cell({ r: row, c: col })
        const cell = ws[cellAddress]
        if (cell) {
          cell.s = {
            ...(cell.s || {}),
            border: borderStyle,
          }
        }
      }
    }
    ws["!cols"] = [
      { wch: 5 },
      { wch: 20 },
      { wch: 10 },
      { wch: 10 },
      { wch: 10 },
      { wch: 10 },
      { wch: 10 },
      { wch: 10 },
      { wch: 15 },
    ]

    XLSX.utils.book_append_sheet(wb, ws, "Registro de Jornada")

    const filename = `hoja_jornada_${employeeName.replace(/\s+/g, "_")}_${month}_${year}.xlsx`

    if (isNativeRuntime()) {
      const wbout = XLSX.write(wb, { bookType: "xlsx", type: "array" })
      await writeAndShareBinaryFile(
        filename,
        wbout as ArrayBuffer,
      )
    } else {
      try {
        XLSX.writeFile(wb, filename)
      } catch (writeError) {
        const wbout = XLSX.write(wb, { bookType: "xlsx", type: "array" })
        const blob = new Blob([wbout], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" })
        const url = URL.createObjectURL(blob)
        const link = document.createElement("a")
        link.href = url
        link.download = filename
        document.body.appendChild(link)
        link.click()

        setTimeout(() => {
          document.body.removeChild(link)
          URL.revokeObjectURL(url)
        }, 1000)
      }
    }

    return true
  } catch (error) {
    console.error("Error al exportar Excel formateado:", error)
    throw error
  }
}

export const exportToPDF = async (
  records: TimeRecord[],
  meta: { companyName: string; companyCif: string; employeeName: string; employeeDni: string },
) => {
  try {
    const doc = new jsPDF()
    const groupedByMonth = new Map<string, TimeRecord[]>()

    records.forEach((record) => {
      const date = new Date(record.clock_in_time)
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`
      if (!groupedByMonth.has(key)) {
        groupedByMonth.set(key, [])
      }
      groupedByMonth.get(key)!.push(record)
    })

    const buildHeader = (monthLabel: string) => {
      doc.setFontSize(16)
      doc.setTextColor(0, 0, 0)
      doc.text("REGISTRO DE JORNADA", 105, 16, { align: "center" })
      doc.setFontSize(10)
      doc.text(`EMPRESA: ${meta.companyName}`, 14, 26)
      doc.text(`CIF: ${meta.companyCif}`, 14, 32)
      doc.text(`TRABAJADOR: ${meta.employeeName}`, 14, 38)
      doc.text(`DNI/NIE: ${safeDni(meta.employeeDni)}`, 14, 44)
      doc.text(`MES: ${monthLabel}`, 150, 38)
    }

    const monthKeys = Array.from(groupedByMonth.keys()).sort()
    monthKeys.forEach((monthKey, index) => {
      if (index > 0) {
        doc.addPage()
      }

      const [yearStr, monthStr] = monthKey.split("-")
      const monthLabel = `${monthStr}/${yearStr}`
      buildHeader(monthLabel)

      const year = Number.parseInt(yearStr, 10)
      const month = Number.parseInt(monthStr, 10) - 1
      const daysInMonth = new Date(year, month + 1, 0).getDate()

      const recordsByDay = new Map<number, TimeRecord>()
      groupedByMonth.get(monthKey)!.forEach((record) => {
        const day = new Date(record.clock_in_time).getDate()
        if (!recordsByDay.has(day)) {
          recordsByDay.set(day, record)
        }
      })

      const tableRows: Array<Array<string | number>> = []
      let monthlyTotalHours = 0
      for (let day = 1; day <= daysInMonth; day += 1) {
        const record = recordsByDay.get(day)
        if (record) {
          const morningIn = formatTime(record.clock_in_time)
          const morningOut = record.clock_out_time ? formatTime(record.clock_out_time) : ""
          const afternoonIn = record.afternoon_clock_in_time ? formatTime(record.afternoon_clock_in_time) : ""
          const afternoonOut = record.afternoon_clock_out_time ? formatTime(record.afternoon_clock_out_time) : ""
          const breakMinutes = record.break_minutes ? String(record.break_minutes) : ""
          const hours = record.calculated_hours || record.total_hours || 0
          monthlyTotalHours += hours
          tableRows.push([
            String(day),
            record.work_centers?.name || "",
            morningIn,
            morningOut,
            afternoonIn,
            afternoonOut,
            breakMinutes,
            formatHoursAsHHMM(hours),
          ])
        } else {
          tableRows.push([String(day), "", "", "", "", "", "", ""])
        }
      }

      autoTable(doc, {
        startY: 54,
        head: [["Día", "Centro", "Entrada M", "Salida M", "Entrada T", "Salida T", "Desc.", "Horas"]],
        body: tableRows,
        foot: [["", "TOTAL MES", "", "", "", "", "", formatHoursAsHHMM(monthlyTotalHours)]],
        theme: "grid",
        headStyles: {
          fillColor: [0, 0, 0],
          textColor: [255, 255, 255],
          fontSize: 7,
          fontStyle: "bold",
          cellPadding: 1.2,
        },
        footStyles: {
          fillColor: [230, 230, 230],
          textColor: [0, 0, 0],
          fontSize: 7,
          fontStyle: "bold",
          cellPadding: 1.2,
        },
        bodyStyles: {
          fontSize: 6.5,
          cellPadding: 1,
        },
        columnStyles: {
          0: { cellWidth: 10 },
          1: { cellWidth: 36 },
          2: { cellWidth: 18 },
          3: { cellWidth: 18 },
          4: { cellWidth: 18 },
          5: { cellWidth: 18 },
          6: { cellWidth: 18 },
          7: { cellWidth: 16, halign: "right" },
        },
        margin: { left: 14, right: 14, bottom: 20 },
      })

      // Firma + pie legal bajo la tabla
      const y = (doc as any).lastAutoTable?.finalY ?? 260
      doc.setFontSize(9)
      doc.text("FIRMA DEL TRABAJADOR:", 14, y + 12)
      doc.line(70, y + 12, 140, y + 12)
      doc.setFontSize(6.5)
      doc.setTextColor(90, 90, 90)
      doc.text(
        "Registro de jornada conforme al art. 34.9 del Estatuto de los Trabajadores (RD-ley 8/2019).",
        14,
        y + 22,
      )
      doc.text(
        "La empresa conservará este registro durante 4 años y lo mantendrá a disposición de los trabajadores y de la Inspección de Trabajo.",
        14,
        y + 27,
      )
      doc.setTextColor(0, 0, 0)
    })

    const filename = `registro_jornada_${new Date().toISOString().split("T")[0]}.pdf`

    if (isNativeRuntime()) {
      const pdfBuffer = doc.output("arraybuffer")
      await writeAndShareBinaryFile(filename, pdfBuffer as ArrayBuffer)
      return true
    }

    doc.save(filename)

    setTimeout(() => {
      try {
        const pdfBlob = doc.output("blob")
        const url = URL.createObjectURL(pdfBlob)
        const link = document.createElement("a")
        link.href = url
        link.download = filename
        link.style.display = "none"
        document.body.appendChild(link)
        link.click()

        setTimeout(() => {
          document.body.removeChild(link)
          URL.revokeObjectURL(url)
        }, 1000)
      } catch (e) {
        console.error("Error en descarga alternativa:", e)
      }
    }, 500)

    return true
  } catch (error) {
    console.error("Error al exportar PDF:", error)
    throw error
  }
}

export const exportToExcelXML = async (
  records: TimeRecord[],
  employeeName: string,
  companyName: string,
  companyCIF: string,
  month: string,
  year: string,
) => {
  try {
    const userId = records[0]?.user_id
    const companyId = records[0]?.profiles?.company_id || records[0]?.work_centers?.company_id

    let vacationPeriods: Array<{ start_date: string; end_date: string }> = []
    if (userId && companyId) {
      try {
        const { createBrowserClient } = await import("@supabase/ssr")
        const supabase = createBrowserClient(
          process.env.SUPABASE_SUPABASE_NEXT_PUBLIC_SUPABASE_URL!,
          process.env.SUPABASE_NEXT_PUBLIC_SUPABASE_ANON_KEY_ANON_KEY!,
        )

        const { data: vacations } = await supabase
          .from("vacation_requests")
          .select("start_date, end_date")
          .eq("user_id", userId)
          .eq("company_id", companyId)
          .eq("status", "approved")

        if (vacations) {
          vacationPeriods = vacations
        }
      } catch (error) {
        console.error("Error al obtener vacaciones:", error)
      }
    }

    const isOnVacation = (day: number, month: string, year: string): boolean => {
      const dateStr = `${year}-${month.padStart(2, "0")}-${String(day).padStart(2, "0")}`
      return vacationPeriods.some((period) => {
        return dateStr >= period.start_date && dateStr <= period.end_date
      })
    }

    const isWeekend = (day: number, month: string, year: string): boolean => {
      const date = new Date(Number.parseInt(year), Number.parseInt(month) - 1, day)
      const dayOfWeek = date.getDay()
      return dayOfWeek === 0 || dayOfWeek === 6 // 0 = Domingo, 6 = Sábado
    }

    const recordsByDay = new Map<number, TimeRecord[]>()
    records.forEach((record) => {
      const date = new Date(record.clock_in_time)
      const day = date.getDate()
      if (!recordsByDay.has(day)) {
        recordsByDay.set(day, [])
      }
      recordsByDay.get(day)!.push(record)
    })

    let xml = `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:o="urn:schemas-microsoft-com:office:office"
 xmlns:x="urn:schemas-microsoft-com:office:excel"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:html="http://www.w3.org/TR/REC-html40">
 <Styles>
  <Style ss:ID="Default" ss:Name="Normal">
   <Alignment ss:Vertical="Center"/>
   <Borders/>
   <Font ss:FontName="Calibri" ss:Size="11"/>
  </Style>
  <Style ss:ID="Header">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1"/>
    <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1"/>
    <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1"/>
   </Borders>
   <Font ss:FontName="Calibri" ss:Size="11" ss:Bold="1"/>
  </Style>
  <Style ss:ID="Title">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
   <Font ss:FontName="Calibri" ss:Size="14" ss:Bold="1"/>
  </Style>
  <Style ss:ID="Data">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1"/>
    <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1"/>
    <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1"/>
   </Borders>
  </Style>
  <Style ss:ID="Weekend">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1"/>
    <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1"/>
    <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1"/>
   </Borders>
   <Interior ss:Color="#D3D3D3" ss:Pattern="Solid"/>
  </Style>
 </Styles>
 <Worksheet ss:Name="Registro de Jornada">
  <Table>
   <Column ss:Width="40"/>
   <Column ss:Width="120"/>
   <Column ss:Width="80"/>
   <Column ss:Width="80"/>
   <Column ss:Width="80"/>
   <Column ss:Width="80"/>
   <Column ss:Width="100"/>
   <Row>
    <Cell ss:MergeAcross="6" ss:StyleID="Title"><Data ss:Type="String">REGISTRO DE JORNADA</Data></Cell>
   </Row>
   <Row>
    <Cell><Data ss:Type="String">EMPRESA</Data></Cell>
    <Cell ss:MergeAcross="1"><Data ss:Type="String">${companyName}</Data></Cell>
    <Cell><Data ss:Type="String">TRABAJADOR</Data></Cell>
    <Cell ss:MergeAcross="2"></Cell>
   </Row>
   <Row>
    <Cell ss:MergeAcross="2"></Cell>
    <Cell><Data ss:Type="String">NOMBRE:</Data></Cell>
    <Cell ss:MergeAcross="2"><Data ss:Type="String">${employeeName}</Data></Cell>
   </Row>
   <Row>
    <Cell><Data ss:Type="String">CIF:</Data></Cell>
    <Cell ss:MergeAcross="1"><Data ss:Type="String">${companyCIF}</Data></Cell>
    <Cell><Data ss:Type="String">MES:</Data></Cell>
    <Cell ss:MergeAcross="2"></Cell>
   </Row>
   <Row>
    <Cell ss:MergeAcross="3"></Cell>
    <Cell ss:MergeAcross="2"><Data ss:Type="String">${month}/${year}</Data></Cell>
   </Row>
   <Row>
    <Cell ss:MergeAcross="1"></Cell>
    <Cell ss:StyleID="Header"><Data ss:Type="String">HORA INICIO</Data></Cell>
    <Cell ss:StyleID="Header"><Data ss:Type="String">HORA FIN</Data></Cell>
    <Cell></Cell>
    <Cell ss:StyleID="Header"><Data ss:Type="String">TOTAL</Data></Cell>
    <Cell></Cell>
   </Row>
   <Row>
    <Cell ss:StyleID="Header"><Data ss:Type="String">DÍA</Data></Cell>
    <Cell ss:StyleID="Header"><Data ss:Type="String">CENTRO</Data></Cell>
    <Cell ss:StyleID="Header"><Data ss:Type="String">JORNADA</Data></Cell>
    <Cell ss:StyleID="Header"><Data ss:Type="String">JORNADA</Data></Cell>
    <Cell ss:StyleID="Header"><Data ss:Type="String">DESCANSO</Data></Cell>
    <Cell ss:StyleID="Header"><Data ss:Type="String">HORAS</Data></Cell>
    <Cell ss:StyleID="Header"><Data ss:Type="String">FIRMA</Data></Cell>
   </Row>
`

    for (let day = 1; day <= 31; day++) {
      const dayRecords = recordsByDay.get(day) || []
      const isWeekendDay = isWeekend(day, month, year)
      const isVacationDay = isOnVacation(day, month, year)
      const styleID = isWeekendDay ? "Weekend" : "Data"

      if (dayRecords.length > 0) {
        const record = dayRecords[0]
        const center = isVacationDay ? "VACACIONES" : record.work_centers?.name || ""
        const startTime = isVacationDay ? "" : formatTime(record.clock_in_time)
        const endTime = isVacationDay ? "" : record.clock_out_time ? formatTime(record.clock_out_time) : ""
        const breakTime = ""
        const totalHours = isVacationDay ? "" : record.calculated_hours || record.total_hours || 0
        const hoursFormatted = isVacationDay ? "" : totalHours > 0 ? totalHours.toFixed(2) : ""

        xml += `   <Row>
    <Cell ss:StyleID="${styleID}"><Data ss:Type="Number">${day}</Data></Cell>
    <Cell ss:StyleID="${styleID}"><Data ss:Type="String">${center}</Data></Cell>
    <Cell ss:StyleID="${styleID}"><Data ss:Type="String">${startTime}</Data></Cell>
    <Cell ss:StyleID="${styleID}"><Data ss:Type="String">${endTime}</Data></Cell>
    <Cell ss:StyleID="${styleID}"><Data ss:Type="String">${breakTime}</Data></Cell>
    <Cell ss:StyleID="${styleID}"><Data ss:Type="String">${hoursFormatted}</Data></Cell>
    <Cell ss:StyleID="${styleID}"><Data ss:Type="String"></Data></Cell>
   </Row>
`
      } else {
        // Día sin registros - verificar si es vacación
        const center = isVacationDay ? "VACACIONES" : ""

        xml += `   <Row>
    <Cell ss:StyleID="${styleID}"><Data ss:Type="Number">${day}</Data></Cell>
    <Cell ss:StyleID="${styleID}"><Data ss:Type="String">${center}</Data></Cell>
    <Cell ss:StyleID="${styleID}"><Data ss:Type="String"></Data></Cell>
    <Cell ss:StyleID="${styleID}"><Data ss:Type="String"></Data></Cell>
    <Cell ss:StyleID="${styleID}"><Data ss:Type="String"></Data></Cell>
    <Cell ss:StyleID="${styleID}"><Data ss:Type="String"></Data></Cell>
    <Cell ss:StyleID="${styleID}"><Data ss:Type="String"></Data></Cell>
   </Row>
`
      }
    }

    xml += `  </Table>
 </Worksheet>
</Workbook>`

    const filename = `hoja_jornada_${employeeName.replace(/\s+/g, "_")}_${month}_${year}.xls`

    if (isNativeRuntime()) {
      await writeAndShareTextFile(filename, xml)
      return true
    }

    const blob = new Blob([xml], { type: "application/vnd.ms-excel" })

    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = filename
    link.style.display = "none"
    document.body.appendChild(link)
    link.click()

    setTimeout(() => {
      document.body.removeChild(link)
      URL.revokeObjectURL(url)
    }, 1000)

    return true
  } catch (error) {
    console.error("Error al exportar Excel XML:", error)
    throw error
  }
}

const writeAndShareTextFile = async (filename: string, content: string) => {
  await Filesystem.requestPermissions()
  const directories: Directory[] = [Directory.Cache, Directory.Data, Directory.Documents]
  let lastError: unknown

  for (const directory of directories) {
    try {
      await Filesystem.writeFile({
        path: filename,
        data: content,
        directory,
        encoding: Encoding.UTF8,
      })

      const { uri } = await Filesystem.getUri({
        path: filename,
        directory,
      })

      await Share.share({
        title: filename,
        text: "Informe de registros",
        url: uri,
      })
      return
    } catch (error) {
      console.error(`Error guardando en ${directory}:`, error)
      lastError = error
    }
  }

  throw lastError ?? new Error("No se pudo crear el archivo para compartir.")
}

const writeAndShareBinaryFile = async (filename: string, data: ArrayBuffer) => {
  await Filesystem.requestPermissions()
  const base64Data = arrayBufferToBase64(data)
  const directories: Directory[] = [Directory.Cache, Directory.Data, Directory.Documents]
  let lastError: unknown

  for (const directory of directories) {
    try {
      await Filesystem.writeFile({
        path: filename,
        data: base64Data,
        directory,
      })

      const { uri } = await Filesystem.getUri({
        path: filename,
        directory,
      })

      await Share.share({
        title: filename,
        text: "Informe de registros",
        url: uri,
      })
      return
    } catch (error) {
      console.error(`Error guardando en ${directory}:`, error)
      lastError = error
    }
  }

  throw lastError ?? new Error("No se pudo crear el archivo para compartir.")
}

const arrayBufferToBase64 = (buffer: ArrayBuffer): string => {
  let binary = ""
  const bytes = new Uint8Array(buffer)
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i])
  }
  return btoa(binary)
}

const isNativeRuntime = (): boolean => {
  if (!Capacitor) return false
  if (Capacitor.isNativePlatform?.()) return true
  const platform = Capacitor.getPlatform?.()
  return platform ? platform !== "web" : false
}
