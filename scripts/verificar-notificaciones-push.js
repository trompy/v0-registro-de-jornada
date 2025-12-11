#!/usr/bin/env node

/**
 * Script de verificación de notificaciones push en la APK
 * Verifica el estado de la configuración de FCM para Android
 */

const fs = require('fs');
const path = require('path');

console.log('🔍 Verificando configuración de notificaciones push...\n');

const checks = {
  passed: [],
  failed: [],
  warnings: []
};

// 1. Verificar google-services.json
const googleServicesPath = path.join(__dirname, '../android/app/google-services.json');
if (fs.existsSync(googleServicesPath)) {
  try {
    const content = JSON.parse(fs.readFileSync(googleServicesPath, 'utf8'));
    checks.passed.push('✅ google-services.json existe');
    
    // Verificar estructura básica
    if (content.project_info && content.project_info.project_id) {
      checks.passed.push(`✅ google-services.json válido (Project ID: ${content.project_info.project_id})`);
    } else {
      checks.warnings.push('⚠️  google-services.json existe pero estructura puede ser incorrecta');
    }
  } catch (e) {
    checks.failed.push('❌ google-services.json existe pero no es válido JSON');
  }
} else {
  checks.failed.push('❌ google-services.json NO EXISTE (crítico para Android)');
  checks.warnings.push('⚠️  Sin este archivo, las notificaciones push NO funcionarán');
}

// 2. Verificar build.gradle (raíz)
const buildGradlePath = path.join(__dirname, '../android/build.gradle');
if (fs.existsSync(buildGradlePath)) {
  const content = fs.readFileSync(buildGradlePath, 'utf8');
  if (content.includes('google-services')) {
    checks.passed.push('✅ Plugin Google Services configurado en build.gradle');
  } else {
    checks.failed.push('❌ Plugin Google Services NO configurado en build.gradle');
  }
} else {
  checks.failed.push('❌ android/build.gradle no encontrado');
}

// 3. Verificar app/build.gradle
const appBuildGradlePath = path.join(__dirname, '../android/app/build.gradle');
if (fs.existsSync(appBuildGradlePath)) {
  const content = fs.readFileSync(appBuildGradlePath, 'utf8');
  if (content.includes('google-services')) {
    checks.passed.push('✅ Plugin Google Services aplicado en app/build.gradle');
  } else {
    checks.warnings.push('⚠️  Plugin Google Services no aplicado en app/build.gradle (puede ser condicional)');
  }
} else {
  checks.failed.push('❌ android/app/build.gradle no encontrado');
}

// 4. Verificar capacitor.config.ts
const capacitorConfigPath = path.join(__dirname, '../capacitor.config.ts');
if (fs.existsSync(capacitorConfigPath)) {
  const content = fs.readFileSync(capacitorConfigPath, 'utf8');
  if (content.includes('PushNotifications')) {
    checks.passed.push('✅ PushNotifications configurado en capacitor.config.ts');
  } else {
    checks.failed.push('❌ PushNotifications NO configurado en capacitor.config.ts');
  }
} else {
  checks.failed.push('❌ capacitor.config.ts no encontrado');
}

// 5. Verificar archivos de código FCM
const fcmNativePath = path.join(__dirname, '../lib/fcm-native.ts');
if (fs.existsSync(fcmNativePath)) {
  checks.passed.push('✅ lib/fcm-native.ts existe');
} else {
  checks.failed.push('❌ lib/fcm-native.ts no encontrado');
}

const fcmInitializerPath = path.join(__dirname, '../components/fcm-native-initializer.tsx');
if (fs.existsSync(fcmInitializerPath)) {
  checks.passed.push('✅ components/fcm-native-initializer.tsx existe');
} else {
  checks.failed.push('❌ components/fcm-native-initializer.tsx no encontrado');
}

// 6. Verificar package.json
const packageJsonPath = path.join(__dirname, '../package.json');
if (fs.existsSync(packageJsonPath)) {
  const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
  const deps = { ...packageJson.dependencies, ...packageJson.devDependencies };
  
  if (deps['@capacitor/push-notifications']) {
    checks.passed.push(`✅ @capacitor/push-notifications instalado (${deps['@capacitor/push-notifications']})`);
  } else {
    checks.failed.push('❌ @capacitor/push-notifications NO instalado');
  }
  
  if (deps['firebase']) {
    checks.passed.push(`✅ firebase instalado (${deps['firebase']})`);
  } else {
    checks.failed.push('❌ firebase NO instalado');
  }
} else {
  checks.failed.push('❌ package.json no encontrado');
}

