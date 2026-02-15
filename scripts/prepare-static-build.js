const fs = require('fs');
const path = require('path');

// Archivos con Server Actions que necesitamos comentar temporalmente
const serverActionFiles = [
  'app/verificar-firebase/actions.ts',
  'app/actions/get-vapid-key.ts',
  'app/actions/create-employee.ts',
];

const backupDir = path.join(process.cwd(), '.server-actions-backup');

// Crear directorio de backup
if (!fs.existsSync(backupDir)) {
  fs.mkdirSync(backupDir, { recursive: true });
}

// Función para comentar "use server"
function commentServerActions(content) {
  // Comentar "use server" al inicio del archivo
  return content.replace(/^("use server")/gm, '// $1');
}

// Backup y comentar Server Actions
console.log('📦 Preparando build estático...');
serverActionFiles.forEach(file => {
  const filePath = path.join(process.cwd(), file);
  if (fs.existsSync(filePath)) {
    const content = fs.readFileSync(filePath, 'utf8');
    const backupPath = path.join(backupDir, file.replace(/\//g, '_'));
    
    // Guardar backup
    fs.writeFileSync(backupPath, content, 'utf8');
    console.log(`✓ Backup creado: ${file}`);
    
    // Comentar "use server"
    const modifiedContent = commentServerActions(content);
    fs.writeFileSync(filePath, modifiedContent, 'utf8');
    console.log(`✓ Server Actions comentadas: ${file}`);
  }
});

console.log('✅ Preparación completada. Ahora puedes ejecutar: npm run build');



