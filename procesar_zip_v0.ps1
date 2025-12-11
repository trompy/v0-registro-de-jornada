# Script mejorado para extraer y copiar archivos desde android-hour-tracking-app.zip
# Busca el ZIP automáticamente y copia todos los archivos relevantes

param(
    [string]$ZipPath = ""
)

Write-Host "`n📦 Buscando y procesando ZIP de v0..." -ForegroundColor Cyan

# Si no se proporcionó ruta, buscar en ubicaciones comunes
if ([string]::IsNullOrEmpty($ZipPath)) {
    $searchPaths = @(
        $PWD.Path,
        "$env:USERPROFILE\Downloads",
        "$env:USERPROFILE\Desktop",
        "$env:USERPROFILE\Documents",
        "$env:USERPROFILE\OneDrive\Downloads",
        "$env:USERPROFILE\OneDrive\Desktop"
    )
    
    Write-Host "🔍 Buscando ZIP en ubicaciones comunes..." -ForegroundColor Yellow
    foreach ($path in $searchPaths) {
        if (Test-Path $path) {
            $found = Get-ChildItem -Path $path -Filter "*android-hour*.zip" -File -ErrorAction SilentlyContinue | Select-Object -First 1
            if ($found) {
                $ZipPath = $found.FullName
                Write-Host "✅ Encontrado: $ZipPath" -ForegroundColor Green
                break
            }
        }
    }
}

# Si aún no se encontró, pedir al usuario
if ([string]::IsNullOrEmpty($ZipPath)) {
    Write-Host "`n❌ No se encontró el ZIP automáticamente" -ForegroundColor Red
    Write-Host "`n💡 Por favor, proporciona la ruta completa del ZIP:" -ForegroundColor Yellow
    Write-Host "   Ejemplo: .\procesar_zip_v0.ps1 -ZipPath 'C:\Users\TuUsuario\Downloads\android-hour-tracking-app (1).zip'" -ForegroundColor Yellow
    Write-Host "`n   O arrastra el archivo ZIP a esta ventana de PowerShell" -ForegroundColor Yellow
    exit 1
}

# Verificar que el ZIP existe
if (-not (Test-Path $ZipPath)) {
    Write-Host "`n❌ Error: No se encontró el archivo '$ZipPath'" -ForegroundColor Red
    exit 1
}

Write-Host "`n📂 Archivo ZIP: $ZipPath" -ForegroundColor Cyan
Write-Host "📊 Tamaño: $([math]::Round((Get-Item $ZipPath).Length / 1MB, 2)) MB" -ForegroundColor Cyan

# Crear carpeta temporal para extraer
$tempFolder = Join-Path $PWD.Path "temp_v0_extract"
if (Test-Path $tempFolder) {
    Remove-Item -Path $tempFolder -Recurse -Force
}
New-Item -ItemType Directory -Path $tempFolder | Out-Null

Write-Host "`n📦 Extrayendo ZIP..." -ForegroundColor Cyan
try {
    Expand-Archive -Path $ZipPath -DestinationPath $tempFolder -Force
    Write-Host "✅ ZIP extraído correctamente" -ForegroundColor Green
} catch {
    Write-Host "❌ Error al extraer ZIP: $_" -ForegroundColor Red
    Remove-Item -Path $tempFolder -Recurse -Force -ErrorAction SilentlyContinue
    exit 1
}

# Buscar la carpeta raíz del proyecto dentro del ZIP
$rootFolders = Get-ChildItem -Path $tempFolder -Directory | Select-Object -First 5
$projectRoot = $tempFolder

# Intentar encontrar la estructura correcta
foreach ($folder in $rootFolders) {
    $testPath = Join-Path $folder.FullName "app"
    if (Test-Path $testPath) {
        $projectRoot = $folder.FullName
        Write-Host "✅ Estructura del proyecto encontrada en: $($folder.Name)" -ForegroundColor Green
        break
    }
}

