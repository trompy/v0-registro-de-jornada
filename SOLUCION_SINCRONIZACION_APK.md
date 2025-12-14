# Solución para Sincronización de Cambios Web → APK Android

## Problema Identificado

Los cambios realizados en la versión web no se reflejaban en la APK Android. El tamaño de la APK no variaba, indicando que los archivos no se estaban actualizando correctamente.

## Causa Raíz

El problema ocurría porque:
1. **Caché de Next.js**: El directorio `.next` mantenía builds antiguos
2. **Caché de Capacitor**: Los archivos en `android/app/src/main/assets/public` no se actualizaban completamente
3. **Caché de Gradle**: El build de Android mantenía archivos antiguos

## Solución Implementada

Se creó un script `force-rebuild-android.js` que realiza un **rebuild completo desde cero**:

### Proceso del Script

1. **Limpia completamente** el directorio `out/`
2. **Limpia completamente** los assets de Android (`android/app/src/main/assets/public`)
3. **Limpia completamente** el build de Next.js (`.next/`)
4. **Ejecuta el build completo** de Next.js con exportación estática
5. **Verifica** que los archivos se generaron correctamente en `out/`
6. **Sincroniza** con Capacitor (copia desde `out/` a Android)
7. **Verifica** que los archivos se copiaron correctamente a Android
8. **Compara tamaños** para asegurar que todo se copió
9. **Limpia** el build de Android para forzar recompilación

### Uso

```bash
npm run rebuild:android
```

Este comando:
- ✅ Limpia todos los cachés
- ✅ Reconstruye todo desde cero
- ✅ Verifica que los archivos se copiaron correctamente
- ✅ Compara tamaños para detectar problemas

### Compilar APK después del rebuild

```bash
cd android
.\gradlew.bat clean assembleDebug
```

La APK se generará en: `android/app/build/outputs/apk/debug/app-debug.apk`

## Verificación

El script verifica automáticamente:
- ✅ Número de archivos en `out/`
- ✅ Tamaño total de `out/`
- ✅ Número de archivos en Android
- ✅ Tamaño total de Android
- ✅ Que los tamaños coincidan (diferencia < 100KB)

## Recomendaciones

1. **Siempre usar `npm run rebuild:android`** cuando:
   - Los cambios no aparecen en la APK
   - El tamaño de la APK no varía
   - Se han hecho cambios visuales importantes
   - Se han actualizado dependencias

2. **Desinstalar la app anterior** en Android antes de instalar la nueva APK

3. **Limpiar caché de la app** en Android si los cambios aún no aparecen:
   - Configuración → Apps → Tu App → Almacenamiento → Limpiar caché

## Archivos Modificados

- ✅ `scripts/force-rebuild-android.js` (nuevo)
- ✅ `package.json` (agregado script `rebuild:android`)

## Notas Técnicas

- El script usa `fs.rmSync` con `recursive: true` y `force: true` para eliminar directorios completamente
- Verifica tamaños en MB para detectar problemas de sincronización
- Limpia el build de Android al final para forzar recompilación completa















