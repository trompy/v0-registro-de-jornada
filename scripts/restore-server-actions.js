const fs = require('fs');
const path = require('path');

const backupDir = path.join(process.cwd(), '.server-actions-backup');

if (!fs.existsSync(backupDir)) {
  console.log('⚠️ No hay backups para restaurar');
  process.exit(0);
}

const serverActionFiles = [
  'app/verificar-firebase/actions.ts',
  'app/actions/get-vapid-key.ts',
  'app/actions/create-employee.ts',
];

console.log('🔄 Restaurando Server Actions...');

serverActionFiles.forEach(file => {
  const filePath = path.join(process.cwd(), file);
  const backupPath = path.join(backupDir, file.replace(/\//g, '_'));
  
  if (fs.existsSync(backupPath)) {
    const originalContent = fs.readFileSync(backupPath, 'utf8');
    fs.writeFileSync(filePath, originalContent, 'utf8');
    console.log(`✓ Restaurado: ${file}`);
  }
});

// Limpiar backups
fs.rmSync(backupDir, { recursive: true, force: true });
console.log('✅ Server Actions restauradas');



