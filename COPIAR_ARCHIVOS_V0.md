# 📋 Guía para Copiar Archivos desde v0.dev

## ⚠️ IMPORTANTE: Botones Faltantes en Android

Si hay botones en la APK web que no aparecen en la APK Android, necesitas copiar los archivos actualizados desde v0.dev.

---

## 🔴 ARCHIVOS CRÍTICOS A COPIAR

### 1. **Panel Admin** (`app/admin/page.tsx`)
**Por qué es crítico**: Contiene todos los botones del panel de administración
- Botón de notificaciones (campanita)
- Botón de generar código
- Botones de tabs (Dashboard, Empleados, Centros, etc.)
- Botones de aprobar/rechazar vacaciones
- Botón de desactivar empleados

**Cómo copiar**:
1. Abre v0.dev
2. Busca el archivo `app/admin/page.tsx`
3. Copia TODO el contenido
4. Pégalo en `app/admin/page.tsx` en tu proyecto local
5. Guarda el archivo

---

### 2. **Panel Empleado** (`app/employee/page.tsx`)
**Por qué es crítico**: Contiene los botones del panel de empleado
- Botones de tabs (Fichaje, Vacaciones, Ajustes)
- Botón de refrescar
- Botón de cerrar sesión

**Cómo copiar**:
1. Abre v0.dev
2. Busca el archivo `app/employee/page.tsx`
3. Copia TODO el contenido
4. Pégalo en `app/employee/page.tsx` en tu proyecto local
5. Guarda el archivo

---

### 3. **Notificaciones Admin** (`components/admin/admin-notifications.tsx`)
**Por qué es crítico**: Contiene el botón de campanita de notificaciones
- Botón toggle de notificaciones
- Inicialización automática de FCM

**Cómo copiar**:
1. Abre v0.dev
2. Busca el archivo `components/admin/admin-notifications.tsx`
3. Copia TODO el contenido
4. Pégalo en `components/admin/admin-notifications.tsx` en tu proyecto local
5. Guarda el archivo

---

### 4. **FCM Native Initializer** (`components/fcm-native-initializer.tsx`)
**Por qué es crítico**: Botón para activar notificaciones en Android
- Botón "Activar Notificaciones Ahora"
- Estado de notificaciones

**Cómo copiar**:
1. Abre v0.dev
2. Busca el archivo `components/fcm-native-initializer.tsx`
3. Copia TODO el contenido
4. Pégalo en `components/fcm-native-initializer.tsx` en tu proyecto local
5. Guarda el archivo

---

### 5. **FCM Native Service** (`lib/fcm-native.ts`)
**Por qué es crítico**: Servicio base para notificaciones en Android
- Funciones de inicialización
- Guardado de tokens

**Cómo copiar**:
1. Abre v0.dev
2. Busca el archivo `lib/fcm-native.ts`
3. Copia TODO el contenido
4. Pégalo en `lib/fcm-native.ts` en tu proyecto local
5. Guarda el archivo

---

### 6. **Tarjeta de Fichaje** (`components/clock-in-out-card.tsx`)
**Por qué es crítico**: Contiene los botones de fichar entrada/salida
- Botón "Fichar Entrada"
- Botón "Fichar Salida"

**Cómo copiar**:
1. Abre v0.dev
2. Busca el archivo `components/clock-in-out-card.tsx`
3. Copia TODO el contenido
4. Pégalo en `components/clock-in-out-card.tsx` en tu proyecto local
5. Guarda el archivo

---

## 🟡 ARCHIVOS ADICIONALES (Si los modificaste en v0)

### 7. **Generar Código** (`app/admin/generate-code/page.tsx`)
- Botón "Generar Código"
- Botones de copiar/desactivar códigos

### 8. **Componentes Admin** (todos en `components/admin/`)
- `work-centers-tab.tsx` - Botones de centros de trabajo
- `employees-tab.tsx` - Botones de empleados
- `vacation-management-tab.tsx` - Botones de vacaciones
- `time-records-tab.tsx` - Botones de registros
- `company-settings-tab.tsx` - Botones de configuración

---

## 📝 PROCESO PASO A PASO

