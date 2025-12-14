# 🧪 Guía de Pruebas: Crear Centro de Trabajo en Android

## 📋 Checklist de Preparación

### Antes de Empezar
- [ ] APK instalada en dispositivo Android
- [ ] Dispositivo con conexión a internet
- [ ] Usuario administrador configurado
- [ ] Permisos de ubicación concedidos a la app
- [ ] GPS activado en el dispositivo

---

## 🔍 Prueba 1: Método de Ubicación - Dirección

### Pasos:
1. Abrir la app en Android
2. Iniciar sesión como administrador
3. Ir a **Administración** → **Centros de Trabajo**
4. Hacer clic en **"Crear Nuevo Centro"** o botón similar
5. Seleccionar tab **"Dirección"**
6. Completar el formulario:
   - **Nombre**: "Oficina Central"
   - **Dirección**: "Calle Gran Vía 1, Madrid, España"
   - **Distancia máxima**: 100 metros
   - **Días de trabajo**: Lunes a Viernes
   - **Tipo de turno**: Continuo
   - **Inicio mañana**: 09:00
   - **Fin mañana**: 18:00
   - **Horas máximas**: 8
7. Hacer clic en **"Crear Centro de Trabajo"**

### Resultado Esperado:
- ✅ El centro se crea exitosamente
- ✅ Aparece mensaje de éxito
- ✅ El centro aparece en la lista
- ✅ Se puede ver en el mapa de centros

### Posibles Errores:
- ❌ "Usuario no autenticado" → Verificar sesión
- ❌ "Solo los administradores pueden crear" → Verificar rol
- ❌ Error de base de datos → Verificar conexión a Supabase

---

## 📍 Prueba 2: Método de Ubicación - GPS

### Pasos:
1. Abrir formulario de crear centro
2. Seleccionar tab **"GPS"**
3. Hacer clic en **"Obtener mi ubicación"**
4. Conceder permisos si se solicitan
5. Esperar a que se obtenga la ubicación
6. Verificar que aparecen:
   - Latitud y Longitud
   - Dirección obtenida automáticamente
7. Completar el resto del formulario (nombre, días, horarios)
8. Hacer clic en **"Crear Centro de Trabajo"**

### Resultado Esperado:
- ✅ Se obtiene la ubicación GPS correctamente
- ✅ Se muestra latitud y longitud
- ✅ Se obtiene dirección automáticamente (geocodificación)
- ✅ El centro se crea con las coordenadas GPS

### Posibles Errores:
- ❌ "Permiso de ubicación denegado" → Activar permisos en Configuración
- ❌ "Información de ubicación no disponible" → Activar GPS
- ❌ "Tiempo de espera agotado" → Verificar GPS y conexión
- ❌ No se obtiene dirección → Verificar conexión a internet

---

## 🗺️ Prueba 3: Método de Ubicación - Mapa (MapLibre)

### Pasos:
1. Abrir formulario de crear centro
2. Seleccionar tab **"Mapa"**
3. Esperar a que cargue el mapa (puede tardar unos segundos)
4. Verificar que el mapa se muestra correctamente
5. Probar las siguientes acciones:
   - **Hacer clic en el mapa** → El marcador se mueve
   - **Arrastrar el marcador** → Se actualiza la posición
   - **Usar botón de búsqueda** → Buscar "Madrid, España"
   - **Usar botón de ubicación actual** → Ir a tu ubicación GPS
6. Verificar que se actualizan automáticamente:
   - Latitud
   - Longitud
   - Dirección (geocodificación)
7. Completar el resto del formulario
8. Hacer clic en **"Crear Centro de Trabajo"**

### Resultado Esperado:
- ✅ El mapa carga correctamente (MapLibre GL)
- ✅ Se muestran tiles de OpenStreetMap
- ✅ El marcador es arrastrable
- ✅ La búsqueda funciona
- ✅ La geocodificación obtiene direcciones
- ✅ El centro se crea con las coordenadas del mapa

### Posibles Errores:
- ❌ "Cargando mapa..." indefinidamente → Verificar conexión a internet
- ❌ "Error al cargar MapLibre" → Verificar acceso a unpkg.com
- ❌ Mapa en blanco → Verificar conexión a tile.openstreetmap.org
- ❌ No se actualiza la dirección → Verificar conexión a nominatim.openstreetmap.org
- ❌ El mapa no se renderiza → Puede ser problema de visibilidad en tabs

---

## 🔄 Prueba 4: Cambio entre Métodos

### Pasos:
1. Abrir formulario de crear centro
2. Completar datos en tab **"Dirección"**:
   - Nombre: "Centro A"
   - Dirección: "Calle A, 1"
3. Cambiar a tab **"GPS"**
4. Obtener ubicación GPS
5. Cambiar a tab **"Mapa"**
6. Seleccionar ubicación en el mapa
7. Volver a tab **"Dirección"**
8. Verificar que los datos se mantienen o se actualizan correctamente

### Resultado Esperado:
- ✅ Los datos se sincronizan entre tabs
- ✅ Las coordenadas se actualizan cuando cambias de método
- ✅ La dirección se mantiene o se actualiza según el método

