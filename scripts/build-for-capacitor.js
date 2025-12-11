const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

console.log('Building for Capacitor...');

// 0. Actualizar versión desde package.json
console.log('Step 0: Updating version from package.json...');
try {
  const packageJsonPath = path.join(__dirname, '..', 'package.json');
  const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
  const version = packageJson.version;
  
  const versionFilePath = path.join(__dirname, '..', 'lib', 'version.ts');
  const versionContent = `// Versión de la aplicación
// Se actualiza automáticamente desde package.json
export const APP_VERSION = "${version}"
`;
  
  fs.writeFileSync(versionFilePath, versionContent);
  console.log(`✓ Version updated to ${version}`);
} catch (error) {
  console.error('Failed to update version:', error.message);
  process.exit(1);
}

// 0. Pre-build: mover directorios con Server Actions
console.log('Step 0: Preparing build (moving Server Actions directories)...');
try {
  execSync('node scripts/pre-build.js', { stdio: 'inherit' });
} catch (error) {
  console.error('Pre-build failed:', error.message);
  process.exit(1);
}

// 1. Build con exportación estática
console.log('Step 1: Building Next.js with static export...');
process.env.BUILD_FOR_CAPACITOR = 'true';
try {
  execSync('npm run build', { stdio: 'inherit', env: { ...process.env, BUILD_FOR_CAPACITOR: 'true' } });
  console.log('✓ Build completed successfully');
} catch (error) {
  console.error('Build failed:', error.message);
  // Restaurar directorios antes de salir
  try {
    execSync('node scripts/post-build.js', { stdio: 'inherit' });
  } catch (restoreError) {
    console.error('Failed to restore directories:', restoreError.message);
  }
  process.exit(1);
}

// 2. Crear directorio out si no existe
const outDir = path.join(__dirname, '..', 'out');
if (!fs.existsSync(outDir)) {
  fs.mkdirSync(outDir, { recursive: true });
}

// 3. Copiar archivos HTML desde .next/server/app a out
const nextServerApp = path.join(__dirname, '..', '.next', 'server', 'app');
const copyHtmlFiles = (src, dest) => {
  if (!fs.existsSync(src)) {
    console.log(`Source not found: ${src}`);
    return;
  }

  const entries = fs.readdirSync(src, { withFileTypes: true });
  
  for (const entry of entries) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);

    if (entry.isDirectory()) {
      if (!fs.existsSync(destPath)) {
        fs.mkdirSync(destPath, { recursive: true });
      }
      copyHtmlFiles(srcPath, destPath);
    } else if (entry.name.endsWith('.html')) {
      fs.copyFileSync(srcPath, destPath);
    }
  }
};

// Copiar HTMLs
console.log('Step 2: Copying HTML files...');
copyHtmlFiles(nextServerApp, outDir);

// 4. Copiar archivos estáticos
console.log('Step 3: Copying static files...');
const nextStatic = path.join(__dirname, '..', '.next', 'static');
const outStatic = path.join(outDir, '_next', 'static');

if (fs.existsSync(nextStatic)) {
  const copyDir = (src, dest) => {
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
  };
  copyDir(nextStatic, outStatic);
}

// 5. Asegurar index.html
const indexPath = path.join(outDir, 'index.html');
if (!fs.existsSync(indexPath)) {
  const appIndex = path.join(outDir, 'app', 'index.html');
  if (fs.existsSync(appIndex)) {
    fs.copyFileSync(appIndex, indexPath);
  } else {
    // Crear un index.html básico
    fs.writeFileSync(indexPath, `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Registro de Jornada</title>
  <script>window.location.href = '/app/index.html';</script>
</head>
<body>
  <p>Redirecting...</p>
</body>
</html>`);
  }
}

// 6. Post-build: restaurar directorios
console.log('Step 4: Restoring Server Actions directories...');
try {
  execSync('node scripts/post-build.js', { stdio: 'inherit' });
} catch (error) {
  console.error('Post-build failed:', error.message);
  process.exit(1);
}

console.log('✓ Build for Capacitor completed!');

