// Código TOTP actual con la MISMA librería que usa la app (para smoke/scripts).
//
// Uso:
//   node node_modules/tsx/dist/cli.mjs scripts/totp-code.mjs              → código de admin (espera ventana fresca)
//   node node_modules/tsx/dist/cli.mjs scripts/totp-code.mjs <secret>     → de ese secreto, al momento (smoke.ps1)
//   ... --fresco                                                          → fuerza la espera de ventana
//
// Sin secreto se lee el de `admin@local.test` en data/identity.json (o el
// correo de la variable MFA_EMAIL). Un código caduca a los 30 s y solo sirve
// una vez, así que en uso interactivo se espera a que empiece una ventana
// nueva. La ÚLTIMA línea de la salida estándar es siempre el código.
import fs from "node:fs";

const args = process.argv.slice(2);
const soloSecret = args.filter((arg) => !arg.startsWith("--"));
const fresco = args.includes("--fresco") || soloSecret.length === 0;

function secretDeIdentity() {
  const correo = process.env.MFA_EMAIL ?? "admin@local.test";
  const identity = JSON.parse(fs.readFileSync("data/identity.json", "utf8"));
  const usuario = identity.users.find((item) => item.email === correo);
  if (!usuario || !usuario.mfa_secret) {
    console.error(`${correo} no tiene secreto TOTP en data/identity.json`);
    process.exit(1);
  }
  return usuario.mfa_secret;
}

const { totp } = await import("../pipeline/lib/totp.js");
const secret = soloSecret[0] ?? secretDeIdentity();

if (fresco) {
  const paso = 30_000;
  const espera = paso - (Date.now() % paso) + 250;
  process.stderr.write(`esperando ${Math.max(1, Math.ceil(espera / 1000))} s a una ventana nueva…\n`);
  await new Promise((resolver) => setTimeout(resolver, espera));
}

const restantes = Math.ceil((30_000 - (Date.now() % 30_000)) / 1000);
// Solo en uso interactivo: el smoke captura la salida y esta línea le sobra.
if (soloSecret.length === 0) {
  process.stderr.write(`válido ${restantes} s · caduca y no se reutiliza\n`);
}
console.log(totp(secret));
