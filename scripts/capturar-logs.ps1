# Script para capturar logs de Chrome DevTools
# Instrucciones:
# 1. Abre Chrome DevTools (chrome://inspect)
# 2. Ve a la pestaña Console
# 3. Filtra por 'v0'
# 4. Selecciona todos los mensajes [v0]
# 5. Copia y pega aquí cuando se te solicite

Write-Host "`n📋 CAPTURAR LOGS DE CHROME DEVTOOLS" -ForegroundColor Yellow
Write-Host "=" * 50 -ForegroundColor Cyan
Write-Host "`n1. Abre Chrome DevTools:" -ForegroundColor White
Write-Host "   - Ve a: chrome://inspect" -ForegroundColor Cyan
Write-Host "   - Haz clic en 'inspect' debajo de tu aplicación" -ForegroundColor Cyan
Write-Host "`n2. Ve a la pestaña 'Console'" -ForegroundColor White
Write-Host "`n3. Filtra por 'v0' en el cuadro de búsqueda" -ForegroundColor White
Write-Host "`n4. Selecciona todos los mensajes que empiecen con [v0]" -ForegroundColor White
Write-Host "`n5. Copia los mensajes (Ctrl+C)" -ForegroundColor White
Write-Host "`n6. Pega los logs aquí cuando se te solicite:" -ForegroundColor White
Write-Host "`n" + ("=" * 50) -ForegroundColor Cyan
Write-Host ""

$logs = Read-Host "Pega los logs aquí (o presiona Enter para salir)"

if ($logs) {
    $logFile = ".\logs-$(Get-Date -Format 'yyyyMMdd-HHmmss').txt"
    $logs | Out-File -FilePath $logFile -Encoding UTF8
    Write-Host "`n✅ Logs guardados en: $logFile" -ForegroundColor Green
    Write-Host "`nAhora puedo leerlos con: Get-Content $logFile" -ForegroundColor Cyan
} else {
    Write-Host "`nNo se capturaron logs." -ForegroundColor Yellow
}
