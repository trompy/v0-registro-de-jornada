# Script de Pruebas para Mapas en Android
# Uso: .\scripts\test-android-maps.ps1

Write-Host ""
Write-Host "🧪 Pruebas de Mapas en Android" -ForegroundColor Cyan
Write-Host ("=" * 50) -ForegroundColor Cyan
Write-Host ""

# Verificar que ADB está disponible
$adbAvailable = Get-Command adb -ErrorAction SilentlyContinue
if (-not $adbAvailable) {
    Write-Host "❌ ADB no está disponible. Instala Android SDK Platform Tools." -ForegroundColor Red
    exit 1
}

# Verificar dispositivos conectados
Write-Host "📱 Verificando dispositivos conectados..." -ForegroundColor Yellow
$devices = adb devices | Select-String -Pattern "device$"
if ($devices.Count -eq 0) {
    Write-Host "❌ No hay dispositivos Android conectados." -ForegroundColor Red
    Write-Host "   Conecta un dispositivo y activa 'Depuración USB'" -ForegroundColor Yellow
    exit 1
}

Write-Host "✅ Dispositivo conectado: $($devices[0].ToString().Split("`t")[0])" -ForegroundColor Green
Write-Host ""

# Verificar permisos de ubicación
Write-Host "📍 Verificando permisos de ubicación..." -ForegroundColor Yellow
$packageName = "com.baadudox.registrojornada"
$locationPermission = adb shell dumpsys package $packageName | Select-String -Pattern "android.permission.ACCESS_FINE_LOCATION"
if ($locationPermission) {
    Write-Host "✅ Permisos de ubicación configurados" -ForegroundColor Green
} else {
    Write-Host "⚠️  Permisos de ubicación no encontrados" -ForegroundColor Yellow
    Write-Host "   La app puede solicitar permisos en tiempo de ejecución" -ForegroundColor Gray
}
Write-Host ""

# Verificar conexión a internet
Write-Host "🌐 Verificando conexión a internet..." -ForegroundColor Yellow
$testUrls = @(
    "unpkg.com",
    "tile.openstreetmap.org",
    "nominatim.openstreetmap.org"
)

foreach ($url in $testUrls) {
    $result = adb shell ping -c 1 -W 2000 $url 2>&1
    if ($result -match "1 received") {
        Write-Host "✅ $url - Accesible" -ForegroundColor Green
    } else {
        Write-Host "❌ $url - No accesible" -ForegroundColor Red
    }
}
Write-Host ""

# Verificar que la app está instalada
Write-Host "📦 Verificando instalación de la app..." -ForegroundColor Yellow
$appInstalled = adb shell pm list packages | Select-String -Pattern $packageName
if ($appInstalled) {
    Write-Host "✅ App instalada: $packageName" -ForegroundColor Green
    
    # Obtener versión de la app
    $version = adb shell dumpsys package $packageName | Select-String -Pattern "versionName" | Select-Object -First 1
    if ($version) {
        Write-Host "   $version" -ForegroundColor Gray
    }
} else {
    Write-Host "❌ App no instalada: $packageName" -ForegroundColor Red
    Write-Host "   Instala la APK primero" -ForegroundColor Yellow
}
Write-Host ""

# Verificar logs recientes
Write-Host "📋 Últimos logs de la app (últimos 10 segundos)..." -ForegroundColor Yellow
Write-Host "   (Presiona Ctrl+C para detener)" -ForegroundColor Gray
Write-Host ""
Write-Host "Buscando logs relacionados con mapas..." -ForegroundColor Cyan
Write-Host ""

# Filtrar logs relacionados con mapas
$logPattern = "v0|MapLibre|Leaflet|map|location|geolocation|nominatim"
adb logcat -d | Select-String -Pattern $logPattern -CaseSensitive:$false | Select-Object -Last 20

Write-Host ""
Write-Host ("=" * 50) -ForegroundColor Cyan
Write-Host ""
Write-Host "✅ Verificación completada" -ForegroundColor Green
Write-Host ""
Write-Host "Próximos pasos:" -ForegroundColor Yellow
Write-Host "1. Abre la app en el dispositivo" -ForegroundColor Gray
Write-Host "2. Inicia sesión como administrador" -ForegroundColor Gray
Write-Host "3. Ve a Administración → Centros de Trabajo" -ForegroundColor Gray
Write-Host "4. Prueba crear un centro usando el método 'Mapa'" -ForegroundColor Gray
Write-Host ""
Write-Host "Para ver logs en tiempo real:" -ForegroundColor Yellow
Write-Host "  adb logcat | Select-String -Pattern 'v0|MapLibre'" -ForegroundColor Gray
Write-Host ""










