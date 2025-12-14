# Script para clonar el repositorio de GitHub
Write-Host "=== Clonando repositorio de GitHub ===" -ForegroundColor Green
Write-Host ""

$repoUrl = "https://github.com/trompy/v0-registro-de-jornada.git"
$currentDir = Get-Location

Write-Host "Directorio actual: $currentDir" -ForegroundColor Yellow
Write-Host "URL del repositorio: $repoUrl" -ForegroundColor Yellow
Write-Host ""

# Verificar si ya existe .git
if (Test-Path .git) {
    Write-Host "Git ya está inicializado en este directorio" -ForegroundColor Cyan
    Write-Host ""
    
    # Verificar remoto
    $remote = git remote get-url origin 2>&1
    if ($LASTEXITCODE -eq 0) {
        Write-Host "Remoto configurado: $remote" -ForegroundColor Cyan
    } else {
        Write-Host "Agregando remoto..." -ForegroundColor Yellow
        git remote add origin $repoUrl
        if ($LASTEXITCODE -eq 0) {
            Write-Host "Remoto agregado correctamente" -ForegroundColor Green
        } else {
            Write-Host "Error al agregar remoto" -ForegroundColor Red
            exit 1
        }
    }
    
    Write-Host ""
    Write-Host "Obteniendo información del repositorio..." -ForegroundColor Yellow
    git fetch origin 2>&1 | Write-Host
    
    Write-Host ""
    Write-Host "Intentando hacer pull..." -ForegroundColor Yellow
    git pull origin main --allow-unrelated-histories 2>&1 | Write-Host
    if ($LASTEXITCODE -ne 0) {
        Write-Host "Intentando con rama master..." -ForegroundColor Yellow
        git pull origin master --allow-unrelated-histories 2>&1 | Write-Host
    }
} else {
    Write-Host "Inicializando Git..." -ForegroundColor Yellow
    git init | Write-Host
    
    Write-Host "Agregando remoto..." -ForegroundColor Yellow
    git remote add origin $repoUrl
    if ($LASTEXITCODE -eq 0) {
        Write-Host "Remoto agregado correctamente" -ForegroundColor Green
    }
    
    Write-Host ""
    Write-Host "Obteniendo archivos del repositorio..." -ForegroundColor Yellow
    git fetch origin 2>&1 | Write-Host
    
    Write-Host ""
    Write-Host "Verificando ramas disponibles..." -ForegroundColor Yellow
    git branch -r 2>&1 | Write-Host
    
    Write-Host ""
    Write-Host "Haciendo checkout de la rama principal..." -ForegroundColor Yellow
    git checkout -b main origin/main 2>&1 | Write-Host
    if ($LASTEXITCODE -ne 0) {
        git checkout -b master origin/master 2>&1 | Write-Host
    }
}

Write-Host ""
Write-Host "=== Estado final ===" -ForegroundColor Green
git status 2>&1 | Write-Host

Write-Host ""
Write-Host "=== Remotos configurados ===" -ForegroundColor Green
git remote -v 2>&1 | Write-Host







