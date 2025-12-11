# Script interactivo para configurar FCM en Android
# Ayuda a descargar y configurar google-services.json

Write-Host ""
Write-Host "Configuracion de Notificaciones Push para Android" -ForegroundColor Cyan
Write-Host ("=" * 60) -ForegroundColor Cyan
Write-Host ""

# Verificar si el archivo ya existe
$ProyectoRoot = Split-Path -Parent $PSScriptRoot
$GoogleServicesPath = Join-Path $ProyectoRoot "android\app\google-services.json"

if (Test-Path $GoogleServicesPath) {
    Write-Host "google-services.json ya existe" -ForegroundColor Green
    try {
        $json = Get-Content $GoogleServicesPath -Raw | ConvertFrom-Json
        $projectId = $json.project_info.project_id
        $packageName = $json.project_info.android_client_info.package_name
        
        Write-Host ""
        Write-Host "Informacion del archivo actual:" -ForegroundColor Cyan
        Write-Host "   Project ID: $projectId" -ForegroundColor Gray
        Write-Host "   Package Name: $packageName" -ForegroundColor Gray
        Write-Host ""
        
        $reemplazar = Read-Host "Deseas reemplazarlo? (s/n)"
        if ($reemplazar -ne "s" -and $reemplazar -ne "S") {
            Write-Host ""
            Write-Host "Manteniendo el archivo actual" -ForegroundColor Green
            Write-Host ""
            Write-Host "Proximos pasos:" -ForegroundColor Cyan
            Write-Host "   1. Ejecuta: npm run cap:sync" -ForegroundColor Yellow
            Write-Host "   2. Recompila la APK" -ForegroundColor Yellow
            exit 0
        }
    } catch {
        Write-Host "El archivo existe pero parece estar corrupto" -ForegroundColor Yellow
    }
}

Write-Host ""
Write-Host "Pasos para configurar google-services.json:" -ForegroundColor Cyan
Write-Host ""
Write-Host "1. Abre Firebase Console:" -ForegroundColor Yellow
Write-Host "   https://console.firebase.google.com/" -ForegroundColor White
Write-Host ""
Write-Host "2. Selecciona o crea tu proyecto Firebase" -ForegroundColor Yellow
Write-Host ""
Write-Host "3. Agrega una app Android:" -ForegroundColor Yellow
Write-Host "   - Haz clic en 'Agregar app' o el icono Android" -ForegroundColor Gray
Write-Host "   - Package name: com.baadudox.registrojornada" -ForegroundColor Gray
Write-Host "   - Descarga google-services.json" -ForegroundColor Gray
Write-Host ""
Write-Host "4. Una vez descargado, ejecuta:" -ForegroundColor Yellow
Write-Host "   .\scripts\copiar-google-services.ps1" -ForegroundColor White
Write-Host ""
Write-Host "   O si el archivo esta en otra ubicacion:" -ForegroundColor Gray
Write-Host "   .\scripts\copiar-google-services.ps1 'C:\ruta\a\google-services.json'" -ForegroundColor White
Write-Host ""

# Preguntar si ya descargo el archivo
$yaDescargado = Read-Host "Ya descargaste google-services.json desde Firebase Console? (s/n)"

if ($yaDescargado -eq "s" -or $yaDescargado -eq "S") {
    Write-Host ""
    $rutaArchivo = Read-Host "Ingresa la ruta completa del archivo (o presiona Enter para buscar en Descargas)"
    
    if ([string]::IsNullOrEmpty($rutaArchivo)) {
        $rutaArchivo = "$env:USERPROFILE\Downloads\google-services.json"
    }
    
    if (Test-Path $rutaArchivo) {
        Write-Host ""
        Write-Host "Copiando archivo..." -ForegroundColor Cyan
        & "$PSScriptRoot\copiar-google-services.ps1" -ArchivoOrigen $rutaArchivo
    } else {
        Write-Host ""
        Write-Host "No se encontro el archivo en: $rutaArchivo" -ForegroundColor Red
        Write-Host ""
        Write-Host "Por favor, verifica la ruta e intenta de nuevo." -ForegroundColor Yellow
    }
} else {
    Write-Host ""
    Write-Host "Guia detallada disponible en: GUIA_DESCARGAR_GOOGLE_SERVICES.md" -ForegroundColor Cyan
    Write-Host ""
    Write-Host "Una vez que descargues el archivo, ejecuta:" -ForegroundColor Yellow
    Write-Host "   .\scripts\copiar-google-services.ps1" -ForegroundColor White
}

Write-Host ""
