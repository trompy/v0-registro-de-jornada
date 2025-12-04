# Configuración de Java para Compilar Android

## Problema
Gradle requiere Java 21 pero no lo encuentra en tu máquina.

## Solución Implementada
He configurado el proyecto para usar **Java 17** que viene incluido con Android Studio.

## Archivos Modificados

1. **android/app/build.gradle** - Agregado configuración de compatibilidad de Java 17
2. **android/gradle.properties** - Configurado toolchain de Java para usar el JDK de Android Studio

## Compilar la APK

### Opción 1: Desde la Terminal (Recomendado)

\`\`\`cmd
cd android
gradlew clean
gradlew assembleDebug
\`\`\`

### Opción 2: Desde Android Studio

1. Abre el proyecto en Android Studio
2. **File → Sync Project with Gradle Files**
3. **Build → Clean Project**
4. **Build → Build Bundle(s) / APK(s) → Build APK(s)**

## Si Sigue Fallando

Si el error persiste, necesitas verificar dónde está instalado Java en tu máquina:

### Encontrar Java en Windows:

Abre CMD y ejecuta:
\`\`\`cmd
java -version
\`\`\`

Si no aparece Java, instala:
- **Java 17 JDK** desde: https://adoptium.net/es/temurin/releases/?version=17

O usa el JDK que viene con Android Studio ubicado en:
\`\`\`
C:\Program Files\Android\Android Studio\jbr
\`\`\`

Luego actualiza la ruta en **android/gradle.properties**:
\`\`\`properties
org.gradle.java.home=C:\\Program Files\\Android\\Android Studio\\jbr