### Paso 1: Abrir v0.dev
1. Ve a [v0.dev](https://v0.dev) en tu navegador
2. Abre tu proyecto

### Paso 2: Para cada archivo de la lista
1. **Busca el archivo** en v0.dev
2. **Abre el archivo** completo
3. **Selecciona TODO** (Ctrl+A / Cmd+A)
4. **Copia** (Ctrl+C / Cmd+C)
5. **Abre el archivo** en tu proyecto local
6. **Reemplaza TODO** el contenido (Ctrl+A, luego pegar)
7. **Guarda** (Ctrl+S / Cmd+S)

### Paso 3: Verificar que se copiaron correctamente
Después de copiar cada archivo, verifica:
- ✅ El archivo tiene el mismo número de líneas (aproximadamente)
- ✅ No hay errores de sintaxis
- ✅ Los imports están correctos

### Paso 4: Compilar y sincronizar
```powershell
# 1. Compilar Next.js
npm run build

# 2. Sincronizar con Capacitor
npm run cap:sync

# 3. Compilar APK
cd android
.\gradlew.bat clean assembleDebug
cd ..
```

---

## ✅ CHECKLIST COMPLETO

Copia estos archivos desde v0.dev:

### Archivos Principales
- [ ] `app/admin/page.tsx` ⚠️ **CRÍTICO - Panel completo con todos los botones**
- [ ] `app/employee/page.tsx` ⚠️ **CRÍTICO - Panel completo con todos los botones**
- [ ] `app/admin/generate-code/page.tsx` (si lo modificaste)

### Componentes Admin
- [ ] `components/admin/admin-notifications.tsx` ⚠️ **CRÍTICO - Botón campanita**
- [ ] `components/admin/work-centers-tab.tsx`
- [ ] `components/admin/employees-tab.tsx`
- [ ] `components/admin/vacation-management-tab.tsx`
- [ ] `components/admin/time-records-tab.tsx`
- [ ] `components/admin/company-settings-tab.tsx`

### Componentes Empleado
- [ ] `components/clock-in-out-card.tsx` ⚠️ **CRÍTICO - Botones fichar**
- [ ] `components/fcm-native-initializer.tsx` ⚠️ **CRÍTICO - Botón notificaciones Android**
- [ ] `components/fcm-token-manager.tsx`

### Librerías
- [ ] `lib/fcm-native.ts` ⚠️ **CRÍTICO - Servicio FCM Android**
- [ ] `lib/permissions.ts` (si lo modificaste)

---

## 🔍 VERIFICACIÓN POST-COPIA

Después de copiar los archivos, verifica:

1. **No hay errores de TypeScript**:
   ```powershell
   npm run build
   ```
   Si hay errores, corrígelos antes de continuar.

2. **Los botones aparecen en la compilación**:
   - Compila la app
   - Abre en navegador (versión web)
   - Verifica que todos los botones están visibles
   - Luego compila para Android

3. **Los imports están correctos**:
   - Verifica que todos los `import` al inicio de cada archivo son correctos
   - Si falta algún import, agrégalo

---

## 🚨 PROBLEMAS COMUNES

### Problema: "Module not found"
**Solución**: Verifica que todos los imports están correctos y que las dependencias están instaladas:
```powershell
npm install
```

### Problema: "Button is not defined"
**Solución**: Verifica que el import de Button está presente:
```typescript
import { Button } from "@/components/ui/button"
```

### Problema: Botones no aparecen en Android pero sí en web
**Solución**: 
1. Verifica que no hay condiciones `if (!Capacitor.isNativePlatform()) return null` que oculten componentes
2. Asegúrate de que los componentes están renderizados sin condiciones restrictivas
3. Recompila desde cero:
   ```powershell
   npm run build
   npm run cap:sync
   cd android
   .\gradlew.bat clean assembleDebug
   ```

---

## 📱 DESPUÉS DE COPIAR Y COMPILAR

1. **Instala el APK** en tu dispositivo Android
2. **Abre la app** y verifica que:
   - ✅ Todos los botones aparecen
   - ✅ Los botones funcionan correctamente
   - ✅ No hay errores en la consola

3. **Si faltan botones**:
   - Revisa la consola del navegador/Android para errores
   - Verifica que copiaste TODOS los archivos de la lista
   - Asegúrate de que recompilaste después de copiar

---

**¡Importante!** Si v0.dev tiene otros archivos modificados que NO están en esta lista, también debes copiarlos para mantener la sincronización completa.

