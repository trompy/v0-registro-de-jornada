# 📁 Estructura del Proyecto Android

## 🔍 Situación Actual

### Repositorio GitHub
```
C:\apk-registro-jornada\v0-registro-de-jornada\
├── app\
├── components\
├── lib\
├── android\              ← Proyecto Android (parcial)
│   ├── app\
│   └── (sin gradlew.bat completo)
└── ...
```

### Proyecto Android Funcional (Fuera del Repositorio)
```
C:\apk-registro-jornada\android\
├── app\
├── gradlew.bat          ← Archivos de compilación
├── gradle\
└── ...
```

## ⚙️ Cómo Funciona Actualmente

### 1. Sincronización (Capacitor)
Cuando ejecutas `npm run cap:sync` desde `v0-registro-de-jornada`:
- ✅ Capacitor sincroniza con: `v0-registro-de-jornada\android\`
- ✅ Copia los archivos web desde `out\` a `android\app\src\main\assets\public\`
- ✅ Actualiza plugins de Capacitor

### 2. Compilación (Gradle)
Para compilar la APK:
- ✅ Usamos: `C:\apk-registro-jornada\android\` (proyecto funcional)
- ✅ Comando: `cd ..\android && gradlew.bat assembleDebug`
- ✅ APK generada en: `..\android\app\build\outputs\apk\debug\app-debug.apk`

## ❓ ¿Por Qué Esta Estructura?

### Razones:
1. **El proyecto Android dentro del repositorio** puede estar incompleto o tener configuraciones diferentes
2. **El proyecto Android fuera del repositorio** tiene todas las configuraciones necesarias para compilar
3. **Los archivos compilados** (como APKs) generalmente NO se suben a Git

## ✅ Esto es Normal

- ✅ Los archivos fuente están en el repositorio
- ✅ Los archivos compilados (APK, build/) NO están en el repositorio
- ✅ Cada desarrollador compila localmente según sus necesidades

## 🔧 Si Quieres Todo en el Repositorio

Para tener todo sincronizado en GitHub:

1. **Copiar proyecto Android completo al repositorio:**
   ```powershell
   # Desde v0-registro-de-jornada
   Copy-Item -Path "..\android\*" -Destination "android\" -Recurse -Force
   ```

2. **Asegurar que .gitignore excluya archivos compilados:**
   ```
   android/app/build/
   android/.gradle/
   android/.idea/
   ```

3. **Compilar desde el repositorio:**
   ```powershell
   cd v0-registro-de-jornada\android
   .\gradlew.bat assembleDebug
   ```

## 📝 Nota Importante

**Los archivos compilados (APK, build/) NO deben estar en Git** porque:
- Son archivos generados (no código fuente)
- Ocupan mucho espacio
- Se regeneran en cada compilación
- Cada desarrollador los genera localmente

**Lo que SÍ debe estar en Git:**
- ✅ Código fuente (app/, components/, lib/)
- ✅ Configuraciones (build.gradle, AndroidManifest.xml)
- ✅ Archivos de recursos (res/, assets/)

**Lo que NO debe estar en Git:**
- ❌ APK compiladas
- ❌ Directorio build/
- ❌ .gradle/
- ❌ Archivos generados automáticamente










