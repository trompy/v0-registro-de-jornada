# Solución: Error de Java 21 en Android

## El Problema
El plugin `capacitor-geolocation` requiere Java 21, pero tu sistema tiene una versión diferente.

## Solución Implementada

He configurado Gradle para descargar automáticamente Java 21 la primera vez que compiles.

## Pasos para Compilar

### 1. Elimina la caché de Gradle
\`\`\`cmd
cd android
rmdir /s /q .gradle
rmdir /s /q build
rmdir /s /q app\build
\`\`\`

### 2. Compila nuevamente
\`\`\`cmd
.\gradlew clean
.\gradlew assembleDebug --info
\`\`\`

El flag `--info` mostrará el progreso de la descarga de Java 21.

**IMPORTANTE:** La primera vez tardará 5-10 minutos mientras descarga Java 21. Verás mensajes como:
\`\`\`
> Downloading toolchain from ...
> Unpacking toolchain ...
\`\`\`

### 3. Si aún falla

**Opción A:** Instala Java 21 manualmente desde:
https://adoptium.net/temurin/releases/?version=21

Descarga el instalador MSI para Windows x64 y instala.

**Opción B:** Usa Android Studio para compilar:
1. Abre Android Studio
2. File → Open → Selecciona la carpeta `android`
3. File → Settings → Build → Build Tools → Gradle
4. En "Gradle JDK" selecciona "Download JDK" y elige Java 21
5. Build → Clean Project
6. Build → Build APK

### 4. Verifica la instalación de Java
\`\`\`cmd
.\gradlew --version
\`\`\`

Esto mostrará qué versión de Java está usando Gradle.
