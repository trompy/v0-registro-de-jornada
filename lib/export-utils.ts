import jsPDF from "jspdf"
import autoTable from "jspdf-autotable"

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
  }
  work_centers?: {
    id: string
    name: string
    max_daily_hours: number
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
    console.log("[v0] === INICIO EXPORTACIÓN HOJA DE JORNADA ===")
    console.log("[v0] Empleado:", employeeName)
    console.log("[v0] Empresa:", companyName)
    console.log("[v0] Mes/Año:", month, year)
    console.log("[v0] Total registros:", records.length)

    const recordsByDay = new Map<number, TimeRecord[]>()

    records.forEach((record) => {
      const date = new Date(record.clock_in_time)
      const day = date.getDate()

      if (!recordsByDay.has(day)) {
        recordsByDay.set(day, [])
      }
      recordsByDay.get(day)!.push(record)
    })

    console.log("[v0] Registros agrupados por día:", recordsByDay.size, "días con datos")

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

    console.log("[v0] CSV generado con", rows.length, "filas")
    console.log("[v0] Primeras 10 filas:")
    rows.slice(0, 10).forEach((row, i) => console.log(`[v0] Fila ${i + 1}:`, row))

    const filename = `hoja_jornada_${employeeName.replace(/\s+/g, "_")}_${month}_${year}.csv`
    const BOM = "\uFEFF"
    const blob = new Blob([BOM + csvContent], { type: "text/csv;charset=utf-8;" })

    console.log("[v0] Blob creado, tamaño:", blob.size, "bytes")
    console.log("[v0] Nombre archivo:", filename)

    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.setAttribute("href", url)
    link.setAttribute("download", filename)
    link.style.display = "none"
    document.body.appendChild(link)
    link.click()

    console.log("[v0] Descarga iniciada")

    setTimeout(() => {
      document.body.removeChild(link)
      URL.revokeObjectURL(url)
      console.log("[v0] === EXPORTACIÓN HOJA DE JORNADA COMPLETADA ===")
    }, 1000)

    return true
  } catch (error) {
    console.error("[v0] === ERROR EN EXPORTACIÓN HOJA DE JORNADA ===")
    console.error("[v0] Error:", error)
    throw error
  }
}

export const exportToExcel = async (records: TimeRecord[]) => {
  try {
    console.log("[v0] === INICIO EXPORTACIÓN EXCEL ===")
    console.log("[v0] Número de registros:", records.length)

    const dailyRecords = groupRecordsByDay(records)
    console.log("[v0] Registros agrupados en", dailyRecords.length, "días")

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

    console.log("[v0] CSV generado, tamaño:", csvContent.length, "caracteres")

    const filename = `registros_${new Date().toISOString().split("T")[0]}.csv`
    console.log("[v0] Nombre del archivo:", filename)

    console.log("[v0] Intentando método 1: Blob + createObjectURL")
    const csvData = csvContent.replace("data:text/csv;charset=utf-8,", "")
    const blob = new Blob([csvData], { type: "text/csv;charset=utf-8;" })
    console.log("[v0] Blob creado, tamaño:", blob.size, "bytes")

    const url = URL.createObjectURL(blob)
    console.log("[v0] URL creada:", url.substring(0, 50) + "...")

    const link = document.createElement("a")
    link.setAttribute("href", url)
    link.setAttribute("download", filename)
    link.style.display = "none"
    document.body.appendChild(link)
    console.log("[v0] Link agregado al DOM")

    console.log("[v0] Ejecutando click...")
    link.click()
    console.log("[v0] Click ejecutado")

    setTimeout(() => {
      console.log("[v0] Intentando método 2: window.open como fallback")
      try {
        const newWindow = window.open(url, "_blank")
        if (newWindow) {
          console.log("[v0] Ventana abierta exitosamente")
        } else {
          console.log("[v0] No se pudo abrir ventana (bloqueador de pop-ups?)")
        }
      } catch (e) {
        console.log("[v0] Error al abrir ventana:", e)
      }
    }, 500)

    // Limpiar
    setTimeout(() => {
      console.log("[v0] Limpiando recursos...")
      document.body.removeChild(link)
      URL.revokeObjectURL(url)
      console.log("[v0] === EXPORTACIÓN EXCEL COMPLETADA ===")
    }, 2000)

    return true
  } catch (error) {
    console.error("[v0] === ERROR EN EXPORTACIÓN EXCEL ===")
    console.error("[v0] Error:", error)
    console.error("[v0] Stack:", error instanceof Error ? error.stack : "No stack trace")
    throw error
  }
}

export const exportToPDF = async (records: TimeRecord[]) => {
  try {
    console.log("[v0] === INICIO EXPORTACIÓN PDF ===")
    console.log("[v0] Número de registros:", records.length)

    const dailyRecords = groupRecordsByDay(records)
    console.log("[v0] Registros agrupados en", dailyRecords.length, "días")

    console.log("[v0] Creando documento jsPDF...")
    const doc = new jsPDF()
    console.log("[v0] Documento PDF creado exitosamente")

    // Título
    doc.setFillColor(34, 197, 94)
    doc.rect(0, 0, 210, 40, "F")
    doc.setTextColor(255, 255, 255)
    doc.setFontSize(24)
    doc.text("Registro de Jornadas", 105, 20, { align: "center" })
    doc.setFontSize(12)
    doc.text(`Generado: ${new Date().toLocaleDateString("es-ES")}`, 105, 30, { align: "center" })
    console.log("[v0] Título agregado")

    let yPosition = 50

    // Resumen general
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

    console.log("[v0] Resumen general agregado")

    // Registros por día
    dailyRecords.forEach((day, dayIndex) => {
      console.log("[v0] Procesando día", dayIndex + 1, "de", dailyRecords.length)

      if (yPosition > 250) {
        doc.addPage()
        yPosition = 20
        console.log("[v0] Nueva página agregada")
      }

      // Encabezado del día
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

      // Tabla de registros del día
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

    console.log("[v0] Todas las tablas agregadas")

    const filename = `registros_${new Date().toISOString().split("T")[0]}.pdf`
    console.log("[v0] Guardando PDF con nombre:", filename)

    // Método 1: save() estándar
    console.log("[v0] Intentando método 1: doc.save()")
    doc.save(filename)
    console.log("[v0] doc.save() ejecutado")

    setTimeout(() => {
      console.log("[v0] Intentando método 2: blob + createObjectURL")
      try {
        const pdfBlob = doc.output("blob")
        console.log("[v0] Blob PDF creado, tamaño:", pdfBlob.size, "bytes")

        const url = URL.createObjectURL(pdfBlob)
        console.log("[v0] URL creada:", url.substring(0, 50) + "...")

        const link = document.createElement("a")
        link.href = url
        link.download = filename
        link.style.display = "none"
        document.body.appendChild(link)
        link.click()
        console.log("[v0] Link click ejecutado")

        setTimeout(() => {
          document.body.removeChild(link)
          URL.revokeObjectURL(url)
          console.log("[v0] Recursos limpiados")
        }, 1000)
      } catch (e) {
        console.error("[v0] Error en método 2:", e)
      }
    }, 500)

    console.log("[v0] === EXPORTACIÓN PDF COMPLETADA ===")
    return true
  } catch (error) {
    console.error("[v0] === ERROR EN EXPORTACIÓN PDF ===")
    console.error("[v0] Error:", error)
    console.error("[v0] Stack:", error instanceof Error ? error.stack : "No stack trace")
    throw error
  }
}
