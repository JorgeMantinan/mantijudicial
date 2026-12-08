/** tanda-force.mjs — regenera vias/compare/escrito sobre el enriquecimiento actual.
 *  Uso: node scripts/sprint/tanda-force.mjs --fase=vias|compare|escrito [--tipo=X] [--paralelos=6] [--max-rondas=4]
 *  Idempotente: solo procesa casos cuyo artefacto falta o es más antiguo que review.json.
 */
import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const raiz = "C:/web2026/MantiJudicial";
const casosDir = path.join(raiz, "cases");
const paralelos = Number(process.argv.find((a) => a.startsWith("--paralelos="))?.split("=")[1] ?? 6);
const maxRondas = Number(process.argv.find((a) => a.startsWith("--max-rondas="))?.split("=")[1] ?? 4);
const fase = process.argv.find((a) => a.startsWith("--fase="))?.split("=")[1];
if (!["vias", "compare", "escrito"].includes(fase)) {
  console.error("Fase requerida: --fase=vias|compare|escrito");
  process.exit(1);
}

const tsx = path.join(raiz, "node_modules", "tsx", "dist", "cli.mjs");
const CLI = { vias: "10_vias.ts", compare: "14_compare.ts", escrito: "15_escrito.ts" };
const TIPO = process.argv.find((a) => a.startsWith("--tipo="))?.split("=")[1] ?? "RECURSO_CASACION";
const TIPO_LOWER = TIPO.toLowerCase();

function artefactoEscrito(name) {
  const base = TIPO === "RECURSO_CASACION" ? "escrito" : `escrito_${TIPO_LOWER}`;
  return path.join(casosDir, name, "structured", `${base}.json`);
}

function pendientes() {
  const out = [];
  for (const name of fs.readdirSync(casosDir).filter((n) => /^case_\d{6}$/.test(n)).sort()) {
    const reviewPath = path.join(casosDir, name, "structured", "review.json");
    if (!fs.existsSync(reviewPath)) continue; // sin enriquecer: fuera
    const reviewMtime = fs.statSync(reviewPath).mtimeMs;
    let artefacto = null;
    if (fase === "vias") artefacto = path.join(casosDir, name, "structured", "vias.json");
    if (fase === "escrito") artefacto = artefactoEscrito(name);
    if (fase === "compare") {
      const dir = path.join(casosDir, name, "structured");
      const cmps = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => /^compare_case_\d{6}\.json$/.test(f)) : [];
      if (cmps.length === 0) { out.push(name); continue; }
      const masNuevo = Math.max(...cmps.map((f) => fs.statSync(path.join(dir, f)).mtimeMs));
      if (masNuevo < reviewMtime) out.push(name);
      continue;
    }
    if (!fs.existsSync(artefacto) || fs.statSync(artefacto).mtimeMs < reviewMtime) out.push(name);
  }
  return out;
}

function argsFor(caseId) {
  // retries=1: ante un corte del backend conviene cambiar de ventana (ronda
  // nueva) antes que quedarse 30 min reintentando dentro del mismo proceso.
  if (fase === "vias") return ["--cases=" + caseId, "--force", "--retries=1"];
  if (fase === "escrito") return ["--a=" + caseId, "--force", "--retries=1", "--tipo=" + TIPO];
  return ["--a=" + caseId, "--force"]; // compare elige el par automáticamente
}

let totalHechos = 0;
for (let rondas = 1; rondas <= maxRondas; rondas++) {
  const lista = pendientes();
  console.log(`== ${fase} · RONDA ${rondas} · pendientes: ${lista.length} ==`);
  if (lista.length === 0) break;
  let i = 0, activos = 0, ok = 0, fallos = 0;
  await new Promise((resolve) => {
    function lanzar() {
      if (activos === 0 && i >= lista.length) return resolve();
      while (activos < paralelos && i < lista.length) {
        const caseId = lista[i++];
        activos++;
        execFile(process.execPath, [tsx, path.join(raiz, "pipeline", CLI[fase]), ...argsFor(caseId)], { cwd: raiz, windowsHide: true, timeout: 900000 }, (err, stdout) => {
          activos--;
          if (err) { fallos++; console.log(`${caseId}: FALLO ${String(err).slice(0, 90)}`); }
          else { ok++; console.log(`[${ok}/${lista.length}] ${caseId}: ${String(stdout).trim().split("\n").pop()}`); }
          if (activos === 0 && i >= lista.length) return resolve();
          lanzar();
        });
      }
    }
    lanzar();
  });
  totalHechos += ok;
  console.log(`== fin ronda ${rondas}: ok=${ok} fallos=${fallos} ==`);
  if (fallos === 0) break;
}
const restan = pendientes().length;
console.log(`FINAL ${fase}: hechos=${totalHechos} · siguen pendientes: ${restan}`);
if (restan > 0) process.exit(1);
