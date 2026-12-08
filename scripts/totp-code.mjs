// Código TOTP actual con la MISMA librería que usa la app (para smoke/scripts).
// Uso: node node_modules/tsx/dist/cli.mjs scripts/totp-code.mjs <secret>
import { totp } from "../pipeline/lib/totp.js";

const secret = process.argv[2];
if (!secret) {
  console.error("uso: node node_modules/tsx/dist/cli.mjs scripts/totp-code.mjs <secret>");
  process.exit(1);
}
console.log(totp(secret));
