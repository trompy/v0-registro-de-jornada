const fs = require('fs');
const path = require('path');

// Directorios
const nextDir = path.join(__dirname, '..', '.next');
const outDir = path.join(__dirname, '..', 'out');

// Función para copiar directorio recursivamente
function copyDir(src, dest) {
  if (!fs.existsSync(src)) {
    console.error(`Source directory does not exist: ${src}`);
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

// Copiar archivos estáticos necesarios
function copyStaticFiles() {
  const staticDir = path.join(nextDir, 'static');
  const outStaticDir = path.join(outDir, '_next', 'static');

  if (fs.existsSync(staticDir)) {
    copyDir(staticDir, outStaticDir);
    console.log('✓ Copied static files');
  }

  // Copiar páginas HTML
  const serverDir = path.join(nextDir, 'server', 'app');
  if (fs.existsSync(serverDir)) {
    copyDir(serverDir, path.join(outDir, 'app'));
    console.log('✓ Copied HTML pages');
  }

  // Copiar otros archivos necesarios
  const filesToCopy = [
    'BUILD_ID',
    'app-build-manifest.json',
    'build-manifest.json',
  ];

  filesToCopy.forEach(file => {
    const src = path.join(nextDir, file);
    const dest = path.join(outDir, file);
    if (fs.existsSync(src)) {
      fs.copyFileSync(src, dest);
    }
  });

  // Asegurar que existe index.html
  const indexPath = path.join(outDir, 'index.html');
  if (!fs.existsSync(indexPath)) {
    const appIndexPath = path.join(outDir, 'app', 'index.html');
    if (fs.existsSync(appIndexPath)) {
      fs.copyFileSync(appIndexPath, indexPath);
    }
  }
}

// Ejecutar
try {
  console.log('Copying build files to out directory...');
  copyStaticFiles();
  console.log('✓ Build files copied successfully');
} catch (error) {
  console.error('Error copying build files:', error);
  process.exit(1);
}

