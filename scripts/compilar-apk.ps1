# Script para compilar APK con FCM
# Uso: .\scripts\compilar-apk.ps1 [debug|release]

param(
    [string]$Tipo = "debug"
)

$ErrorActionPreference = "Stop"

Write-Host ""
Write-Host "Compilando APK..." -ForegroundColor Cyan
Write-Host ("=" * 50) -ForegroundColor Cyan
Write-Host ""

# 1. Verificar google-services.json
$googleServices = "android\app\google-services.json"
if (-not (Test-Path $googleServices)) {
    Write-Host "ERROR: google-services.json no encontrado!" -ForegroundColor Red
    Write-Host "Ubicacion esperada: $((Resolve-Path .).Path)\$googleServices" -ForegroundColor Yellow
    Write-Host ""
    Write-Host "Por favor, descarga y copia el archivo primero:" -ForegroundColor Yellow
    Write-Host "  1. Ve a Firebase Console" -ForegroundColor Gray
    Write-Host "  2. Agrega app Android (package: com.baadudox.registrojornada)" -ForegroundColor Gray
    Write-Host "  3. Descarga google-services.json" -ForegroundColor Gray
    Write-Host "  4. Ejecuta: .\scripts\copiar-google-services.ps1" -ForegroundColor Gray
    exit 1
}

Write-Host "google-services.json encontrado" -ForegroundColor Green

# 2. Compilar Next.js
Write-Host ""
Write-Host "Paso 1/4: Compilando Next.js..." -ForegroundColor Yellow
try {
    npm run build
    if ($LASTEXITCODE -ne 0) {
        throw "Error al compilar Next.js"
    }
    Write-Host "Next.js compilado exitosamente" -ForegroundColor Green
} catch {
    Write-Host "ERROR al compilar Next.js: $_" -ForegroundColor Red
    exit 1
}

# 3. Sincronizar Capacitor
Write-Host ""
Write-Host "Paso 2/4: Sincronizando Capacitor..." -ForegroundColor Yellow
try {
    npm run cap:sync
    if ($LASTEXITCODE -ne 0) {
        throw "Error al sincronizar Capacitor"
    }
    Write-Host "Capacitor sincronizado exitosamente" -ForegroundColor Green
} catch {
    Write-Host "ERROR al sincronizar Capacitor: $_" -ForegroundColor Red
    exit 1
}

# 4. Limpiar build anterior (opcional)
Write-Host ""
Write-Host "Paso 3/4: Limpiando build anterior..." -ForegroundColor Yellow
try {
    Push-Location android
    .\gradlew clean
    Pop-Location
    Write-Host "Build limpiado" -ForegroundColor Green
} catch {
    Write-Host "Advertencia: No se pudo limpiar (puede continuar)" -ForegroundColor Yellow
    Pop-Location
}

# 5. Compilar APK
Write-Host ""
Write-Host "Paso 4/4: Compilando APK ($Tipo)..." -ForegroundColor Yellow

try {
    Push-Location android
    
    if ($Tipo -eq "release") {
        .\gradlew assembleRelease
        $apkPath = "app\build\outputs\apk\release\app-release.apk"
    } else {
        .\gradlew assembleDebug
        $apkPath = "app\build\outputs\apk\debug\app-debug.apk"
    }
    
    if ($LASTEXITCODE -ne 0) {
        throw "Error al compilar APK"
    }
    
    Pop-Location
    
    # 6. Verificar que el APK existe
    $apkFullPath = "android\$apkPath"
    if (Test-Path $apkFullPath) {
        $apkSize = (Get-Item $apkFullPath).Length / 1MB
        Write-Host ""
        Write-Host ("=" * 50) -ForegroundColor Green
        Write-Host "APK compilado exitosamente!" -ForegroundColor Green
        Write-Host ("=" * 50) -ForegroundColor Green
        Write-Host ""
        Write-Host "Ubicacion: $((Resolve-Path $apkFullPath).Path)" -ForegroundColor Cyan
        Write-Host "Tamaño: $([math]::Round($apkSize, 2)) MB" -ForegroundColor Cyan
        Write-Host ""
        Write-Host "Proximos pasos:" -ForegroundColor Yellow
        Write-Host "  1. Instala el APK en tu dispositivo" -ForegroundColor Gray
        Write-Host "  2. Abre la app y ve a Ajustes" -ForegroundColor Gray
        Write-Host "  3. Activa las notificaciones push" -ForegroundColor Gray
        Write-Host "  4. Prueba enviando una notificacion desde Firebase Console" -ForegroundColor Gray
    } else {
        Write-Host "ERROR: APK no encontrado en la ubicacion esperada" -ForegroundColor Red
        exit 1
    }
} catch {
    Write-Host "ERROR al compilar APK: $_" -ForegroundColor Red
    Pop-Location
    exit 1
}

Write-Host ""






