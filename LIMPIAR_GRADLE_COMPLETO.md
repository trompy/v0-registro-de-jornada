# Limpieza Completa de Gradle

El error de repositorios persiste debido a la caché de Gradle. Sigue estos pasos para limpiar completamente:

## Paso 1: Detener todos los daemons de Gradle

\`\`\`cmd
cd C:\proyectos\registro-jornada\android
.\gradlew --stop
\`\`\`

## Paso 2: Eliminar carpetas de build y caché

\`\`\`cmd
rmdir /s /q build
rmdir /s /q app\build
rmdir /s /q .gradle
rmdir /s /q %USERPROFILE%\.gradle\caches
\`\`\`

## Paso 3: Compilar con información detallada

\`\`\`cmd
.\gradlew clean --no-daemon
.\gradlew assembleDebug --no-daemon --info
\`\`\`

El flag `--no-daemon` evita que Gradle use procesos en segundo plano con caché antigua.

## Si el Error Persiste

Es posible que algún plugin de Capacitor esté configurando el modo de repositorios. Intenta compilar directamente desde Android Studio:

1. Abre Android Studio
2. File → Invalidate Caches / Restart
3. Espera a que reinicie
4. Build → Clean Project
5. Build → Rebuild Project

## Alternativa: Usar Java 17 en lugar de Java 21

Si nada funciona, podemos cambiar a Java 17 que es más estable con Gradle 8.
