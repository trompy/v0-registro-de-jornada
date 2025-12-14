# 📋 Cómo Compartir los Logs conmigo

## Opción 1: Copiar y Pegar Directamente (Más Rápido)

1. **Abre Chrome DevTools:**
   - Ve a: `chrome://inspect`
   - Haz clic en "inspect" debajo de tu aplicación Android

2. **Ve a la pestaña "Console"**

3. **Filtra los logs:**
   - En el cuadro de búsqueda, escribe: `v0`
   - Esto mostrará solo los mensajes de debug

4. **Selecciona y copia:**
   - Selecciona todos los mensajes que empiecen con `[v0]`
   - Copia con `Ctrl+C` o clic derecho → Copiar

5. **Pega aquí:**
   - Simplemente pega los logs en el chat
   - Puedo leerlos y analizarlos directamente

## Opción 2: Usar el Script

Ejecuta:
```powershell
.\scripts\capturar-logs.ps1
```

Y sigue las instrucciones.

## Opción 3: Guardar en Archivo

1. En Chrome DevTools, haz clic derecho en los logs
2. Selecciona "Save as..." o "Guardar como..."
3. Guarda el archivo como `logs.txt`
4. Compárteme el contenido del archivo

## 📊 Logs Importantes a Buscar

Cuando pruebes el login, busca estos mensajes específicos:

### Durante el Login:
- `[v0] Estableciendo sesión explícitamente en Android...`
- `[v0] ✅ Sesión establecida explícitamente`
- `[v0] ✅ Verificación final exitosa: Sesión disponible en nuevo cliente`
- `[v0] 🚀 Redirigiendo a: /admin` o `/employee`

### Después de Redirección:
- `[v0] ===== ADMIN/EMPLOYEE PAGE: Verificación temprana de autenticación =====`
- `[v0] 🔄 ADMIN/EMPLOYEE: Verificación temprana - Forzando lectura de sesión...`
- `[v0] ✅ ADMIN/EMPLOYEE: Usuario autenticado en verificación temprana`
- `[v0] ===== ADMIN/EMPLOYEE PAGE: Iniciando fetchData/loadData =====`

### Si Hay Errores:
- `[v0] ❌ ADMIN/EMPLOYEE: Usuario no autenticado en verificación temprana`
- `[v0] ❌ ADMIN/EMPLOYEE: Error obteniendo usuario después de reintentos`
- `[v0] ⚠️ ADMIN/EMPLOYEE: No hay sesión, intentando recuperar...`

## 💡 Consejo

Si hay muchos logs, puedes filtrar aún más:
- Busca: `v0.*ADMIN` para solo logs de admin
- Busca: `v0.*EMPLOYEE` para solo logs de employee
- Busca: `v0.*❌` para solo errores
- Busca: `v0.*✅` para solo éxitos
