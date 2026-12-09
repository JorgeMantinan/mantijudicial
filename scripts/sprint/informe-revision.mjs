// Informe de revisión por caso: evidencia para juzgar REVIEWED/REJECTED.
// Uso: node scripts/sprint/informe-revision.mjs [--pendientes]
//   --pendientes → solo los casos con review.status != REVIEWED (los que el
//   re-enriquecimiento devolvió a UNREVIEWED).
import fs from "node:fs";
import path from "node:path";
import { detectOutcomeFromText } from "file:///C:/web2026/MantiJudicial/pipeline/lib/eval.js";

const raiz = "C:/web2026/MantiJudicial/cases";
const soloPendientes = process.argv.includes("--pendientes");

function extraerFallo(text) {
  const markers = ["Por todo lo expuesto", "F A L L O", "FALLAMOS", "Fallo:"];
  let start = -1;
  for (const m of markers) {
    const i = text.lastIndexOf(m);
    if (i > start) start = i;
  }
  const trozo = start >= 0 ? text.slice(start) : text.slice(Math.floor(text.length * 0.7));
  return trozo.replace(/\s+/g, " ").trim().slice(0, 320);
}

const golden = JSON.parse(fs.readFileSync(path.join(raiz, "golden.json"), "utf8"));

for (const dir of fs.readdirSync(raiz).filter((d) => /^case_\d{6}$/.test(d)).sort()) {
  const st = path.join(raiz, dir, "structured");
  const leer = (f) => {
    const p = path.join(st, f);
    if (!fs.existsSync(p)) return null;
    try {
      return JSON.parse(fs.readFileSync(p, "utf8"));
    } catch {
      return { ERROR: f };
    }
  };
  const review = leer("review.json");
  if (soloPendientes && review?.review?.status === "REVIEWED") continue;

  const jt = path.join(raiz, dir, "extracted", "judgment.txt");
  const texto = fs.existsSync(jt) ? fs.readFileSync(jt, "utf8") : "";
  const outcome = leer("outcome.json");
  const summary = leer("summary.json");
  const g = golden.entries.find((e) => e.caseId === dir);
  const lawRefs = leer("law_refs.json");

  const ia = outcome?.outcome?.cassation_outcome ?? "(sin)";
  const reglas = texto ? detectOutcomeFromText(texto) : "(sin texto)";
  const mism = (lawRefs?.refs ?? []).filter((r) => r.quote_check === "MISMATCH").length;
  const headline = (summary?.summary?.headline ?? "").slice(0, 110);
  const resumen = (summary?.summary?.summary ?? "").slice(0, 130);
  const cabeceras = ["frases", "escrito", "vias", "compare"].map((f) => {
    if (f === "compare") {
      const n = fs.readdirSync(st).filter((x) => /^compare_case_/.test(x)).length;
      return n > 0 ? null : "compare";
    }
    const nombre = f === "frases" ? "frases_candidatas.json" : `${f}.json`;
    return fs.existsSync(path.join(st, nombre)) ? null : f;
  }).filter(Boolean);

  console.log(`### ${dir}`);
  console.log(`  outcome: IA=${ia} reglas=${reglas} golden=${g ? (g.confirmed ? "confirmada" : "auto-sin-confirmar") : "SIN-ENTRADA"}${g?.expect?.cassation_outcome ? ` expect=${g.expect.cassation_outcome}` : ""}`);
  console.log(`  headline: ${headline || "(VACÍO)"}`);
  console.log(`  resumen:  ${resumen || "(VACÍO)"}`);
  console.log(`  fallo:    ${extraerFallo(texto) || "(sin texto)"}`);
  console.log(`  flags: quotes_MISMATCH=${mism}${cabeceras.length ? ` FALTAN=[${cabeceras.join(",")}]` : ""} review=${review?.review?.status ?? "?"}`);
  console.log("");
}
