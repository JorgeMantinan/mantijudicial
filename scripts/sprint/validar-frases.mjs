// Validación de frases_candidatas.json (esquema + verbatim contra la fuente).
// Uso: pnpm exec tsx scripts/sprint/validar-frases.mjs
import fs from "node:fs";
import path from "node:path";

const raiz = "C:/web2026/MantiJudicial/cases";
const TIPOS = new Set(["DOCTRINA", "CRITERIO", "RAZONAMIENTO", "DECISION"]);
const RELEV = new Set(["ALTA", "MEDIA", "BAJA"]);
const norm = (s) => s.replace(/\s+/g, " ").trim();
const limpiar = (raw) =>
  norm(
    raw
      .split(/\r?\n/)
      .filter((l) => !/^\s*\d+\s*$/.test(l) && !/PAGINA\s+\d+/i.test(l) && !/^\s*JURISPRUDENCIA\s*$/.test(l))
      .join(" "),
  )
    .replace(/(["'(«])\s+/g, "$1")
    .replace(/([A-Za-zÁÉÍÓÚáéíóúñ])- ([A-Za-zÁÉÍÓÚáéíóúñ])/g, "$1-$2");
const sinPuntuacionFinal = (s) => s.replace(/[.,;:»"'“”]+$/g, "").trim();

let files = 0;
let frases = 0;
const errors = [];
const warnings = [];

for (const n of Array.from({ length: 80 }, (_, i) => String(i + 1).padStart(4, "0"))) {
  const dir = `case_00${n}`;
  const p = path.join(raiz, dir, "structured", "frases_candidatas.json");
  if (!fs.existsSync(p)) continue;
  files++;
  let j;
  try {
    j = JSON.parse(fs.readFileSync(p, "utf8"));
  } catch (e) {
    errors.push(`${dir}: JSON ilegible: ${e.message}`);
    continue;
  }
  if (j.case_id !== `CASE-00${n}`) errors.push(`${dir}: case_id=${j.case_id}`);
  const arr = j.frases;
  if (!Array.isArray(arr) || arr.length < 3 || arr.length > 10) {
    errors.push(`${dir}: nº frases=${Array.isArray(arr) ? arr.length : "no-array"}`);
  }
  if (!j.extraction) errors.push(`${dir}: falta extraction`);
  else {
    if (j.extraction.cost !== 0) errors.push(`${dir}: cost≠0`);
    if (j.extraction.prompt_version !== "frases-v1") errors.push(`${dir}: prompt_version`);
  }
  for (const [i, f] of (Array.isArray(arr) ? arr : []).entries()) {
    frases++;
    if (!f.texto || !norm(f.texto)) errors.push(`${dir}#${i}: texto vacío`);
    if (!TIPOS.has(f.tipo)) errors.push(`${dir}#${i}: tipo="${f.tipo}"`);
    if (!RELEV.has(f.relevancia)) errors.push(`${dir}#${i}: relevancia="${f.relevancia}"`);
    if (!f.por_que || !norm(f.por_que)) errors.push(`${dir}#${i}: por_que vacío`);
    if (!f.fuente?.archivo || !f.fuente?.localizador) errors.push(`${dir}#${i}: fuente incompleta`);
    if (f.texto && f.fuente?.archivo) {
      const base = path.join(raiz, dir);
      const srcPath = [path.join(base, "structured", f.fuente.archivo), path.join(base, "extracted", f.fuente.archivo), path.join(base, f.fuente.archivo)].find((c) => fs.existsSync(c));
      if (!srcPath) warnings.push(`${dir}#${i}: fuente no encontrada: ${f.fuente.archivo}`);
      else {
        const src = limpiar(fs.readFileSync(srcPath, "utf8")).toLowerCase();
        const t = limpiar(f.texto).toLowerCase();
        const trozos = t.split(/\s*(?:…|\.\.\.)\s*/).filter((x) => x.length > 15);
        // Insensible a mayúsculas: al re-enriquecer, el modelo puede cambiar la
        // capitalización inicial de un holding («Cuando…» → «cuando…») sin
        // alterar el texto.
        const falta = (trozos.length > 0 ? trozos : [t]).find((x) => !src.includes(x) && !src.includes(sinPuntuacionFinal(x)));
        if (falta) warnings.push(`${dir}#${i}: no verbatim → "${falta.slice(0, 70)}…"`);
      }
    }
  }
}

console.log(`Frases: archivos=${files} frases=${frases} errores=${errors.length} avisos=${warnings.length}`);
for (const e of errors) console.log(`  ERROR ${e}`);
for (const w of warnings.slice(0, 30)) console.log(`  AVISO ${w}`);
process.exit(errors.length > 0 ? 1 : 0);
