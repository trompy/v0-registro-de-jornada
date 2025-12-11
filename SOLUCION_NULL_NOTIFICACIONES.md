# 🔧 Solución: Resultados NULL en Verificación de Notificaciones Push

**Problema**: Al ejecutar los comandos de verificación, obtuviste `null`.

Esto significa que **algo no está configurado correctamente**. Aquí están las soluciones para cada caso:

---

## 🔍 CASO 1: Triggers dan NULL o no existen

### Verificación:
```sql
SELECT trigger_name, event_manipulation 
FROM information_schema.triggers 
WHERE event_object_table = 'time_records';
```

### Si no hay resultados o da NULL:

**Solución**: Ejecutar el SQL de triggers en Supabase.

**Pasos**:

1. **Ve a Supabase Dashboard** → SQL Editor

2. **Elige UNO de estos archivos SQL** (NO ambos, elige solo uno):

   **Opción A**: Usar `database-triggers.sql` (recomendado)
   - Llama a Edge Function: `send-fcm-notification`
   - Más completo, incluye lógica de admins

   **Opción B**: Usar `create_fcm_trigger.sql`
   - Llama a Edge Function: `send-clock-notification`
   - Más simple

3. **Copia y pega el contenido** del archivo elegido en SQL Editor

4. **Ejecuta el SQL**

5. **Verifica que se crearon**:
   ```sql
   SELECT trigger_name, event_manipulation 
   FROM information_schema.triggers 
   WHERE event_object_table = 'time_records';
   ```

---

## 🔍 CASO 2: Extensión `net` da NULL

### Verificación:
```sql
SELECT * FROM pg_extension WHERE extname = 'net';
```

### Si no hay resultados:

**Solución**: Habilitar la extensión `net`.

**Pasos**:

1. **Ve a Supabase Dashboard** → SQL Editor

2. **Ejecuta**:
   ```sql
   CREATE EXTENSION IF NOT EXISTS net;
   ```

3. **Verifica**:
   ```sql
   SELECT * FROM pg_extension WHERE extname = 'net';
   ```

**⚠️ NOTA**: Si da error de permisos, necesitas permisos de superusuario. En Supabase, normalmente debería funcionar.

---

## 🔍 CASO 3: Variables de Configuración dan NULL

### Verificación:
```sql
SELECT current_setting('app.supabase_url', true);
SELECT current_setting('app.supabase_service_role_key', true);
```

### Si dan NULL:

**Solución**: Configurar las variables.

**Pasos**:

1. **Obtén tu URL de Supabase**:
   - Ve a Supabase Dashboard → Settings → API
   - Copia "Project URL" (ejemplo: `https://xxxxx.supabase.co`)

2. **Obtén tu Service Role Key**:
   - En la misma página, copia "service_role" key (la que empieza con `eyJ...`)
   - ⚠️ **IMPORTANTE**: Esta es una clave privada, no la compartas

3. **Ve a SQL Editor** y ejecuta (reemplaza con tus valores):
   ```sql
   -- Configurar URL de Supabase
   ALTER DATABASE postgres SET app.supabase_url = 'https://TU-PROYECTO.supabase.co';
   
   -- Configurar Service Role Key
   ALTER DATABASE postgres SET app.supabase_service_role_key = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...';
   ```

4. **Verifica**:
   ```sql
   SELECT current_setting('app.supabase_url', true);
   SELECT current_setting('app.supabase_service_role_key', true);
   ```

**⚠️ NOTA**: Si `ALTER DATABASE` no funciona, prueba con:
```sql
-- Alternativa si ALTER DATABASE no funciona
SELECT set_config('app.supabase_url', 'https://TU-PROYECTO.supabase.co', false);
SELECT set_config('app.supabase_service_role_key', 'tu-service-role-key', false);
```

---

## 🔍 CASO 4: Tokens FCM dan NULL o no hay resultados

### Verificación:
```sql
SELECT ft.*, p.full_name, p.role
FROM fcm_tokens ft
JOIN profiles p ON p.id = ft.user_id
WHERE p.role = 'admin' AND ft.is_active = true;
```

### Si no hay resultados:

**Solución**: Activar notificaciones push desde la app.

**Pasos**:

1. **Abre la app** (web o Android)

2. **Inicia sesión como administrador**

