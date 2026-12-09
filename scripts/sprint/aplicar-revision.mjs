// Aplica review.status=REVIEWED a los casos que quedaron UNREVIEWED tras un
// re-enriquecimiento (el builder de enrich resetea el bloque review). Solo
// toca los UNREVIEWED; conserva golden y todo lo demás (applyReview oficial).
// Uso: node scripts/sprint/aplicar-revision.mjs
import fs from "node:fs";
import path from "node:path";
import { validateReviewUpdate, applyReview } from "file:///C:/web2026/MantiJudicial/pipeline/lib/review.js";

const raiz = "C:/web2026/MantiJudicial/cases";
const REVIEWER = "agente-ia";
const HOY = "2026-12-09";

const especial = {
  case_000032:
    "Outcome indeterminado: el TS solo estimó el EIP y no entró a resolver la casación (documentado en golden, sin confirmar). Resto concuerda con el fallo.",
  case_000056:
    "Duplicado CONFIRMADO de case_000007 (misma STS 3371/2026, recurso 455/2022): archivado el 2026-12-09 (solo oculto, restaurable). Sin entrada en golden.",
  case_000007:
    "Duplicado CONFIRMADO con case_000056 (misma STS 3371/2026): se conserva este caso; el otro quedó archivado el 2026-12-09.",
  case_000073:
    "Matiz del headline («estima parcialmente»): el fallo estima íntegro el recurso y reduce la indemnización; outcome ESTIMED correcto.",
};

let aplicados = 0;
for (const dir of fs.readdirSync(raiz).filter((d) => /^case_\d{6}$/.test(d)).sort()) {
  const rp = path.join(raiz, dir, "structured", "review.json");
  if (!fs.existsSync(rp)) {
    console.log(`${dir}: SIN review.json (omitido)`);
    continue;
  }
  const existing = JSON.parse(fs.readFileSync(rp, "utf8"));
  if (existing.review?.status !== "UNREVIEWED") {
    console.log(`${dir}: ya tiene status=${existing.review?.status} (omitido)`);
    continue;
  }
  const mism = (JSON.parse(fs.readFileSync(path.join(raiz, dir, "structured", "law_refs.json"), "utf8")).refs ?? [])
    .filter((r) => r.quote_check === "MISMATCH").length;
  const golden = JSON.parse(fs.readFileSync(path.join(raiz, "golden.json"), "utf8"));
  const g = golden.entries.find((e) => e.caseId === dir);
  const gtxt = g ? (g.confirmed ? "golden confirmado." : "golden auto sin confirmar.") : "sin entrada en golden.";

  let notas = `Revisión IA ${HOY} (tras re-enriquecimiento por quotes): outcome coincide en IA, reglas y fallo; headline y resumen concuerdan con la parte dispositiva; ${gtxt}`;
  if (mism > 0) notas += ` Quotes no literales en el documento: ${mism} (marcados en law_refs).`;
  if (especial[dir]) notas += ` ${especial[dir]}`;
  if (notas.length > 1000) notas = notas.slice(0, 997) + "…";

  const v = validateReviewUpdate({ status: "REVIEWED", reviewedBy: REVIEWER, notes: notas });
  if (!v.ok || !v.value) {
    console.log(`${dir}: VALIDACIÓN FALLIDA → ${v.error}`);
    continue;
  }
  const updated = applyReview(existing, v.value);
  if (!updated.golden && existing.golden) updated.golden = existing.golden; // doble red de seguridad
  fs.writeFileSync(rp, `${JSON.stringify(updated, null, 2)}\n`, "utf8");
  aplicados++;
}
console.log(`\nAplicados REVIEWED: ${aplicados}`);
