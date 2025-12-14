# Comandos para Actualizar Archivos desde GitHub

## 🔄 Actualizar desde GitHub (Pull)

### Opción 1: Actualización Simple (Recomendado)

```powershell
# Ir al directorio del proyecto
cd c:\apk-registro-jornada

# Ver el estado actual
git status

# Actualizar desde GitHub (pull)
git pull origin main
```

O si tu rama se llama `master`:
```powershell
git pull origin master
```

### Opción 2: Actualización con Verificación

```powershell
# 1. Ver qué cambios hay en GitHub sin aplicarlos
git fetch origin

# 2. Ver las diferencias
git log HEAD..origin/main --oneline

# 3. Aplicar los cambios
git pull origin main
```

### Opción 3: Si tienes cambios locales sin guardar

Si tienes cambios locales que no has guardado, tienes dos opciones:

#### Opción A: Guardar tus cambios primero (Stash)

```powershell
# 1. Guardar temporalmente tus cambios
git stash

# 2. Actualizar desde GitHub
git pull origin main

# 3. Recuperar tus cambios
git stash pop
```

#### Opción B: Hacer commit de tus cambios primero

```powershell
# 1. Ver qué archivos has modificado
git status

# 2. Agregar tus cambios
git add .

# 3. Hacer commit
git commit -m "Mis cambios locales"

# 4. Actualizar desde GitHub
git pull origin main

# 5. Si hay conflictos, resolverlos y luego:
git add .
git commit -m "Resolver conflictos"
```

## 🔍 Verificar el Estado

```powershell
# Ver el estado del repositorio
git status

# Ver los últimos commits
git log --oneline -10

# Ver qué rama estás usando
git branch

# Ver la URL del repositorio remoto
git remote -v
```

## 🔄 Sincronización Completa

Si quieres asegurarte de que todo está sincronizado:

```powershell
# 1. Obtener todos los cambios remotos
git fetch origin

# 2. Ver en qué rama estás
git branch

# 3. Actualizar tu rama local
git pull origin main

# 4. Si hay una rama diferente, cambiar a ella
git checkout nombre-de-la-rama
git pull origin nombre-de-la-rama
```

## ⚠️ Resolver Conflictos

Si hay conflictos al hacer pull:

```powershell
# 1. Ver los archivos con conflictos
git status

# 2. Abrir los archivos y resolver los conflictos manualmente
# (Busca las marcas <<<<<<<, =======, >>>>>>>)

# 3. Después de resolver, marcar como resuelto
git add archivo-con-conflicto.txt

# 4. Completar el merge
git commit -m "Resolver conflictos de merge"
```

## 📤 Subir tus Cambios a GitHub (Push)

Si quieres subir tus cambios locales a GitHub:

```powershell
# 1. Ver qué cambios tienes
git status

# 2. Agregar archivos al staging
git add .

# 3. Hacer commit
git commit -m "Descripción de tus cambios"

# 4. Subir a GitHub
git push origin main
```

## 🆕 Clonar desde GitHub (si es la primera vez)

Si no tienes el repositorio localmente:

```powershell
# Clonar el repositorio
git clone https://github.com/tu-usuario/tu-repositorio.git

# O con SSH
git clone git@github.com:tu-usuario/tu-repositorio.git
```

## 📋 Comandos Rápidos de Referencia

```powershell
# Actualizar desde GitHub
git pull origin main

# Ver estado
git status

# Ver cambios pendientes
git diff

# Ver historial
git log --oneline -10

# Deshacer cambios locales (CUIDADO: elimina cambios no guardados)
git reset --hard origin/main
```

## 🔧 Configuración Inicial (si es necesario)

Si es la primera vez que usas Git en este proyecto:

```powershell
# Configurar tu nombre y email
git config --global user.name "Tu Nombre"
git config --global user.email "tu@email.com"

# Agregar el repositorio remoto (si no está configurado)
git remote add origin https://github.com/tu-usuario/tu-repositorio.git

# Verificar que se agregó correctamente
git remote -v
```

## 💡 Tips

- **Siempre haz `git status` antes de hacer pull** para ver si tienes cambios locales
- **Si no estás seguro**, usa `git fetch` primero para ver qué cambios hay sin aplicarlos
- **Guarda tus cambios importantes** antes de hacer pull si tienes dudas
- **Lee los mensajes de Git** - te dirán si hay conflictos o problemas