3. **Ve a la página de empleado** (aunque seas admin, ve a esa página)

4. **Selecciona el tab "Ajustes"**

5. **Busca el componente de notificaciones push**:
   - Si estás en Android: Verás "Notificaciones Push (Android)"
   - Si estás en Web: Verás "Notificaciones Push (Web)"

6. **Haz click en "Activar Notificaciones Push"** o "Activar"

7. **Concede los permisos** cuando se soliciten

8. **Verifica que se guardó el token**:
   ```sql
   SELECT * FROM fcm_tokens 
   WHERE user_id = auth.uid() AND is_active = true;
   ```

**Si el componente no aparece**:
- Verifica que estés en la página correcta (`/employee`)
- Verifica que el componente esté renderizado (línea 282 de `app/employee/page.tsx`)

---

## 🔍 CASO 5: Tu rol da NULL o no eres admin

### Verificación:
```sql
SELECT id, full_name, role, company_id
FROM profiles
WHERE id = auth.uid();
```

### Si `role` no es 'admin':

**Solución**: Actualizar tu rol a admin.

**Pasos**:

1. **Ve a Supabase Dashboard** → Table Editor → `profiles`

2. **Busca tu usuario** (por email o ID)

3. **Edita el campo `role`** y cámbialo a `admin`

4. **Guarda los cambios**

5. **Verifica**:
   ```sql
   SELECT id, full_name, role, company_id
   FROM profiles
   WHERE id = auth.uid();
   ```

---

## 🔍 CASO 6: Tabla `fcm_tokens` no existe

### Verificación:
```sql
SELECT table_name 
FROM information_schema.tables 
WHERE table_schema = 'public' 
  AND table_name = 'fcm_tokens';
```

### Si no existe:

**Solución**: Crear la tabla.

**Pasos**:

1. **Ve a Supabase Dashboard** → SQL Editor

2. **Ejecuta el script** `scripts/add_fcm_tokens_v1.sql`:
   - Copia todo el contenido del archivo
   - Pégalo en SQL Editor
   - Ejecuta

3. **Verifica**:
   ```sql
   SELECT table_name 
   FROM information_schema.tables 
   WHERE table_schema = 'public' 
     AND table_name = 'fcm_tokens';
   ```

---

## 📋 CHECKLIST COMPLETO DE SOLUCIÓN

Ejecuta estos pasos en orden:

### Paso 1: Verificar y crear tabla `fcm_tokens`
```sql
-- Verificar si existe
SELECT table_name FROM information_schema.tables 
WHERE table_name = 'fcm_tokens';

-- Si no existe, ejecutar scripts/add_fcm_tokens_v1.sql
```

### Paso 2: Habilitar extensión `net`
```sql
CREATE EXTENSION IF NOT EXISTS net;
```

### Paso 3: Configurar variables
```sql
-- Reemplaza con tus valores reales
ALTER DATABASE postgres SET app.supabase_url = 'https://TU-PROYECTO.supabase.co';
ALTER DATABASE postgres SET app.supabase_service_role_key = 'tu-service-role-key';
```

### Paso 4: Crear triggers
- Ejecuta `supabase/functions/database-triggers.sql` en SQL Editor

### Paso 5: Verificar tu rol
```sql
SELECT role FROM profiles WHERE id = auth.uid();
-- Si no es 'admin', actualízalo
```

### Paso 6: Activar notificaciones desde la app
- Abre la app → Tab "Ajustes" → Activar notificaciones push

### Paso 7: Verificar token guardado
```sql
SELECT * FROM fcm_tokens 
WHERE user_id = auth.uid() AND is_active = true;
```

---

## 🎯 ORDEN RECOMENDADO DE SOLUCIÓN

1. **Primero**: Habilitar extensión `net`
2. **Segundo**: Configurar variables de configuración
3. **Tercero**: Crear triggers
4. **Cuarto**: Verificar/actualizar tu rol a admin
5. **Quinto**: Activar notificaciones desde la app
6. **Sexto**: Verificar que el token se guardó

---

## ⚠️ IMPORTANTE

**NO MODIFIQUÉ NADA** - Este documento solo contiene las soluciones.

Una vez que ejecutes estos pasos, las notificaciones deberían funcionar.

---

**¿Qué específicamente te dio NULL?** Comparte el resultado y te ayudo a solucionarlo paso a paso.

