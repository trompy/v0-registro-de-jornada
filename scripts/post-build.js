const fs = require('fs');
const path = require('path');

// Función para copiar directorio recursivamente
function copyDir(src, dest) {
  if (!fs.existsSync(src)) return;
  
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

// Función para eliminar directorio recursivamente
function removeDir(dir) {
  if (!fs.existsSync(dir)) return;
  
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const entryPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      removeDir(entryPath);
    } else {
      fs.unlinkSync(entryPath);
    }
  }
  fs.rmdirSync(dir);
}

// Restaurar directorios después del build
const apiDir = path.join(__dirname, '..', 'app', 'api');
const apiBackup = path.join(__dirname, '..', 'app', 'api.backup');

const actionsDir = path.join(__dirname, '..', 'app', 'actions');
const actionsBackup = path.join(__dirname, '..', 'app', 'actions.backup');

try {
  // Restaurar desde backups
  if (fs.existsSync(apiBackup)) {
    if (fs.existsSync(apiDir)) {
      removeDir(apiDir);
    }
    copyDir(apiBackup, apiDir);
    removeDir(apiBackup);
    console.log('✓ Restored app/api');
  }
  
  if (fs.existsSync(actionsBackup)) {
    if (fs.existsSync(actionsDir)) {
      removeDir(actionsDir);
    }
    copyDir(actionsBackup, actionsDir);
    removeDir(actionsBackup);
    console.log('✓ Restored app/actions');
  }
  
  console.log('✓ Post-build completed: Server Actions directories restored');
} catch (error) {
  console.error('Error in post-build:', error.message);
  process.exit(1);
}