---

## ✅ Prueba 5: Validaciones del Formulario

### Pasos:
1. Abrir formulario de crear centro
2. Intentar crear sin completar campos requeridos:
   - Sin nombre → Debe mostrar error
   - Sin dirección (método dirección) → Debe mostrar error
   - Sin coordenadas (método GPS/Mapa) → Debe mostrar error
   - Sin días de trabajo → Debe mostrar error
3. Probar con datos inválidos:
   - Nombre vacío (solo espacios)
   - Distancia máxima negativa
   - Horas máximas negativas

### Resultado Esperado:
- ✅ Se muestran mensajes de error apropiados
- ✅ No se permite crear sin datos requeridos
- ✅ Los campos numéricos validan valores negativos

---

## 🎯 Prueba 6: Configuración Completa

### Pasos:
1. Crear un centro con configuración completa:
   - **Nombre**: "Sucursal Norte"
   - **Método**: Mapa (seleccionar en mapa)
   - **Distancia máxima**: 150 metros
   - **Días**: Lunes, Miércoles, Viernes
   - **Tipo de turno**: Partido
   - **Inicio mañana**: 08:00
   - **Fin mañana**: 13:00
   - **Inicio tarde**: 14:00
   - **Fin tarde**: 18:00
   - **Horas máximas**: 8.5
   - **Estado**: Activo
2. Crear el centro
3. Verificar en la lista que aparece correctamente
4. Editar el centro y verificar que los datos se cargan correctamente

### Resultado Esperado:
- ✅ Todos los campos se guardan correctamente
- ✅ El turno partido guarda horarios de mañana y tarde
- ✅ Los días seleccionados se guardan correctamente
- ✅ El centro aparece en la lista con todos los datos

---

## 🐛 Prueba 7: Casos Especiales

### 7.1 Sin Conexión a Internet
1. Desactivar WiFi y datos móviles
2. Intentar crear centro con método **Mapa**
3. Intentar obtener ubicación GPS
4. Intentar buscar dirección

**Resultado Esperado:**
- ⚠️ El mapa no carga (esperado)
- ⚠️ GPS puede funcionar (usa GPS del dispositivo)
- ⚠️ Búsqueda no funciona (esperado)

### 7.2 Permisos Denegados
1. Denegar permisos de ubicación en Configuración
2. Intentar usar método **GPS**
3. Intentar usar botón de ubicación en **Mapa**

**Resultado Esperado:**
- ⚠️ Se muestra mensaje de error apropiado
- ⚠️ Se solicita permiso si es posible

### 7.3 Mapa en Tab Oculto
1. Abrir formulario
2. Ir a tab **Mapa** (sin hacer clic aún)
3. Completar otros campos primero
4. Luego ir a tab **Mapa**

**Resultado Esperado:**
- ✅ El mapa se carga cuando el tab se hace visible
- ✅ Se renderiza correctamente

---

## 📊 Resumen de Pruebas

| Prueba | Método | Estado | Notas |
|--------|--------|--------|-------|
| 1. Dirección | Manual | ⬜ | Básico |
| 2. GPS | Geolocalización | ⬜ | Requiere permisos |
| 3. Mapa | MapLibre | ⬜ | Requiere internet |
| 4. Cambio métodos | Todos | ⬜ | Sincronización |
| 5. Validaciones | Formulario | ⬜ | Errores |
| 6. Configuración completa | Todos | ⬜ | Datos completos |
| 7. Casos especiales | Varios | ⬜ | Edge cases |

---

## 🔧 Comandos Útiles para Debug

### Ver logs en Android:
```bash
# Conectar dispositivo
adb devices

# Ver logs de la app
adb logcat | grep -i "v0\|MapLibre\|Leaflet\|capacitor"
```

### Verificar permisos:
```bash
# Ver permisos de la app
adb shell dumpsys package com.baadudox.registrojornada | grep permission
```

### Verificar conexión:
```bash
# Verificar que la app puede acceder a internet
adb shell ping -c 3 unpkg.com
adb shell ping -c 3 tile.openstreetmap.org
```

---

## ✅ Criterios de Éxito

La funcionalidad funciona correctamente si:
- ✅ Se pueden crear centros con los 3 métodos de ubicación
- ✅ El mapa MapLibre carga y funciona en Android
- ✅ La geocodificación obtiene direcciones correctamente
- ✅ Las validaciones funcionan
- ✅ Los datos se guardan correctamente en Supabase
- ✅ Los centros aparecen en la lista después de crearlos

---

## 📝 Notas Adicionales

- **MapLibre en Android**: Usa CDN de unpkg.com, requiere conexión estable
- **Geocodificación**: Usa Nominatim de OpenStreetMap (gratuito, puede tener límites de rate)
- **GPS**: Funciona mejor con GPS activado y al aire libre
- **Permisos**: Android puede pedir permisos en tiempo de ejecución

---

**Fecha de creación**: $(Get-Date -Format "yyyy-MM-dd")
**Versión de la app**: 2.8.0










