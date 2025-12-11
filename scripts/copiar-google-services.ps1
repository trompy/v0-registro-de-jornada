# Script para copiar google-services.json a la ubicación correcta
# Uso: .\scripts\copiar-google-services.ps1 [ruta-del-archivo]

param(
    [string]$ArchivoOrigen = ""
)

Write-Host "📥 Script para copiar google-services.json" -ForegroundColor Cyan
Write-Host ""

# Si no se proporciona ruta, buscar en descargas
if ([string]::IsNullOrEmpty($ArchivoOrigen)) {
    $Descargas = "$env:USERPROFILE\Downloads"
    $ArchivoOrigen = Join-Path $Descargas "google-services.json"
    
    if (-not (Test-Path $ArchivoOrigen)) {
        Write-Host "❌ No se encontró google-services.json en Descargas" -ForegroundColor Red
        Write-Host ""
        Write-Host "Por favor, proporciona la ruta del archivo:" -ForegroundColor Yellow
        Write-Host "  .\scripts\copiar-google-services.ps1 'C:\ruta\a\google-services.json'" -ForegroundColor Yellow
        Write-Host ""
        Write-Host "O descarga el archivo desde Firebase Console y vuelve a ejecutar este script." -ForegroundColor Yellow
        exit 1
    }
}

# Verificar que el archivo origen existe
if (-not (Test-Path $ArchivoOrigen)) {
    Write-Host "❌ El archivo no existe: $ArchivoOrigen" -ForegroundColor Red
    exit 1
}

# Ruta destino
$ProyectoRoot = Split-Path -Parent $PSScriptRoot
$ArchivoDestino = Join-Path $ProyectoRoot "android\app\google-services.json"

# Crear directorio si no existe
$DirectorioDestino = Split-Path -Parent $ArchivoDestino
if (-not (Test-Path $DirectorioDestino)) {
    Write-Host "📁 Creando directorio: $DirectorioDestino" -ForegroundColor Yellow
    New-Item -ItemType Directory -Path $DirectorioDestino -Force | Out-Null
}

# Verificar que el archivo es JSON válido
try {
    $json = Get-Content $ArchivoOrigen -Raw | ConvertFrom-Json
    $projectId = $json.project_info.project_id
    Write-Host "✅ Archivo JSON válido" -ForegroundColor Green
    Write-Host "   Project ID: $projectId" -ForegroundColor Gray
} catch {
    Write-Host "❌ El archivo no es un JSON válido" -ForegroundColor Red
    Write-Host "   Error: $_" -ForegroundColor Red
    exit 1
}

# Verificar package name
$packageName = $json.project_info.android_client_info.package_name
$expectedPackage = "com.baadudox.registrojornada"

if ($packageName -ne $expectedPackage) {
    Write-Host "⚠️  ADVERTENCIA: El package name no coincide" -ForegroundColor Yellow
    Write-Host "   Esperado: $expectedPackage" -ForegroundColor Gray
    Write-Host "   Encontrado: $packageName" -ForegroundColor Gray
    Write-Host ""
    $continuar = Read-Host "¿Deseas continuar de todas formas? (s/n)"
    if ($continuar -ne "s" -and $continuar -ne "S") {
        Write-Host "❌ Operación cancelada" -ForegroundColor Red
        exit 1
    }
}

# Copiar archivo
Write-Host ""
Write-Host "📋 Copiando archivo..." -ForegroundColor Cyan
Write-Host "   Origen: $ArchivoOrigen" -ForegroundColor Gray
Write-Host "   Destino: $ArchivoDestino" -ForegroundColor Gray

try {
    Copy-Item -Path $ArchivoOrigen -Destination $ArchivoDestino -Force
    Write-Host "✅ Archivo copiado exitosamente" -ForegroundColor Green
} catch {
    Write-Host "❌ Error al copiar el archivo: $_" -ForegroundColor Red
    exit 1
}

# Verificar que se copió correctamente
if (Test-Path $ArchivoDestino) {
    Write-Host ""
    Write-Host "✅ Verificación exitosa" -ForegroundColor Green
    Write-Host "   El archivo está en: $ArchivoDestino" -ForegroundColor Gray
    
    # Mostrar información del archivo
    Write-Host ""
    Write-Host "📊 Información del archivo:" -ForegroundColor Cyan
    $jsonDestino = Get-Content $ArchivoDestino -Raw | ConvertFrom-Json
    Write-Host "   Project ID: $($jsonDestino.project_info.project_id)" -ForegroundColor Gray
    Write-Host "   Package Name: $($jsonDestino.project_info.android_client_info.package_name)" -ForegroundColor Gray
    
    Write-Host ""
    Write-Host "🎯 Próximos pasos:" -ForegroundColor Cyan
    Write-Host "   1. Ejecuta: npm run cap:sync" -ForegroundColor Yellow
    Write-Host "   2. Recompila la APK" -ForegroundColor Yellow
    Write-Host "   3. Prueba las notificaciones push" -ForegroundColor Yellow
} else {
    Write-Host "❌ Error: El archivo no se copió correctamente" -ForegroundColor Red
    exit 1
}

Write-Host ""
Write-Host "✨ ¡Listo! google-services.json configurado correctamente" -ForegroundColor Green

