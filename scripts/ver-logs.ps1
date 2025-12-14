# Script para ver logs de Android fácilmente
# Uso: .\scripts\ver-logs.ps1

Write-Host "`n📱 VER LOGS DE ANDROID" -ForegroundColor Yellow
Write-Host "=" * 50 -ForegroundColor Cyan

# Verificar si ADB está instalado
$adbPath = Get-Command adb -ErrorAction SilentlyContinue
if (-not $adbPath) {
    Write-Host "`n❌ ADB no está instalado" -ForegroundColor Red
    Write-Host "`n📥 Para instalar ADB:" -ForegroundColor Yellow
    Write-Host "1. Descarga Android Platform Tools:" -ForegroundColor White
    Write-Host "   https://developer.android.com/tools/releases/platform-tools" -ForegroundColor Cyan
    Write-Host "2. O instala con Chocolatey:" -ForegroundColor White
    Write-Host "   choco install adb" -ForegroundColor Cyan
    Write-Host "`n💡 Alternativa: Usa Android Studio → View → Tool Windows → Logcat" -ForegroundColor Yellow
    exit 1
}

Write-Host "`n✅ ADB encontrado: $($adbPath.Source)" -ForegroundColor Green

# Verificar dispositivos conectados
Write-Host "`n📱 Verificando dispositivos conectados..." -ForegroundColor Yellow
$devices = adb devices 2>&1 | Select-String -Pattern "device$"

if (-not $devices) {
    Write-Host "`n❌ No hay dispositivos conectados" -ForegroundColor Red
    Write-Host "`n🔧 Pasos para conectar:" -ForegroundColor Yellow
    Write-Host "1. Habilita 'Opciones de desarrollador' en tu Android" -ForegroundColor White
    Write-Host "2. Activa 'Depuración USB'" -ForegroundColor White
    Write-Host "3. Conecta el dispositivo por USB" -ForegroundColor White
    Write-Host "4. Acepta el diálogo de depuración USB en el dispositivo" -ForegroundColor White
    exit 1
}

Write-Host "`n✅ Dispositivos conectados:" -ForegroundColor Green
$devices | ForEach-Object { Write-Host "   $_" -ForegroundColor White }

# Limpiar logs anteriores
Write-Host "`n🧹 Limpiando logs anteriores..." -ForegroundColor Yellow
adb logcat -c 2>&1 | Out-Null

Write-Host "`n📋 Mostrando logs en tiempo real..." -ForegroundColor Yellow
Write-Host "   (Filtrado por: v0, supabase, auth, session, localStorage)" -ForegroundColor Gray
Write-Host "   (Presiona Ctrl+C para detener)" -ForegroundColor Gray
Write-Host "`n" + ("=" * 50) -ForegroundColor Cyan
Write-Host ""

# Mostrar logs filtrados
adb logcat *:S ReactNativeJS:V chromium:V | Select-String -Pattern "v0|supabase|auth|session|localStorage|sb-|CompanyProvider|ADMIN|EMPLOYEE" -CaseSensitive:$false



