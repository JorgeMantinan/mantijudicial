// Quita el mfa_secret (semilla TOTP) del identity.json local y desactiva MFA
// del usuario admin, para que la proxima ejecucion de scripts/push-data.ps1
// suba la rama 'data' sin la semilla en el historial de git.
//
// Por que mfa_enabled=false y no solo borrar el secreto:
//   pipeline/lib/identity.ts:17 documenta que mfa_secret sin mfa_enabled es un
//   TOTP "pendiente de confirmar"; con el secreto borrado y enabled=false el
//   login no pide segundo factor y el flujo de setup (identity.ts:249) genera
//   un secreto nuevo. Dejar enabled=true con secreto null romperia el login.
//
// Backup: identity.json.bak-<timestamp> en el mismo directorio.
const fs = require('fs');
const path = require('path');

const file = path.join(__dirname, '..', 'data', 'identity.json');
const raw = fs.readFileSync(file, 'utf8');
const data = JSON.parse(raw);

const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const backup = `${file}.bak-${stamp}`;
fs.writeFileSync(backup, raw, 'utf8');

let changed = 0;
for (const user of data.users || []) {
  if (user.mfa_secret !== undefined && user.mfa_secret !== null) {
    delete user.mfa_secret;
    user.mfa_enabled = false;
    changed++;
    console.log(`  ${user.email}: mfa_secret eliminado, mfa_enabled=false`);
  }
}

if (changed === 0) {
  console.log('Nada que cambiar: ya no hay mfa_secret.');
  fs.unlinkSync(backup);
  process.exit(0);
}

// Mismo estilo que el fichero original: 2 espacios, sin BOM.
fs.writeFileSync(file, JSON.stringify(data, null, 2), 'utf8');
console.log(`OK: ${changed} usuario(s) actualizado(s).`);
console.log(`Backup: ${backup}`);
