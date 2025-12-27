# Configuración de Notificaciones Locales de Capacitor

Para que las notificaciones funcionen correctamente en segundo plano, necesitas instalar el plugin de notificaciones locales de Capacitor.

## 1. Instalar el plugin

\`\`\`bash
npm install @capacitor/local-notifications
npx cap sync
\`\`\`

## 2. Configurar permisos en Android

El `AndroidManifest.xml` ya debe tener el permiso `POST_NOTIFICATIONS`. Verifica que esté presente:

\`\`\`xml
<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
\`\`\`

## 3. Configurar icono de notificación (Opcional pero recomendado)

Para que las notificaciones se vean bien en Android, crea un icono de notificación:

1. Crea un icono blanco sobre fondo transparente (24x24dp)
2. Guárdalo en: `android/app/src/main/res/drawable/ic_stat_icon_config_sample.png`
3. O usa Android Studio: **File > New > Image Asset > Notification Icons**

## 4. Sincronizar y recompilar

\`\`\`bash
npx cap sync android
\`\`\`

Luego en Android Studio:
- **Build > Clean Project**
- **Build > Rebuild Project**
- **Build APK**

## 5. Verificar funcionamiento

Las notificaciones ahora funcionarán:
- ✅ Cuando la app está abierta
- ✅ Cuando la app está en segundo plano
- ✅ Cuando la app está cerrada (si el rastreo nativo está activo)

## Solución de problemas

Si las notificaciones no aparecen:
1. Verifica que los permisos estén concedidos en Configuración del dispositivo
2. Asegúrate de que las notificaciones de la app no estén bloqueadas
3. Revisa los logs con `adb logcat` para ver errores
