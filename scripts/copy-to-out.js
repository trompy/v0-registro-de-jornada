const fs = require('fs');
const path = require('path');

// Si Next.js no generó el directorio 'out', copiamos los archivos necesarios desde '.next'
const outDir = path.join(process.cwd(), 'out');
const nextDir = path.join(process.cwd(), '.next');
const publicDir = path.join(process.cwd(), 'public');

function copyRecursive(src, dest) {
  if (!fs.existsSync(src)) {
    return;
  }
  
  const stats = fs.statSync(src);
  
  if (stats.isDirectory()) {
    if (!fs.existsSync(dest)) {
      fs.mkdirSync(dest, { recursive: true });
    }
    
    const files = fs.readdirSync(src);
    files.forEach(file => {
      copyRecursive(path.join(src, file), path.join(dest, file));
    });
  } else {
    const destDir = path.dirname(dest);
    if (!fs.existsSync(destDir)) {
      fs.mkdirSync(destDir, { recursive: true });
    }
    fs.copyFileSync(src, dest);
  }
}

// Crear directorio 'out' si no existe
if (!fs.existsSync(outDir)) {
  fs.mkdirSync(outDir, { recursive: true });
  console.log('✓ Directorio "out" creado');
}

// Copiar archivos estáticos desde .next/static (incluye chunks de JavaScript)
if (fs.existsSync(path.join(nextDir, 'static'))) {
  const staticDest = path.join(outDir, '_next', 'static');
  copyRecursive(path.join(nextDir, 'static'), staticDest);
  console.log('✓ Archivos estáticos copiados desde .next/static');
}

// Copiar archivos de servidor renderizados (si existen)
if (fs.existsSync(path.join(nextDir, 'server', 'app'))) {
  const serverAppDest = path.join(outDir, '_next', 'server', 'app');
  copyRecursive(path.join(nextDir, 'server', 'app'), serverAppDest);
  console.log('✓ Archivos de servidor copiados desde .next/server/app');
}

// Copiar archivos públicos
if (fs.existsSync(publicDir)) {
  copyRecursive(publicDir, outDir);
  console.log('✓ Archivos públicos copiados');
}

// No sobrescribir index.html si ya existe (Next.js lo genera)
const indexHtml = path.join(outDir, 'index.html');
if (!fs.existsSync(indexHtml)) {
  fs.writeFileSync(indexHtml, `<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="utf-8"/>
    <meta name="viewport" content="width=device-width, initial-scale=1"/>
    <title>Registro de Jornada</title>
    <script>window.location.href='/login';</script>
</head>
<body>
    <p>Redirigiendo...</p>
</body>
</html>`, 'utf8');
  console.log('✓ index.html creado (fallback)');
} else {
  console.log('✓ index.html ya existe (generado por Next.js)');
}

console.log('✓ Proceso de copia completado');

