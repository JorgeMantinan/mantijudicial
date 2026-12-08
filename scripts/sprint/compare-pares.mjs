/** compare-pares.mjs — añade comparaciones con el 2º y 3er caso más similar
 *  (las existentes eran solo el top-1). Requiere tsx (importa signals.ts).
 *  Uso: pnpm exec tsx scripts/sprint/compare-pares.mjs [--paralelos=6] [--max-rondas=3]
 */
import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { pickSimilares } from "file:///C:/web2026/MantiJudicial/pipeline/lib/signals.js";

const raiz = "C:/web2026/MantiJudicial";
const tsx = path.join(raiz, "node_modules", "tsx", "dist", "cli.mjs");
const paralelos = Number(process.argv.find((a) => a.startsWith("--paralelos="))?.split("=")[1] ?? 6);
const maxRondas = Number(process.argv.find((a) => a.startsWith("--max-rondas="))?.split("=")[1] ?? 3);

function existentes(caseId) {
  const dir = path.join(raiz, "cases", caseId, "structured");
  if (!fs.existsSync(dir)) return new Set();
  return new Set(
    fs
      .readdirSync(dir)
      .filter((f) => /^compare_case_\d{6}\.json$/.test(f))
      .map((f) => f.replace(/^compare_/, "").replace(/\.json$/, "")),
  );
}

async function calcularPendientes() {
  const nombres = fs.readdirSync(path.join(raiz, "cases")).filter((n) => /^case_\d{6}$/.test(n)).sort();
  const out = [];
  for (const a of nombres) {
    if (!fs.existsSync(path.join(raiz, "cases", a, "structured", "review.json"))) continue;
    const hechos = existentes(a);
    const sim = (await pickSimilares(a, 3)) ?? [];
    for (const s of sim) {
      const otro = typeof s === "string" ? s : s?.id;
      if (!otro || otro === a || hechos.has(otro)) continue;
      out.push({ a, b: otro });
      hechos.add(otro);
    }
  }
  return out;
}

function argsFor(par) {
  return ["--a=" + par.a, "--b=" + par.b, "--force"];
}

for (let rondas = 1; rondas <= maxRondas; rondas++) {
  const lista = await calcularPendientes();
  console.log(`== compare-pares · RONDA ${rondas} · pares nuevos: ${lista.length} ==`);
  if (lista.length === 0) break;
  let i = 0, activos = 0, ok = 0, fallos = 0;
  await new Promise((resolve) => {
    function lanzar() {
      if (activos === 0 && i >= lista.length) return resolve();
      while (activos < paralelos && i < lista.length) {
        const par = lista[i++];
        activos++;
        execFile(process.execPath, [tsx, path.join(raiz, "pipeline", "14_compare.ts"), ...argsFor(par)], { cwd: raiz, windowsHide: true, timeout: 900000 }, (err, stdout) => {
          activos--;
          if (err) { fallos++; console.log(`${par.a}↔${par.b}: FALLO ${String(err).slice(0, 80)}`); }
          else { ok++; console.log(`[${ok}/${lista.length}] ${par.a}↔${par.b}: ${String(stdout).trim().split("\n").pop()}`); }
          if (activos === 0 && i >= lista.length) return resolve();
          lanzar();
        });
      }
    }
    lanzar();
  });
  console.log(`== fin ronda ${rondas}: ok=${ok} fallos=${fallos} ==`);
  if (fallos === 0) break;
}
const quedan = (await calcularPendientes()).length;
console.log(`FINAL compare-pares: siguen pares posibles: ${quedan}`);
if (quedan > 0) process.exit(1);
