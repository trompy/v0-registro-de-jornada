# Guía de Instalación de Java 21 para Windows

El plugin `capacitor-geolocation` requiere Java 21 para compilar. Sigue estos pasos:

## Paso 1: Descargar Java 21

1. Ve a: https://adoptium.net/temurin/releases/?version=21
2. Selecciona:
   - **Operating System:** Windows
   - **Architecture:** x64
   - **Package Type:** JDK
   - **Version:** 21 - LTS
3. Descarga el instalador `.msi`

## Paso 2: Instalar Java 21

1. Ejecuta el archivo `.msi` descargado
2. Durante la instalación, asegúrate de marcar:
   - ✅ **Set JAVA_HOME variable**
   - ✅ **Add to PATH**
3. Completa la instalación

## Paso 3: Verificar Instalación

Abre una **nueva terminal CMD** y ejecuta:

\`\`\`cmd
java -version
\`\`\`

Deberías ver algo como:
\`\`\`
openjdk version "21.0.x"
\`\`\`

## Paso 4: Configurar JAVA_HOME Manualmente (si no se configuró)

Si `java -version` no muestra Java 21:

1. Busca "Variables de entorno" en Windows
2. En **Variables del sistema**, haz clic en **Nueva**
3. Nombre: `JAVA_HOME`
4. Valor: `C:\Program Files\Eclipse Adoptium\jdk-21.x.x-hotspot` (ajusta la ruta según tu instalación)
5. Edita la variable `Path` y agrega: `%JAVA_HOME%\bin`
6. Cierra y abre una nueva terminal

## Paso 5: Compilar la APK

Abre una **nueva terminal** en la carpeta del proyecto:

\`\`\`cmd
cd android
.\gradlew clean
.\gradlew assembleDebug
\`\`\`

## Alternativa: Usar Android Studio

Si Android Studio está instalado, ya tiene un JDK incluido. Puedes configurarlo:

1. Abre el proyecto en Android Studio
2. Ve a: **File → Project Structure → SDK Location**
3. En **JDK location**, selecciona el JDK 21 de Android Studio
4. O descarga uno desde Android Studio: **File → Settings → Build, Execution, Deployment → Build Tools → Gradle → Gradle JDK**

---

## Solución de Problemas

### Error persiste después de instalar Java 21

Elimina la caché de Gradle:

\`\`\`cmd
cd android
rmdir /s /q .gradle
.\gradlew clean --no-daemon
.\gradlew assembleDebug --no-daemon
\`\`\`

### Verificar qué Java usa Gradle

\`\`\`cmd
cd android
.\gradlew -version
\`\`\`

Esto mostrará qué versión de Java está usando Gradle actualmente.
