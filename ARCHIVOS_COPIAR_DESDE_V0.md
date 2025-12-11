# 📋 Archivos a Copiar desde v0

## 🔴 ARCHIVOS CRÍTICOS (Modificados en esta sesión)

### 1. **Notificaciones Push - FCM Nativo**
**Archivo**: `lib/fcm-native.ts`
- ✅ Corregido bug del contexto `this` en el listener
- ✅ Corregido campo `platform` → `device_type`
- ✅ Guarda `company_id` correctamente

### 2. **Notificaciones Admin - Botón Campanita**
**Archivo**: `components/admin/admin-notifications.tsx`
- ✅ Inicialización automática de FCM (Android y Web)
- ✅ Registro automático de token cuando el admin abre el panel
- ✅ Funciona cuando la app está cerrada

### 3. **Inicializador FCM Android**
**Archivo**: `components/fcm-native-initializer.tsx`
- ✅ Inicialización automática al abrir la app
- ✅ Verificación de permisos existentes
- ✅ Registro automático si tiene permisos

### 4. **Edge Function - Envío de Notificaciones**
**Archivo**: `supabase/functions/send-fcm-notification/index.ts`
- ✅ Logging mejorado para diagnóstico
- ✅ Payload con `priority: "high"` para Android
- ✅ Validación de `FIREBASE_SERVER_KEY`
- ✅ Mejor manejo de errores

---

## 🟡 ARCHIVOS IMPORTANTES (Modificados anteriormente)

### 5. **Validación de Horarios**
**Archivo**: `components/clock-in-out-card.tsx`
- ✅ Validación estricta de horarios de trabajo
- ✅ No permite fichar fuera de horario
- ✅ Conversión de tiempo a minutos para comparación precisa

### 6. **Panel Admin - Actualización en Tiempo Real**
**Archivo**: `app/admin/page.tsx`
- ✅ Suscripción a cambios en `time_records`
- ✅ Actualización automática sin refrescar
- ✅ Debounce para evitar múltiples refrescos

### 7. **Permisos Android**
**Archivo**: `lib/permissions.ts`
- ✅ Solicitud correcta de permisos de notificaciones push
- ✅ Solicitud de permisos de ubicación en segundo plano
- ✅ Guía para abrir configuración manual

### 8. **Android Manifest**
**Archivo**: `android/app/src/main/AndroidManifest.xml`
- ✅ Permisos de ubicación en segundo plano
- ✅ Permisos de notificaciones push
- ✅ Permisos de foreground service

---

## 📝 INSTRUCCIONES PARA COPIAR

### Opción 1: Copiar desde v0.dev (Recomendado)

1. **Abre v0.dev** en tu navegador
2. **Para cada archivo de la lista**:
   - Abre el archivo en v0
   - Copia TODO el contenido
   - Pégalo en el archivo correspondiente en tu proyecto local
   - Guarda el archivo

### Opción 2: Descargar desde v0

1. En v0.dev, descarga los archivos modificados
2. Reemplaza los archivos en tu proyecto local con los descargados

---

## ✅ CHECKLIST DE ARCHIVOS

Copia estos archivos desde v0:

- [ ] `lib/fcm-native.ts`
- [ ] `components/admin/admin-notifications.tsx`
- [ ] `components/fcm-native-initializer.tsx`
- [ ] `supabase/functions/send-fcm-notification/index.ts`
- [ ] `components/clock-in-out-card.tsx` (si lo modificaste en v0)
- [ ] `app/admin/page.tsx` (si lo modificaste en v0)
- [ ] `lib/permissions.ts` (si lo modificaste en v0)
- [ ] `android/app/src/main/AndroidManifest.xml` (si lo modificaste en v0)

---

## 🔄 DESPUÉS DE COPIAR

Una vez que hayas copiado los archivos:

1. **Compila Next.js**:
   ```powershell
   npm run build
   ```

2. **Sincroniza con Android**:
   ```powershell
   Copy-Item -Path "out\*" -Destination "android\app\src\main\assets\public\" -Recurse -Force
   ```

3. **Compila APK desde cero**:
   ```powershell
   cd android
   .\gradlew.bat clean assembleDebug
   ```

---

## ⚠️ NOTA IMPORTANTE

**Si v0 tiene cambios que NO están en esta lista**, también cópialos. Esta lista solo incluye los archivos que **sabemos que fueron modificados** en esta sesión.

**Si modificaste otros archivos en v0**, también debes copiarlos para mantener la sincronización.

