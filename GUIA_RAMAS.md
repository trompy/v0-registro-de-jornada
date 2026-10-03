# Guía de Trabajo con Ramas Git

## Estado Actual

- **Rama `main`**: Contiene la configuración que funciona correctamente (versión 2.8.0)
- **Rama `desarrollo`**: Rama actual donde puedes hacer cambios sin riesgo

## Comandos Útiles

### Ver en qué rama estás
```bash
git branch
```
La rama actual tiene un asterisco (*)

### Cambiar de rama

**Volver a la configuración que funciona:**
```bash
git checkout main
```

**Volver a la rama de desarrollo:**
```bash
git checkout desarrollo
```

### Guardar cambios en la rama actual

```bash
git add .
git commit -m "Descripción de los cambios"
```

### Fusionar cambios cuando todo funcione

Cuando hayas probado y confirmado que los cambios funcionan:

```bash
# 1. Cambiar a la rama principal
git checkout main

# 2. Fusionar los cambios de desarrollo
git merge desarrollo

# 3. Subir los cambios a GitHub
git push origin main
```

### Descartar cambios y volver al estado anterior

Si algo sale mal y quieres descartar todos los cambios:

```bash
# Descartar cambios no guardados
git checkout -- .

# O volver al último commit
git reset --hard HEAD
```

### Ver diferencias entre ramas

```bash
# Ver qué cambios hay en desarrollo que no están en main
git diff main..desarrollo
```

## Flujo de Trabajo Recomendado

1. **Hacer cambios en `desarrollo`**
   - Trabaja normalmente en la rama `desarrollo`
   - Haz commits frecuentes

2. **Probar los cambios**
   - Compila el APK: `npm run cap:build`
   - Prueba que todo funcione

3. **Si todo funciona bien:**
   - Fusiona a `main`: `git checkout main && git merge desarrollo`
   - Sube a GitHub: `git push origin main`

4. **Si algo sale mal:**
   - Puedes volver a `main` en cualquier momento: `git checkout main`
   - La configuración que funciona siempre estará disponible

## Ventajas

✅ **Seguridad**: La configuración que funciona está protegida en `main`
✅ **Experimento libremente**: Puedes probar cambios sin miedo
✅ **Fácil de revertir**: Solo cambia de rama si algo falla
✅ **Historial limpio**: Los cambios experimentales no afectan `main` hasta que los fusiones



