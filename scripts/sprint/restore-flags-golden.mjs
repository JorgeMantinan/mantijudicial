// Restaura review.golden para las entradas confirmadas de golden.json
// (el builder de enrich escribe isGoldenDataset:false por defecto).
// Uso: pnpm exec tsx scripts/sprint/restore-flags-golden.mjs
import fs from "node:fs";
import path from "node:path";

const raiz = "C:/web2026/MantiJudicial/cases";
const g = JSON.parse(fs.readFileSync(path.join(raiz, "golden.json"), "utf8"));
const confirmadas = new Set(g.entries.filter((e) => e.confirmed).map((e) => e.caseId));
const ahora = new Date().toISOString();
let puestos = 0;
let retirados = 0;

for (const dir of fs.readdirSync(raiz).filter((d) => /^case_\d{6}$/.test(d)).sort()) {
  const rp = path.join(raiz, dir, "structured", "review.json");
  if (!fs.existsSync(rp)) continue;
  const r = JSON.parse(fs.readFileSync(rp, "utf8"));
  const debe = confirmadas.has(dir);
  const tiene = r.golden?.isGoldenDataset === true;
  if (debe === tiene) continue;
  if (debe) {
    r.golden = {
      isGoldenDataset: true,
      groundTruthVersion: "golden-v1-agent",
      reviewedBy: "agente-golden",
      reviewedAt: ahora,
    };
    puestos++;
  } else {
    delete r.golden;
    retirados++;
  }
  fs.writeFileSync(rp, `${JSON.stringify(r, null, 2)}\n`, "utf8");
}
console.log(`flags golden restaurados: ${puestos} · retirados: ${retirados} · confirmadas: ${confirmadas.size}`);
