# Script para extraer y copiar archivos desde android-hour-tracking-app.zip
# Ejecuta este script desde PowerShell en la carpeta del proyecto

param(
    [string]$ZipPath = "android-hour-tracking-app.zip"
)

Write-Host "`n📦 Extrayendo y copiando archivos desde ZIP..." -ForegroundColor Cyan

# Verificar que el ZIP existe
if (-not (Test-Path $ZipPath)) {
    Write-Host "`n❌ Error: No se encontró el archivo '$ZipPath'" -ForegroundColor Red
    Write-Host "`n💡 Asegúrate de que el ZIP esté en la carpeta del proyecto o proporciona la ruta completa" -ForegroundColor Yellow
    Write-Host "`nEjemplo: .\extraer_y_copiar_desde_zip.ps1 -ZipPath 'C:\Users\TuUsuario\Downloads\android-hour-tracking-app.zip'" -ForegroundColor Yellow
    exit 1
}

# Crear carpeta temporal para extraer
$tempFolder = ".\temp_v0_extract"
if (Test-Path $tempFolder) {
    Remove-Item -Path $tempFolder -Recurse -Force
}
New-Item -ItemType Directory -Path $tempFolder | Out-Null

Write-Host "📂 Extrayendo ZIP a carpeta temporal..." -ForegroundColor Cyan
try {
    Expand-Archive -Path $ZipPath -DestinationPath $tempFolder -Force
    Write-Host "✅ ZIP extraído correctamente" -ForegroundColor Green
} catch {
    Write-Host "❌ Error al extraer ZIP: $_" -ForegroundColor Red
    exit 1
}

# Lista de archivos a copiar con sus rutas
$archivos = @(
    @{Origen = "lib\fcm-native.ts"; Destino = "lib\fcm-native.ts"},
    @{Origen = "components\admin\admin-notifications.tsx"; Destino = "components\admin\admin-notifications.tsx"},
    @{Origen = "components\fcm-native-initializer.tsx"; Destino = "components\fcm-native-initializer.tsx"},
    @{Origen = "supabase\functions\send-fcm-notification\index.ts"; Destino = "supabase\functions\send-fcm-notification\index.ts"},
    @{Origen = "components\clock-in-out-card.tsx"; Destino = "components\clock-in-out-card.tsx"},
    @{Origen = "app\admin\page.tsx"; Destino = "app\admin\page.tsx"},
    @{Origen = "lib\permissions.ts"; Destino = "lib\permissions.ts"},
    @{Origen = "android\app\src\main\AndroidManifest.xml"; Destino = "android\app\src\main\AndroidManifest.xml"}
)

Write-Host "`n📋 Copiando archivos..." -ForegroundColor Cyan

$copiados = 0
$noEncontrados = 0

foreach ($archivo in $archivos) {
    $origenCompleto = Join-Path $tempFolder $archivo.Origen
    $destinoCompleto = $archivo.Destino
    
    if (Test-Path $origenCompleto) {
        # Crear directorio de destino si no existe
        $destinoDir = Split-Path $destinoCompleto -Parent
        if (-not (Test-Path $destinoDir)) {
            New-Item -ItemType Directory -Path $destinoDir -Force | Out-Null
        }
        
        Copy-Item -Path $origenCompleto -Destination $destinoCompleto -Force
        Write-Host "  ✅ $($archivo.Destino)" -ForegroundColor Green
        $copiados++
    } else {
        Write-Host "  ⚠️  No encontrado: $($archivo.Origen)" -ForegroundColor Yellow
        $noEncontrados++
    }
}

# Limpiar carpeta temporal
Write-Host "`n🧹 Limpiando carpeta temporal..." -ForegroundColor Cyan
Remove-Item -Path $tempFolder -Recurse -Force

Write-Host "`n✅ Proceso completado!" -ForegroundColor Green
Write-Host "   Archivos copiados: $copiados" -ForegroundColor Green
if ($noEncontrados -gt 0) {
    Write-Host "   Archivos no encontrados: $noEncontrados" -ForegroundColor Yellow
    Write-Host "   (Esto es normal si esos archivos no fueron modificados en v0)" -ForegroundColor Yellow
}

Write-Host "`n📝 Próximos pasos:" -ForegroundColor Cyan
Write-Host "   1. Verifica que los archivos se copiaron correctamente" -ForegroundColor White
Write-Host "   2. Ejecuta: npm run build" -ForegroundColor White
Write-Host "   3. Ejecuta: Copy-Item -Path 'out\*' -Destination 'android\app\src\main\assets\public\' -Recurse -Force" -ForegroundColor White
Write-Host "   4. Ejecuta: cd android; .\gradlew.bat clean assembleDebug" -ForegroundColor White
Write-Host ""

