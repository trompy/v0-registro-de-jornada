import jsPDF from "jspdf"
import autoTable from "jspdf-autotable"
import * as XLSX from "xlsx"

interface TimeRecord {
  id: string
  user_id: string
  clock_in_time: string
  clock_in_address: string | null
  clock_out_time: string | null
  clock_out_address: string | null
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
    csvContent += "Fecha,Empleado,Centro,Entrada,Salida,Horas Trabajadas,Horas Calculadas\n"

    dailyRecords.forEach((day) => {
      csvContent += `\n"${formatDate(day.date)}","","","","","",""\n`

      day.records.forEach((record) => {
        const employee = record.profiles.full_name
        const center = record.work_centers?.name || "N/A"
        const clockIn = formatTime(record.clock_in_time)
        const clockOut = record.clock_out_time ? formatTime(record.clock_out_time) : "En curso"
        const totalHours = formatHours(record.total_hours)
        const calculatedHours = formatHours(record.calculated_hours)

        csvContent += `"","${employee}","${center}","${clockIn}","${clockOut}","${totalHours}","${calculatedHours}"\n`
      })

      csvContent += `"","","","","TOTAL DÍA:","${formatHours(day.totalHours)}",""\n`
    })

    const filename = `registros_${new Date().toISOString().split("T")[0]}.csv`
    const csvData = csvContent.replace("data:text/csv;charset=utf-8,", "")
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
  companyName: string,
  companyCIF: string,
  month: string,
  year: string,
) => {
  try {
    if (typeof XLSX === "undefined" || !XLSX.utils) {
      throw new Error("La librería XLSX no está cargada. Por favor recarga la página.")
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

    const wb = XLSX.utils.book_new()
    const data: any[][] = []

    // Fila 1: Título "REGISTRO DE JORNADA" (centrado en columnas C-E)
    data.push(["", "", "REGISTRO DE JORNADA", "", "", "", ""])

    // Fila 2: EMPRESA y TRABAJADOR
    data.push(["EMPRESA", companyName, "", "TRABAJADOR", "", "", ""])

    // Fila 3: NOMBRE del trabajador
    data.push(["", "", "", "NOMBRE:", employeeName, "", ""])

    // Fila 4: CIF y MES
    data.push(["CIF:", companyCIF, "", "MES:", "", "", ""])

    // Fila 5: Mes/Año
    data.push(["", "", "", "", `${month}/${year}`, "", ""])

    // Fila 6: Encabezados parte 1
    data.push(["", "", "HORA INICIO", "HORA FIN", "", "TOTAL", ""])

    // Fila 7: Encabezados parte 2
    data.push(["DÍA", "CENTRO", "JORNADA", "JORNADA", "DESCANSO", "HORAS", "FIRMA"])

    // Filas 8-38: Días 1-31
    for (let day = 1; day <= 31; day++) {
      const dayRecords = recordsByDay.get(day) || []

      if (dayRecords.length > 0) {
        const record = dayRecords[0]
        const center = record.work_centers?.name || ""
        const startTime = formatTime(record.clock_in_time)
        const endTime = record.clock_out_time ? formatTime(record.clock_out_time) : ""
        const breakTime = ""
        const totalHours = record.calculated_hours || record.total_hours || 0
        const hoursFormatted = totalHours > 0 ? totalHours.toFixed(2) : ""

        data.push([day, center, startTime, endTime, breakTime, hoursFormatted, ""])
      } else {
        data.push([day, "", "", "", "", "", ""])
      }
    }

    const ws = XLSX.utils.aoa_to_sheet(data)
    ws["!cols"] = [{ wch: 5 }, { wch: 20 }, { wch: 12 }, { wch: 12 }, { wch: 10 }, { wch: 10 }, { wch: 15 }]

    XLSX.utils.book_append_sheet(wb, ws, "Registro de Jornada")

    const filename = `hoja_jornada_${employeeName.replace(/\s+/g, "_")}_${month}_${year}.xlsx`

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

    return true
  } catch (error) {
    console.error("Error al exportar Excel formateado:", error)
    throw error
  }
}

export const exportToPDF = async (records: TimeRecord[]) => {
  try {
    const dailyRecords = groupRecordsByDay(records)
    const doc = new jsPDF()

    doc.setFillColor(34, 197, 94)
    doc.rect(0, 0, 210, 40, "F")
    doc.setTextColor(255, 255, 255)
    doc.setFontSize(24)
    doc.text("Registro de Jornadas", 105, 20, { align: "center" })
    doc.setFontSize(12)
    doc.text(`Generado: ${new Date().toLocaleDateString("es-ES")}`, 105, 30, { align: "center" })

    let yPosition = 50

    const totalRecords = records.length
    const totalHours = dailyRecords.reduce((sum, day) => sum + day.totalHours, 0)

    doc.setTextColor(0, 0, 0)
    doc.setFontSize(14)
    doc.text("Resumen General", 14, yPosition)
    yPosition += 10

    doc.setFontSize(10)
    doc.text(`Total de registros: ${totalRecords}`, 14, yPosition)
    yPosition += 6
    doc.text(`Total de horas: ${formatHours(totalHours)}`, 14, yPosition)
    yPosition += 6
    doc.text(`Días registrados: ${dailyRecords.length}`, 14, yPosition)
    yPosition += 15

    dailyRecords.forEach((day, dayIndex) => {
      if (yPosition > 250) {
        doc.addPage()
        yPosition = 20
      }

      doc.setFillColor(251, 146, 60)
      doc.rect(14, yPosition - 5, 182, 10, "F")
      doc.setTextColor(255, 255, 255)
      doc.setFontSize(12)
      doc.setFont(undefined, "bold")
      doc.text(formatDate(day.date), 16, yPosition + 2)
      doc.text(`Total: ${formatHours(day.totalHours)} / ${formatHours(day.maxHours)} máx`, 190, yPosition + 2, {
        align: "right",
      })
      yPosition += 12

      const tableData = day.records.map((record) => [
        record.profiles.full_name,
        record.work_centers?.name || "N/A",
        formatTime(record.clock_in_time),
        record.clock_out_time ? formatTime(record.clock_out_time) : "En curso",
        formatHours(record.calculated_hours || record.total_hours),
      ])

      autoTable(doc, {
        startY: yPosition,
        head: [["Empleado", "Centro", "Entrada", "Salida", "Horas"]],
        body: tableData,
        theme: "grid",
        headStyles: {
          fillColor: [0, 0, 0],
          textColor: [255, 255, 255],
          fontSize: 9,
          fontStyle: "bold",
        },
        bodyStyles: {
          fontSize: 8,
        },
        columnStyles: {
          0: { cellWidth: 50 },
          1: { cellWidth: 40 },
          2: { cellWidth: 25 },
          3: { cellWidth: 25 },
          4: { cellWidth: 25, halign: "right" },
        },
        margin: { left: 14, right: 14 },
      })

      yPosition = (doc as any).lastAutoTable.finalY + 10
    })

    const filename = `registros_${new Date().toISOString().split("T")[0]}.pdf`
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