# Lista de archivos a copiar (todos los posibles)
$archivos = @(
    @{Origen = "lib\fcm-native.ts"; Destino = "lib\fcm-native.ts"; Descripcion = "Servicio FCM nativo"},
    @{Origen = "components\admin\admin-notifications.tsx"; Destino = "components\admin\admin-notifications.tsx"; Descripcion = "Botón notificaciones admin"},
    @{Origen = "components\fcm-native-initializer.tsx"; Destino = "components\fcm-native-initializer.tsx"; Descripcion = "Inicializador FCM Android"},
    @{Origen = "supabase\functions\send-fcm-notification\index.ts"; Destino = "supabase\functions\send-fcm-notification\index.ts"; Descripcion = "Edge Function FCM"},
    @{Origen = "components\clock-in-out-card.tsx"; Destino = "components\clock-in-out-card.tsx"; Descripcion = "Tarjeta fichaje"},
    @{Origen = "app\admin\page.tsx"; Destino = "app\admin\page.tsx"; Descripcion = "Panel admin"},
    @{Origen = "app\employee\page.tsx"; Destino = "app\employee\page.tsx"; Descripcion = "Panel empleado"},
    @{Origen = "lib\permissions.ts"; Destino = "lib\permissions.ts"; Descripcion = "Permisos Android"},
    @{Origen = "android\app\src\main\AndroidManifest.xml"; Destino = "android\app\src\main\AndroidManifest.xml"; Descripcion = "Android Manifest"}
)

# También buscar todos los archivos .tsx y .ts en el ZIP
Write-Host "`n🔍 Buscando todos los archivos .tsx y .ts en el ZIP..." -ForegroundColor Cyan
$allFiles = Get-ChildItem -Path $projectRoot -Include *.tsx,*.ts -Recurse -File | Where-Object {
    $_.FullName -notmatch "node_modules" -and
    $_.FullName -notmatch "\.next" -and
    $_.FullName -notmatch "out" -and
    $_.FullName -notmatch "build"
}

Write-Host "`n📋 Copiando archivos..." -ForegroundColor Cyan

$copiados = 0
$noEncontrados = 0
$archivosUnicos = @{}

# Primero copiar archivos de la lista específica
foreach ($archivo in $archivos) {
    $origenCompleto = Join-Path $projectRoot $archivo.Origen
    $destinoCompleto = $archivo.Destino
    
    if (Test-Path $origenCompleto) {
        $destinoDir = Split-Path $destinoCompleto -Parent
        if (-not (Test-Path $destinoDir)) {
            New-Item -ItemType Directory -Path $destinoDir -Force | Out-Null
        }
        
        Copy-Item -Path $origenCompleto -Destination $destinoCompleto -Force
        Write-Host "  ✅ $($archivo.Descripcion) -> $($archivo.Destino)" -ForegroundColor Green
        $copiados++
        $archivosUnicos[$destinoCompleto] = $true
    } else {
        Write-Host "  ⚠️  No encontrado: $($archivo.Origen)" -ForegroundColor Yellow
        $noEncontrados++
    }
}

# Luego copiar otros archivos .tsx y .ts que puedan ser relevantes
foreach ($file in $allFiles) {
    $relativePath = $file.FullName.Substring($projectRoot.Length + 1)
    
    # Solo copiar si está en carpetas relevantes
    if ($relativePath -match "^(app|components|lib|supabase)" -and 
        -not $archivosUnicos.ContainsKey($relativePath)) {
        
        $destinoCompleto = $relativePath
        $destinoDir = Split-Path $destinoCompleto -Parent
        
        if (-not [string]::IsNullOrEmpty($destinoDir) -and -not (Test-Path $destinoDir)) {
            New-Item -ItemType Directory -Path $destinoDir -Force | Out-Null
        }
        
        try {
            Copy-Item -Path $file.FullName -Destination $destinoCompleto -Force
            Write-Host "  ✅ Copiado: $relativePath" -ForegroundColor Green
            $copiados++
        } catch {
            Write-Host "  ⚠️  Error copiando $relativePath : $_" -ForegroundColor Yellow
        }
    }
}

# Limpiar carpeta temporal
Write-Host "`n🧹 Limpiando carpeta temporal..." -ForegroundColor Cyan
Remove-Item -Path $tempFolder -Recurse -Force

Write-Host "`n✅ Proceso completado!" -ForegroundColor Green
Write-Host "   Archivos copiados: $copiados" -ForegroundColor Green
if ($noEncontrados -gt 0) {
    Write-Host "   Archivos no encontrados en la lista: $noEncontrados" -ForegroundColor Yellow
    Write-Host "   (Esto es normal si esos archivos no fueron modificados en v0)" -ForegroundColor Yellow
}

Write-Host "`n📝 Próximos pasos:" -ForegroundColor Cyan
Write-Host "   1. Verifica que los archivos se copiaron correctamente" -ForegroundColor White
Write-Host "   2. Ejecuta: npm run build" -ForegroundColor White
Write-Host "   3. Ejecuta: npm run cap:sync" -ForegroundColor White
Write-Host "   4. Ejecuta: cd android; .\gradlew.bat clean assembleDebug" -ForegroundColor White
Write-Host ""

