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

// Crear stubs para Server Actions (sin 'use server')
const actionsDir = path.join(__dirname, '..', 'app', 'actions');
const actionsBackup = path.join(__dirname, '..', 'app', 'actions.backup');

const apiDir = path.join(__dirname, '..', 'app', 'api');
const apiBackup = path.join(__dirname, '..', 'app', 'api.backup');

try {
  // Backup de actions
  if (fs.existsSync(actionsDir) && !fs.existsSync(actionsBackup)) {
    copyDir(actionsDir, actionsBackup);
  }
  
  // Backup de api
  if (fs.existsSync(apiDir) && !fs.existsSync(apiBackup)) {
    copyDir(apiDir, apiBackup);
  }

  // Crear stubs para actions (sin 'use server')
  if (fs.existsSync(actionsDir)) {
    // get-vapid-key.ts stub
    const getVapidKeyPath = path.join(actionsDir, 'get-vapid-key.ts');
    if (fs.existsSync(getVapidKeyPath)) {
      fs.writeFileSync(getVapidKeyPath, `// Stub for static export
export async function getVapidKey() {
  return process.env["NEXT_PUBLIC_FIREBASE_VAPID_KEY"] || ""
}
`);
      console.log('✓ Created stub for get-vapid-key.ts');
    }

    // create-employee.ts stub (si existe)
    const createEmployeePath = path.join(actionsDir, 'create-employee.ts');
    if (fs.existsSync(createEmployeePath)) {
      const originalContent = fs.readFileSync(createEmployeePath, 'utf8');
      // Remover 'use server' y mantener el resto
      const stubContent = originalContent.replace(/"use server"\s*\n?/g, '').replace(/'use server'\s*\n?/g, '');
      fs.writeFileSync(createEmployeePath, stubContent);
      console.log('✓ Created stub for create-employee.ts');
    }
  }

  // Manejar app/verificar-firebase/actions.ts
  const verificarFirebaseActions = path.join(__dirname, '..', 'app', 'verificar-firebase', 'actions.ts');
  if (fs.existsSync(verificarFirebaseActions)) {
    const originalContent = fs.readFileSync(verificarFirebaseActions, 'utf8');
    const stubContent = originalContent.replace(/"use server"\s*\n?/g, '').replace(/'use server'\s*\n?/g, '');
    fs.writeFileSync(verificarFirebaseActions, stubContent);
    console.log('✓ Created stub for verificar-firebase/actions.ts');
  }

  // Crear stubs para api (rutas que devuelven error)
  if (fs.existsSync(apiDir)) {
    const notifyPath = path.join(apiDir, 'notify-admin-clock', 'route.ts');
    if (fs.existsSync(notifyPath)) {
      const notifyDir = path.dirname(notifyPath);
      if (!fs.existsSync(notifyDir)) {
        fs.mkdirSync(notifyDir, { recursive: true });
      }
      fs.writeFileSync(notifyPath, `import { NextResponse } from 'next/server'

export async function POST() {
  // Stub for static export - not available in mobile app
  return NextResponse.json({ success: false, message: 'Not available in static export' }, { status: 404 })
}
`);
      console.log('✓ Created stub for notify-admin-clock route');
    }
  }
  
  console.log('✓ Pre-build completed: Server Actions stubs created');
} catch (error) {
  console.error('Error in pre-build:', error.message);
  process.exit(1);
}
