# Estado de FCM para Android

## Configuración Completada

### ✅ Archivos de Configuración
- `android/app/google-services.json` - Agregado con éxito
- Package name: `com.baadudox.registrojornada`
- Project ID: `registro-jornada-f61b4`

### ✅ Próximos Pasos

1. **Configurar build.gradle**
   - Agregar plugin de Google Services al archivo `android/build.gradle`
   - Agregar dependencias de Firebase al archivo `android/app/build.gradle`
   - Ver ejemplos en `android/build.gradle.example` y `android/app/build.gradle.example`

2. **Sincronizar proyecto Android**
   \`\`\`bash
   npx cap sync android
   \`\`\`

3. **Abrir en Android Studio**
   \`\`\`bash
   npx cap open android
   \`\`\`

4. **Compilar APK**
   - Build > Build Bundle(s) / APK(s) > Build APK(s)
   - O ejecutar: `cd android && ./gradlew assembleDebug`

5. **Probar notificaciones**
   - Instalar APK en dispositivo Android
   - Abrir app y activar notificaciones desde Ajustes
   - Fichar entrada/salida para probar

### Documentación
- Guía completa: `docs/FCM_ANDROID_SETUP.md`
- Resumen: `RESUMEN_FCM_COMPLETO.md`