// 7. Verificar AndroidManifest.xml
const manifestPath = path.join(__dirname, '../android/app/src/main/AndroidManifest.xml');
if (fs.existsSync(manifestPath)) {
  const content = fs.readFileSync(manifestPath, 'utf8');
  if (content.includes('INTERNET')) {
    checks.passed.push('✅ Permiso INTERNET en AndroidManifest.xml');
  } else {
    checks.warnings.push('⚠️  Permiso INTERNET no encontrado en AndroidManifest.xml');
  }
} else {
  checks.warnings.push('⚠️  AndroidManifest.xml no encontrado (puede estar en build/)');
}

// 8. Verificar variables de entorno (solo estructura, no valores)
const envExamplePath = path.join(__dirname, '../.env.example');
const envLocalPath = path.join(__dirname, '../.env.local');
const envPath = path.join(__dirname, '../.env');

let envFile = null;
if (fs.existsSync(envLocalPath)) envFile = envLocalPath;
else if (fs.existsSync(envPath)) envFile = envPath;

if (envFile) {
  const content = fs.readFileSync(envFile, 'utf8');
  const requiredVars = [
    'NEXT_PUBLIC_FIREBASE_API_KEY',
    'NEXT_PUBLIC_FIREBASE_PROJECT_ID',
    'NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID',
    'NEXT_PUBLIC_FIREBASE_VAPID_KEY'
  ];
  
  const foundVars = requiredVars.filter(v => content.includes(v));
  if (foundVars.length === requiredVars.length) {
    checks.passed.push(`✅ Variables de entorno Firebase encontradas (${foundVars.length}/${requiredVars.length})`);
  } else {
    checks.warnings.push(`⚠️  Algunas variables de entorno faltan (${foundVars.length}/${requiredVars.length})`);
  }
} else {
  checks.warnings.push('⚠️  Archivo .env no encontrado (variables pueden estar en Vercel)');
}

// Mostrar resultados
console.log('📊 RESULTADOS DE VERIFICACIÓN\n');
console.log('='.repeat(50));

if (checks.passed.length > 0) {
  console.log('\n✅ PASADOS:');
  checks.passed.forEach(check => console.log(`  ${check}`));
}

if (checks.warnings.length > 0) {
  console.log('\n⚠️  ADVERTENCIAS:');
  checks.warnings.forEach(check => console.log(`  ${check}`));
}

if (checks.failed.length > 0) {
  console.log('\n❌ FALLIDOS:');
  checks.failed.forEach(check => console.log(`  ${check}`));
}

console.log('\n' + '='.repeat(50));

// Resumen
const total = checks.passed.length + checks.warnings.length + checks.failed.length;
const passedCount = checks.passed.length;
const failedCount = checks.failed.length;
const warningCount = checks.warnings.length;

console.log(`\n📈 RESUMEN:`);
console.log(`  Total verificaciones: ${total}`);
console.log(`  ✅ Pasados: ${passedCount}`);
console.log(`  ⚠️  Advertencias: ${warningCount}`);
console.log(`  ❌ Fallidos: ${failedCount}`);

// Estado general
console.log('\n🎯 ESTADO GENERAL:');
if (failedCount === 0 && warningCount === 0) {
  console.log('  ✅ TODO CORRECTO - Las notificaciones push deberían funcionar');
} else if (failedCount === 0) {
  console.log('  ⚠️  CONFIGURACIÓN PARCIAL - Revisa las advertencias');
} else {
  console.log('  ❌ CONFIGURACIÓN INCOMPLETA - Corrige los errores críticos');
  
  // Verificar si el error crítico es google-services.json
  if (checks.failed.some(f => f.includes('google-services.json'))) {
    console.log('\n🔧 ACCIÓN REQUERIDA:');
    console.log('  1. Ve a Firebase Console: https://console.firebase.google.com');
    console.log('  2. Selecciona tu proyecto');
    console.log('  3. Agrega app Android (package: com.baadudox.registrojornada)');
    console.log('  4. Descarga google-services.json');
    console.log('  5. Copia a: android/app/google-services.json');
    console.log('  6. Ejecuta: npm run cap:sync');
  }
}

console.log('\n');

