const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

console.log('🔄 FORZANDO REBUILD COMPLETO PARA ANDROID...\n');

// Función para eliminar directorio recursivamente
function removeDir(dir) {
  if (fs.existsSync(dir)) {
    console.log(`🗑️  Eliminando: ${dir}`);
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

// Función para copiar directorio recursivamente
function copyDir(src, dest) {
  if (!fs.existsSync(src)) {
    console.error(`❌ Source not found: ${src}`);
    return;
  }

  if (!fs.existsSync(dest)) {
    fs.mkdirSync(dest, { recursive: true });
  }

  const entries = fs.readdirSync(src, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDir(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

try {
  // 1. Limpiar directorio out completamente
  console.log('📦 Paso 1: Limpiando directorio out...');
  const outDir = path.join(__dirname, '..', 'out');
  if (fs.existsSync(outDir)) {
    removeDir(outDir);
  }
  fs.mkdirSync(outDir, { recursive: true });
  console.log('✓ Directorio out limpiado\n');

  // 2. Limpiar directorio de assets de Android completamente
  console.log('📦 Paso 2: Limpiando assets de Android...');
  const androidAssetsDir = path.join(__dirname, '..', 'android', 'app', 'src', 'main', 'assets', 'public');
  if (fs.existsSync(androidAssetsDir)) {
    removeDir(androidAssetsDir);
  }
  fs.mkdirSync(androidAssetsDir, { recursive: true });
  console.log('✓ Assets de Android limpiados\n');

  // 3. Limpiar build de Next.js
  console.log('📦 Paso 3: Limpiando build de Next.js...');
  const nextDir = path.join(__dirname, '..', '.next');
  if (fs.existsSync(nextDir)) {
    removeDir(nextDir);
  }
  console.log('✓ Build de Next.js limpiado\n');

  // 4. Ejecutar build completo
  console.log('📦 Paso 4: Ejecutando build completo...');
  execSync('node scripts/build-for-capacitor.js', { stdio: 'inherit' });
  console.log('✓ Build completado\n');

  // 5. Verificar que out tiene archivos
  console.log('📦 Paso 5: Verificando archivos en out...');
  const outFiles = fs.readdirSync(outDir);
  if (outFiles.length === 0) {
    throw new Error('❌ El directorio out está vacío después del build');
  }
  const outSize = fs.readdirSync(outDir, { withFileTypes: true })
    .filter(dirent => dirent.isFile())
    .reduce((total, file) => {
      const filePath = path.join(outDir, file.name);
      return total + fs.statSync(filePath).size;
    }, 0);
  console.log(`✓ Encontrados ${outFiles.length} archivos/directorios en out (${(outSize / 1024 / 1024).toFixed(2)} MB)\n`);

  // 6. Sincronizar con Capacitor (esto copiará desde out a android)
  console.log('📦 Paso 6: Sincronizando con Capacitor...');
  execSync('npx cap sync android', { stdio: 'inherit' });
  console.log('✓ Sincronización completada\n');

  // 7. Verificar que los archivos se copiaron a Android
  console.log('📦 Paso 7: Verificando archivos en Android...');
  if (!fs.existsSync(androidAssetsDir)) {
    throw new Error('❌ El directorio de assets de Android no existe después de sync');
  }
  const androidFiles = fs.readdirSync(androidAssetsDir);
  if (androidFiles.length === 0) {
    throw new Error('❌ El directorio de assets de Android está vacío después de sync');
  }
  const androidSize = fs.readdirSync(androidAssetsDir, { withFileTypes: true })
    .filter(dirent => dirent.isFile())
    .reduce((total, file) => {
      const filePath = path.join(androidAssetsDir, file.name);
      return total + fs.statSync(filePath).size;
    }, 0);
  console.log(`✓ Encontrados ${androidFiles.length} archivos/directorios en Android (${(androidSize / 1024 / 1024).toFixed(2)} MB)\n`);

  // 8. Comparar tamaños
  console.log('📦 Paso 8: Comparando tamaños...');
  const outTotalSize = getDirSize(outDir);
  const androidTotalSize = getDirSize(androidAssetsDir);
  console.log(`  out: ${(outTotalSize / 1024 / 1024).toFixed(2)} MB`);
  console.log(`  android: ${(androidTotalSize / 1024 / 1024).toFixed(2)} MB`);
  
  if (Math.abs(outTotalSize - androidTotalSize) > 1024 * 100) { // Más de 100KB de diferencia
    console.warn('⚠️  ADVERTENCIA: Hay una diferencia significativa en los tamaños');
  } else {
    console.log('✓ Los tamaños coinciden\n');
  }

  // 9. Limpiar build de Android
  console.log('📦 Paso 9: Limpiando build de Android...');
  const androidBuildDir = path.join(__dirname, '..', 'android', 'app', 'build');
  if (fs.existsSync(androidBuildDir)) {
    removeDir(androidBuildDir);
  }
  console.log('✓ Build de Android limpiado\n');

  console.log('✅ REBUILD COMPLETO FINALIZADO CON ÉXITO');
  console.log('\n📱 Ahora puedes compilar la APK con:');
  console.log('   cd android && .\\gradlew.bat clean assembleDebug');

} catch (error) {
  console.error('\n❌ ERROR:', error.message);
  process.exit(1);
}

function getDirSize(dir) {
  let size = 0;
  if (!fs.existsSync(dir)) return 0;
  
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      size += getDirSize(fullPath);
    } else {
      size += fs.statSync(fullPath).size;
    }
  }
  return size;
}















