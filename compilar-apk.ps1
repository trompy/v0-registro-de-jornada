# Script para compilar la APK Android
Write-Host "=== Compilando APK Android ===" -ForegroundColor Green

# 1. Sincronizar cambios de Capacitor
Write-Host "`n1. Sincronizando cambios de Capacitor..." -ForegroundColor Yellow
cd $PSScriptRoot
npx cap sync android
if ($LASTEXITCODE -ne 0) {
    Write-Host "Error al sincronizar Capacitor" -ForegroundColor Red
    exit 1
}

# 2. Compilar APK
Write-Host "`n2. Compilando APK..." -ForegroundColor Yellow
cd android
.\gradlew.bat clean assembleDebug

if ($LASTEXITCODE -eq 0) {
    $apkPath = "app\build\outputs\apk\debug\app-debug.apk"
    if (Test-Path $apkPath) {
        $apkInfo = Get-Item $apkPath
        Write-Host "`n=== APK COMPILADA EXITOSAMENTE ===" -ForegroundColor Green
        Write-Host "Ubicación: $($apkInfo.FullName)" -ForegroundColor Cyan
        Write-Host "Tamaño: $([math]::Round($apkInfo.Length / 1MB, 2)) MB" -ForegroundColor Cyan
        Write-Host "Fecha: $($apkInfo.LastWriteTime)" -ForegroundColor Cyan
        Write-Host "`nPara instalar en un dispositivo:" -ForegroundColor Yellow
        Write-Host "  adb install $apkPath" -ForegroundColor White
    } else {
        Write-Host "`nError: El APK no se generó en la ubicación esperada" -ForegroundColor Red
        Write-Host "Revisa los logs de Gradle para más información" -ForegroundColor Yellow
    }
} else {
    Write-Host "`nError durante la compilación" -ForegroundColor Red
    Write-Host "Revisa los logs de Gradle para más información" -ForegroundColor Yellow
    exit 1
}









