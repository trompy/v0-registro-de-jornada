# Guía de Exportación de Archivos

## Ubicación de los archivos exportados

Cuando exportas registros a PDF o Excel desde la aplicación, los archivos se guardan en:

### En navegador web:
- **Carpeta de Descargas** del navegador
- Nombre del archivo: `registros_YYYY-MM-DD.pdf` o `registros_YYYY-MM-DD.csv`

### En app Android:
- **Carpeta de Descargas** del dispositivo (`/storage/emulated/0/Download/`)
- Puedes encontrarlos en la app "Archivos" o "Mis archivos" del teléfono
- Busca en la sección "Descargas" o "Downloads"

## Cómo exportar

1. Ve al panel de administración
2. Selecciona la pestaña "Registros de Tiempo"
3. Aplica los filtros que necesites (empleado, fechas, etc.)
4. Haz clic en el botón "Exportar"
5. Selecciona el formato:
   - **Excel (CSV)**: Para editar en Excel, Google Sheets, etc.
   - **PDF**: Para imprimir o compartir

## Confirmación de exportación

Después de exportar, verás un mensaje de confirmación que indica:
- ✓ Archivo exportado exitosamente
- Nombre del archivo generado
- Ubicación donde buscar el archivo

## Solución de problemas

### No encuentro el archivo
1. Abre la app "Archivos" o "Mis archivos" en tu Android
2. Ve a la sección "Descargas" o "Downloads"
3. Ordena por fecha (más recientes primero)
4. Busca archivos que empiecen con "registros_"

### El archivo no se descarga
1. Verifica que la app tenga permisos de almacenamiento
2. Ve a Configuración > Apps > [Tu App] > Permisos
3. Activa "Almacenamiento" o "Archivos y multimedia"
4. Intenta exportar nuevamente

### Error al exportar
- Asegúrate de tener registros filtrados (no puede estar vacío)
- Verifica que tengas espacio disponible en el dispositivo
- Revisa los logs en la consola del navegador para más detalles

## Formatos de archivo

### CSV (Excel)
- Compatible con Excel, Google Sheets, LibreOffice
- Codificación UTF-8 (soporta caracteres especiales)
- Separado por comas
- Agrupado por días con totales

### PDF
- Formato profesional para imprimir
- Incluye resumen general
- Agrupado por días con tablas
- Colores corporativos (verde y naranja)
