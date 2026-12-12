import fs from "node:fs/promises";
import path from "node:path";
import { matchWithCorpus } from "@pipeline/sentencias";
import { aggregate, type CaseSignals } from "@pipeline/patterns";
import { agruparFrases, type FraseCaso } from "@pipeline/frases";
import {
  type CaseListItem,
  type EvolucionTema,
  getEvolucion,
  isArchived,
  listCases,
  listLaws,
  readJson,
  repoRoot,
  section,
} from "./dataset-base";
import { conLock } from "./lock";
export * from "./dataset-base";
export * from "./dataset-busqueda";
export * from "./dataset-salidas";








export async function getPatterns(): Promise<Record<string, unknown> | null> {
  return readJson<Record<string, unknown>>(path.join(repoRoot(), "cases", "patterns.json"));
}

export async function getEvalReport(): Promise<Record<string, unknown> | null> {
  return readJson<Record<string, unknown>>(path.join(repoRoot(), "cases", "eval_report.json"));
}


export interface TemaArgumento {
  tipo: string;
  aceptados: number;
  rechazados: number;
  parciales: number;
  sinAnalizar: number;
  total: number;
}

export interface TemaLey {
  norma: string;
  boe_id: string | null;
  veces: number;
}

export interface TemaFicha {
  tema: EvolucionTema;
  argumentos: TemaArgumento[];
  leyes: TemaLey[];
}

/** Ficha de un tema: cronología + argumentos usados + leyes citadas. */
export async function getTema(
  topic: string,
  permitido: (caseId: string) => boolean = () => true,
  filtros: { branch?: string; outcome?: string } = {},
): Promise<TemaFicha | null> {
  const temas = await getEvolucion();
  const base = temas.find((item) => item.topic === topic);
  if (!base) return null;
  const entries = base.entries.filter(
    (entry) =>
      permitido(entry.caseId) &&
      (!filtros.branch || entry.branch === filtros.branch) &&
      (!filtros.outcome || entry.outcome === filtros.outcome),
  );
  if (entries.length === 0) return null;
  const distribution: Record<string, number> = {};
  for (const entry of entries) {
    distribution[entry.outcome] = (distribution[entry.outcome] ?? 0) + 1;
  }
  const fechas = entries.map((entry) => entry.fecha).sort();
  const tema: EvolucionTema = {
    ...base,
    entries,
    cases: entries.length,
    distribution,
    first: fechas[0] ?? base.first,
    last: fechas[fechas.length - 1] ?? base.last,
  };

  const argsMap = new Map<string, TemaArgumento>();
  const leyesMap = new Map<string, TemaLey>();

  for (const entry of tema.entries) {
    const [args, lawRefs] = await Promise.all([
      section<{
        arguments?: Array<{ type?: string; outcome?: string }>;
      }>(entry.caseId, "arguments.json"),
      section<{
        refs?: Array<{ status?: string; boe_id?: string | null; norma?: string }>;
      }>(entry.caseId, "law_refs.json"),
    ]);

    for (const argument of args?.arguments ?? []) {
      const tipo = (argument.type ?? "UNKNOWN").toUpperCase();
      const row =
        argsMap.get(tipo) ??
        ({ tipo, aceptados: 0, rechazados: 0, parciales: 0, sinAnalizar: 0, total: 0 } satisfies TemaArgumento);
      row.total += 1;
      const outcome = (argument.outcome ?? "").toUpperCase();
      if (["ACCEPTED", "ACEPTADO", "ACEPTADA", "ESTIMADO", "ESTIMADA"].includes(outcome)) {
        row.aceptados += 1;
      } else if (["REJECTED", "RECHAZADO", "RECHAZADA", "DESESTIMADO", "DESESTIMADA"].includes(outcome)) {
        row.rechazados += 1;
      } else if (["PARTIALLY_ACCEPTED", "PARCIAL", "PARCIALMENTE"].includes(outcome)) {
        row.parciales += 1;
      } else {
        row.sinAnalizar += 1;
      }
      argsMap.set(tipo, row);
    }

    for (const ref of lawRefs?.refs ?? []) {
      if (ref.status !== "VERIFIED") continue;
      const key = `${ref.norma ?? "?"}|${ref.boe_id ?? ""}`;
      const row = leyesMap.get(key) ?? { norma: ref.norma ?? "?", boe_id: ref.boe_id ?? null, veces: 0 };
      row.veces += 1;
      leyesMap.set(key, row);
    }
  }

  const argumentos = [...argsMap.values()].sort(
    (a, b) => b.aceptados + b.rechazados - (a.aceptados + a.rechazados),
  );
  const leyes = [...leyesMap.values()].sort((a, b) => b.veces - a.veces);
  return { tema, argumentos, leyes };
}

export interface SentenciaEnCorpus {
  raw: string;
  roj: string;
  tipo: "STS" | "ATS" | "SENTENCIA";
  enCorpus: boolean;
  caseId: string | null;
  ecli: string | null;
}

/** Sentencias que este caso cita y que (tal vez) ya tienes en el corpus. */
export async function getSentenciasCitadas(caseId: string): Promise<SentenciaEnCorpus[]> {
  const text = await fs
    .readFile(path.join(repoRoot(), "cases", caseId, "extracted", "judgment.txt"), "utf8")
    .catch(() => "");
  if (!text) return [];
  const manifest = await readJson<{
    entries?: Array<{ caseDir: string; pdf: { roj: string | null; ecli: string | null } }>;
  }>(path.join(repoRoot(), "cases", "manifest.json"));
  const corpus = (manifest?.entries ?? []).map((entry) => ({
    caseDir: entry.caseDir,
    roj: entry.pdf.roj,
    ecli: entry.pdf.ecli,
  }));
  const own = corpus.find((entry) => entry.caseDir === caseId)?.roj ?? null;
  return matchWithCorpus(text, corpus)
    .filter((item) => item.roj !== own)
    .map((item) => ({
      raw: item.raw,
      roj: item.roj,
      tipo: item.tipo,
      enCorpus: item.enCorpus,
      caseId: item.caseId,
      ecli: item.ecli,
    }));
}


export interface Contradiccion {
  topic: string;
  cases: number;
  estimados: number;
  desestimados: number;
  parciales: number;
  ejemplos: Array<{ caseId: string; headline: string; outcome: string; frase: string }>;
}

/**
 * Temas donde el TS se ha pronunciado en sentidos opuestos: base para la
 * alerta de "criterio dividido" (asociación, no causalidad).
 * `permitido(caseId)` acota los conteos y los ejemplos a los casos que ve el
 * actor: los totales globales contaban casos de otros despachos.
 */
export async function getContradicciones(
  minPorLado = 3,
  permitido: (caseId: string) => boolean = () => true,
): Promise<Contradiccion[]> {
  const temas = await getEvolucion();
  return temas
    .map((tema) => {
      const entries = tema.entries.filter((entry) => permitido(entry.caseId));
      const distribution: Record<string, number> = {};
      for (const entry of entries) {
        distribution[entry.outcome] = (distribution[entry.outcome] ?? 0) + 1;
      }
      const estimados = distribution.ESTIMED ?? 0;
      const desestimados = distribution.DISMISSED ?? 0;
      const parciales = distribution.PARTIALLY_ESTIMATED ?? 0;
      const ejemplos = [
        ...entries.filter((entry) => entry.outcome === "ESTIMED").slice(0, 2),
        ...entries.filter((entry) => entry.outcome === "DISMISSED").slice(0, 2),
      ];
      return {
        topic: tema.topic,
        cases: entries.length,
        estimados,
        desestimados,
        parciales,
        ejemplos: ejemplos.map((entry) => ({
          caseId: entry.caseId,
          headline: entry.headline,
          outcome: entry.outcome,
          frase: entry.frase,
        })),
      };
    })
    .filter(
      (item) => item.estimados >= minPorLado && item.desestimados >= minPorLado,
    )
    .sort((a, b) => b.estimados + b.desestimados - (a.estimados + a.desestimados));
}

export async function getCaseCitations(): Promise<Record<string, unknown> | null> {
  return readJson<Record<string, unknown>>(path.join(repoRoot(), "laws", "case_citations.json"));
}

export interface LawUsage {
  byNorm: Array<{ boe_id: string; titulo: string; citations: number; cases: string[] }>;
  byArticle: Array<{ boe_id: string; article: number; titulo: string; citations: number; cases: string[] }>;
}

interface RefLite {
  boe_id?: string | null;
  status?: string;
  norma?: string;
  articles?: Array<{ number?: number; titulo?: string | null }>;
}

// La clave incluye los caseIds visibles: así dos despachos no comparten caché
// (y si alternan, simplemente se recalcula).
/** Caché por clave (máx. 16 ranuras, expulsión de la menos usada): dos
 * despachos o filtros alternos no se pisan como antes con una sola ranura. */
async function memoPorClave<T>(
  cache: Map<string, { at: number; value: T }>,
  clave: string,
  ttlMs: number,
  cargar: () => Promise<T>,
): Promise<T> {
  const hit = cache.get(clave);
  if (hit && Date.now() - hit.at < ttlMs) {
    cache.delete(clave);
    cache.set(clave, hit);
    return hit.value;
  }
  const value = await cargar();
  while (cache.size >= 16) {
    const vieja = cache.keys().next().value;
    if (vieja === undefined) break;
    cache.delete(vieja);
  }
  cache.set(clave, { at: Date.now(), value });
  return value;
}

const lawUsageCache = new Map<string, { at: number; value: LawUsage }>();

export async function getLawUsage(caseIds: string[]): Promise<LawUsage> {
  const clave = caseIds.join(",");
  return memoPorClave(lawUsageCache, clave, 120_000, () => getLawUsageInterno(caseIds));
}

async function getLawUsageInterno(caseIds: string[]): Promise<LawUsage> {
  const norms = new Map<string, { titulo: string; citations: number; cases: Set<string> }>();
  const articles = new Map<
    string,
    { boe_id: string; article: number; titulo: string; citations: number; cases: Set<string> }
  >();
  const titles = new Map((await listLaws()).map((law) => [law.boe_id, law.titulo]));

  for (const caseId of caseIds) {
    const refs = await section<{ refs?: RefLite[] }>(caseId, "law_refs.json");
    for (const ref of refs?.refs ?? []) {
      if (ref.status !== "VERIFIED" || !ref.boe_id) continue;
      const entry =
        norms.get(ref.boe_id) ??
        { titulo: titles.get(ref.boe_id) ?? ref.boe_id, citations: 0, cases: new Set<string>() };
      entry.citations += 1;
      entry.cases.add(caseId);
      norms.set(ref.boe_id, entry);

      for (const article of ref.articles ?? []) {
        if (typeof article.number !== "number") continue;
        if (article.titulo === null || article.titulo === undefined) continue;
        const key = `${ref.boe_id}#${article.number}`;
        const item =
          articles.get(key) ??
          {
            boe_id: ref.boe_id,
            article: article.number,
            titulo: article.titulo ?? "",
            citations: 0,
            cases: new Set<string>(),
          };
        item.citations += 1;
        item.cases.add(caseId);
        articles.set(key, item);
      }
    }
  }

  return {
    byNorm: [...norms.entries()]
      .map(([boe_id, entry]) => ({
        boe_id,
        titulo: entry.titulo,
        citations: entry.citations,
        cases: [...entry.cases].sort(),
      }))
      .sort((a, b) => b.citations - a.citations),
    byArticle: [...articles.values()]
      .map((item) => ({ ...item, cases: [...item.cases].sort() }))
      .sort((a, b) => b.citations - a.citations),
  };
}

async function loadSignals(caseId: string): Promise<CaseSignals | null> {
  const review = await section<{ extraction?: { validation?: string } }>(caseId, "review.json");
  if (review?.extraction?.validation !== "OK") return null;
  const [classification, outcome, claims, args, reasoning, issues, lawRefs] = await Promise.all([
    section<{ classification?: { civil_branch?: string; subtopic?: string } }>(caseId, "classification.json"),
    section<{ outcome?: { cassation_outcome?: string; recurring_side?: string } }>(caseId, "outcome.json"),
    section<{ claims?: Array<{ outcome?: string; outcome_scope?: string }> }>(caseId, "claims.json"),
    section<{ arguments?: Array<{ type?: string; side?: string; outcome?: string }> }>(caseId, "arguments.json"),
    section<{ holdings?: Array<{ topic?: string; doctrine?: string }> }>(caseId, "reasoning.json"),
    section<{ issues?: Array<{ topic?: string }> }>(caseId, "issues.json"),
    section<{ refs?: RefLite[] }>(caseId, "law_refs.json"),
  ]);
  if (!outcome?.outcome?.cassation_outcome) return null;

  return {
    caseId,
    branch: classification?.classification?.civil_branch ?? "UNKNOWN",
    subtopic: classification?.classification?.subtopic ?? "",
    cassation: outcome.outcome.cassation_outcome,
    recurringSide: outcome.outcome.recurring_side ?? "UNKNOWN",
    claims: (claims?.claims ?? []).map((claim) => ({
      outcome: claim.outcome ?? "UNKNOWN",
      scope: claim.outcome_scope ?? "NONE",
    })),
    args: (args?.arguments ?? []).map((argument) => ({
      type: argument.type ?? "UNKNOWN",
      side: argument.side ?? "UNKNOWN",
      outcome: argument.outcome ?? "UNKNOWN",
    })),
    holdings: (reasoning?.holdings ?? []).map((holding) => ({
      topic: holding.topic ?? "",
      doctrine: holding.doctrine ?? "UNKNOWN",
    })),
    issues: (issues?.issues ?? []).map((issue) => ({ topic: issue.topic ?? "" })),
    laws: (lawRefs?.refs ?? []).map((ref) => ({
      boe_id: ref.boe_id ?? null,
      sigla: ref.norma ?? "",
      status: ref.status ?? "UNKNOWN",
    })),
  };
}

// 8 casos × 8 ficheros: caro; el corpus cambia solo al enriquecer.
const patternsCache = new Map<string, { at: number; value: ReturnType<typeof aggregate> | null }>();

export async function computePatterns(
  caseIds: string[],
  minSupport = 5,
): Promise<ReturnType<typeof aggregate> | null> {
  const clave = `${minSupport}|${caseIds.join(",")}`;
  return memoPorClave(patternsCache, clave, 120_000, async () => {
    const signals = await Promise.all(caseIds.map((caseId) => loadSignals(caseId)));
    const valid = signals.filter((item): item is CaseSignals => item !== null);
    return valid.length === 0 ? null : aggregate(valid, minSupport);
  });
}

export interface ReviewStats {
  total: number;
  enriched: number;
  byStatus: Record<string, number>;
  pending: CaseListItem[];
  next: CaseListItem | null;
  cachedAt: number;
}

let reviewStats: { value: ReviewStats; at: number } | null = null;

const REVIEW_TTL_MS = 15_000;

export async function getReviewStats(force = false): Promise<ReviewStats> {
  if (!force && reviewStats && Date.now() - reviewStats.at < REVIEW_TTL_MS) return reviewStats.value;
  const all = await listCases();
  const byStatus: Record<string, number> = {};
  for (const item of all) byStatus[item.reviewStatus] = (byStatus[item.reviewStatus] ?? 0) + 1;
  const pending = all
    .filter((item) => item.enriched && item.reviewStatus === "UNREVIEWED")
    .sort((a, b) => a.id.localeCompare(b.id));
  const value: ReviewStats = {
    total: all.length,
    enriched: all.filter((item) => item.enriched).length,
    byStatus,
    pending,
    next: pending[0] ?? null,
    cachedAt: Date.now(),
  };
  reviewStats = { value, at: Date.now() };
  return value;
}

export interface OutcomeTotals {
  total: number;
  enriched: number;
  byBranch: Array<{ branch: string; count: number }>;
  byOutcome: Array<{ outcome: string; count: number }>;
}

export async function getDashboard(): Promise<OutcomeTotals> {
  const cases = await listCases();
  const branches = new Map<string, number>();
  const outcomes = new Map<string, number>();
  for (const item of cases) {
    branches.set(item.branch, (branches.get(item.branch) ?? 0) + 1);
    outcomes.set(item.outcome, (outcomes.get(item.outcome) ?? 0) + 1);
  }
  return {
    total: cases.length,
    enriched: cases.filter((item) => item.enriched).length,
    byBranch: [...branches.entries()]
      .map(([branch, count]) => ({ branch, count }))
      .sort((a, b) => b.count - a.count),
    byOutcome: [...outcomes.entries()]
      .map(([outcome, count]) => ({ outcome, count }))
      .sort((a, b) => b.count - a.count),
  };
}




export * from "./dataset-estado";

export interface GrupoFrasesView {
  origen: "Hechos" | "Fundamentos" | "Alegaciones" | "Pretensiones" | "Cronología";
  ejemplo: string;
  total: number;
  homogenea: number;
  distribucion: Record<string, number>;
  instancias: Array<{ instancia: string; demandante: number; demandado: number; parcial: number }>;
  ramas: Record<string, number>;
  casos: Array<{
    caseId: string;
    outcome: string;
    headline: string;
    /** Rama, frase y decisiones de ESTE caso: permiten recalcular el grupo
     * sobre los casos visibles sin arrastrar totales globales. */
    branch: string;
    frase: string;
    decisiones: Array<{ instance: string; result: string }>;
  }>;
}

let frasesCache: { value: GrupoFrasesView[]; at: number } | null = null;

/**
 * Frases que se repiten en varios casos (hechos y fundamentos) y cómo acabó
 * cada uno. Cache 60 s: lee facts/razonamiento de todos los casos.
 */
export async function getGruposFrases(): Promise<GrupoFrasesView[]> {
  if (frasesCache && Date.now() - frasesCache.at < 60_000) return frasesCache.value;

  const items = await listCases();
  const titulos = new Map(items.map((item) => [item.id, item.headline]));
  const ramas = new Map(items.map((item) => [item.id, item.branch]));

  const hechos: FraseCaso[] = [];
  const fundamentos: FraseCaso[] = [];
  const alegaciones: FraseCaso[] = [];
  const pretensiones: FraseCaso[] = [];
  const cronologia: FraseCaso[] = [];
  const mapaInstancias = new Map<
    string,
    Array<{ instance: string; result: string }>
  >();

  const cortar = (texto: string, destino: FraseCaso[], caseId: string, outcome: string, max: number) => {
    let dentro = 0;
    for (const sentencia of texto.split(/(?<=[.?!])\s+/)) {
      if (dentro >= max) break;
      const limpia = sentencia.replace(/\s+/g, " ").trim();
      if (limpia.length < 25 || limpia.length > 240) continue;
      destino.push({ caseId, outcome, texto: limpia });
      dentro += 1;
    }
  };

  for (const item of items) {
    const [facts, reasoning, argumentos, claims, timeline, outcome] = await Promise.all([
      section<{ facts?: Array<{ description?: string }> }>(item.id, "facts.json"),
      section<{ holdings?: Array<{ statement?: string }> }>(item.id, "reasoning.json"),
      section<{ arguments?: Array<{ description?: string }> }>(item.id, "arguments.json"),
      section<{ claims?: Array<{ description?: string }> }>(item.id, "claims.json"),
      section<{ events?: Array<{ description?: string }> }>(item.id, "timeline.json"),
      section<{ outcome?: { decisions?: Array<{ instance?: string; result?: string }> } }>(
        item.id,
        "outcome.json",
      ),
    ]);
    for (const claim of claims?.claims ?? []) {
      if (claim.description) cortar(claim.description, pretensiones, item.id, item.outcome, 6);
    }
    for (const evento of timeline?.events ?? []) {
      if (evento.description) cortar(evento.description, cronologia, item.id, item.outcome, 5);
    }
    mapaInstancias.set(
      item.id,
      (outcome?.outcome?.decisions ?? [])
        .filter((decision) => decision.instance && decision.result)
        .map((decision) => ({ instance: decision.instance!, result: decision.result! })),
    );
    for (const fact of facts?.facts ?? []) {
      if (fact.description) cortar(fact.description, hechos, item.id, item.outcome, 8);
    }
    for (const holding of reasoning?.holdings ?? []) {
      if (holding.statement) cortar(holding.statement, fundamentos, item.id, item.outcome, 6);
    }
    for (const argumento of argumentos?.arguments ?? []) {
      if (argumento.description) cortar(argumento.description, alegaciones, item.id, item.outcome, 8);
    }
  }

  const agrupar = (
    pool: FraseCaso[],
    origen: GrupoFrasesView["origen"],
  ): GrupoFrasesView[] =>
    agruparFrases(pool, 3, 0.5, 6, 0.7)
      .slice(0, 6)
      .map((grupo) => {
        const porInstancia = new Map<
          string,
          { demandante: number; demandado: number; parcial: number }
        >();
        for (const caso of grupo.casos) {
          for (const decision of mapaInstancias.get(caso.caseId) ?? []) {
            const fila =
              porInstancia.get(decision.instance) ?? { demandante: 0, demandado: 0, parcial: 0 };
            if (decision.result === "FAVOR_PLAINTIFF") fila.demandante += 1;
            else if (decision.result === "FAVOR_DEFENDANT") fila.demandado += 1;
            else if (decision.result === "PARTIAL") fila.parcial += 1;
            porInstancia.set(decision.instance, fila);
          }
        }
        return {
          origen,
          ejemplo: grupo.ejemplo,
          total: grupo.total,
          homogenea: Math.round(grupo.homogenea * 100),
          distribucion: grupo.distribucion,
          instancias: [...porInstancia.entries()].map(([instancia, fila]) => ({
            instancia,
            ...fila,
          })),
          ramas: grupo.casos.reduce<Record<string, number>>((acc, caso) => {
            const rama = ramas.get(caso.caseId) ?? "UNKNOWN";
            acc[rama] = (acc[rama] ?? 0) + 1;
            return acc;
          }, {}),
          casos: grupo.casos.map((caso) => ({
            caseId: caso.caseId,
            outcome: caso.outcome,
            frase: caso.texto,
            headline: titulos.get(caso.caseId) ?? caso.caseId,
            branch: ramas.get(caso.caseId) ?? "UNKNOWN",
            decisiones: mapaInstancias.get(caso.caseId) ?? [],
          })),
        };
      });

  const value = [
    ...agrupar(hechos, "Hechos"),
    ...agrupar(fundamentos, "Fundamentos"),
    ...agrupar(alegaciones, "Alegaciones"),
    ...agrupar(pretensiones, "Pretensiones"),
    ...agrupar(cronologia, "Cronología"),
  ];
  frasesCache = { value, at: Date.now() };
  return value;
}

export interface DoctrinaCitada {
  ref: string;
  date: string;
  quote: string;
  role: string;
  enCorpus: boolean;
  caseId: string | null;
}

/** Sentencias que las partes citan (con su texto) y si las tienes en el corpus. */
export async function getDoctrinaCitada(caseId: string): Promise<DoctrinaCitada[]> {
  const ficha = await readJson<{
    citations?: Array<{ ref?: string; date?: string; quote?: string; role?: string }>;
  }>(path.join(repoRoot(), "cases", caseId, "structured", "cited_case_law.json"));
  const manifest = await readJson<{
    entries?: Array<{ caseDir: string; pdf: { roj: string | null } }>;
  }>(path.join(repoRoot(), "cases", "manifest.json"));
  const rojos = (manifest?.entries ?? [])
    .map((entry) => ({ caseDir: entry.caseDir, roj: entry.pdf.roj }))
    .filter((entry): entry is { caseDir: string; roj: string } => Boolean(entry.roj));

  const vistas = new Set<string>();
  const out: DoctrinaCitada[] = [];
  for (const cita of ficha?.citations ?? []) {
    const ref = (cita.ref ?? "").trim();
    if (!ref || vistas.has(ref)) continue;
    vistas.add(ref);
    const enCorpus = rojos.find((entry) => ref.includes(entry.roj!));
    out.push({
      ref,
      date: cita.date ?? "",
      quote: (cita.quote ?? "").replace(/\s+/g, " ").slice(0, 180),
      role: cita.role ?? "",
      enCorpus: Boolean(enCorpus),
      caseId: enCorpus?.caseDir ?? null,
    });
    if (out.length >= 12) break;
  }
  return out;
}

export interface ExitoArgumento {
  tipo: string;
  lado: string;
  aceptados: number;
  rechazados: number;
  parciales: number;
  sinAnalizar: number;
  total: number;
  exito: number;
}

const exitoCache = new Map<string, { at: number; value: ExitoArgumento[] }>();

/** Éxito de cada tipo de argumento y de cada lado sobre `caseIds` (los que ve
 * el actor): recorrer el corpus entero mezclaba agregados de otros despachos. */
export async function getExitoArgumentos(caseIds: string[]): Promise<ExitoArgumento[]> {
  return memoPorClave(exitoCache, caseIds.join(","), 60_000, async () => {
    const mapa = new Map<string, ExitoArgumento>();
    for (const id of caseIds) {
      const args = await section<{
        arguments?: Array<{ type?: string; side?: string; outcome?: string }>;
      }>(id, "arguments.json");
      for (const argumento of args?.arguments ?? []) {
        const tipo = (argumento.type ?? "UNKNOWN").toUpperCase();
        const lado = (argumento.side ?? "UNKNOWN").toUpperCase();
        const key = `${tipo}|${lado}`;
        const fila =
          mapa.get(key) ??
          ({ tipo, lado, aceptados: 0, rechazados: 0, parciales: 0, sinAnalizar: 0, total: 0, exito: 0 } satisfies ExitoArgumento);
        fila.total += 1;
        const outcome = (argumento.outcome ?? "").toUpperCase();
        if (outcome === "ACCEPTED") fila.aceptados += 1;
        else if (outcome === "REJECTED") fila.rechazados += 1;
        else if (outcome === "PARTIALLY_ACCEPTED") fila.parciales += 1;
        else fila.sinAnalizar += 1;
        mapa.set(key, fila);
      }
    }

    return [...mapa.values()]
      .map((fila) => ({
        ...fila,
        exito:
          fila.aceptados + fila.rechazados > 0
            ? Math.round((fila.aceptados * 100) / (fila.aceptados + fila.rechazados))
            : 0,
      }))
      .filter((fila) => fila.aceptados + fila.rechazados >= 3)
      .sort((a, b) => b.aceptados + b.rechazados - (a.aceptados + a.rechazados));
  });
}

/**
 * Los grupos de frases recuentados sobre un conjunto de casos (los visibles,
 * los de un periodo, los de un tema…). TODO lo que pinta después —ejemplo,
 * ramas, instancias, distribución— se recalcula aquí: antes se quedaban los
 * totales globales del grupo y se colaban datos de casos ajenos.
 */
export function filtrarFrasesDelTema(
  grupos: GrupoFrasesView[],
  caseIds: Set<string>,
  limite = 5,
): GrupoFrasesView[] {
  return grupos
    .map((grupo) => {
      const casos = grupo.casos.filter((caso) => caseIds.has(caso.caseId));
      if (casos.length === 0) return null;

      const distribucion: Record<string, number> = {};
      for (const caso of casos) distribucion[caso.outcome] = (distribucion[caso.outcome] ?? 0) + 1;
      const maximo = Math.max(...Object.values(distribucion));

      const porInstancia = new Map<
        string,
        { demandante: number; demandado: number; parcial: number }
      >();
      const ramas: Record<string, number> = {};
      for (const caso of casos) {
        ramas[caso.branch] = (ramas[caso.branch] ?? 0) + 1;
        for (const decision of caso.decisiones) {
          const fila =
            porInstancia.get(decision.instance) ?? { demandante: 0, demandado: 0, parcial: 0 };
          if (decision.result === "FAVOR_PLAINTIFF") fila.demandante += 1;
          else if (decision.result === "FAVOR_DEFENDANT") fila.demandado += 1;
          else if (decision.result === "PARTIAL") fila.parcial += 1;
          porInstancia.set(decision.instance, fila);
        }
      }

      // El ejemplo tiene que ser texto de un caso del conjunto: si el original
      // venía de un caso ajeno, se sustituye por la frase de uno de los suyos.
      const propio = casos.find((caso) => caso.frase === grupo.ejemplo);
      const ejemplo = propio
        ? propio.frase
        : (casos.find((caso) => caso.frase)?.frase ?? grupo.ejemplo);

      return {
        ...grupo,
        ejemplo,
        casos,
        distribucion,
        homogenea: Math.round((maximo * 100) / casos.length),
        total: casos.length,
        ramas,
        instancias: [...porInstancia.entries()].map(([instancia, fila]) => ({
          instancia,
          ...fila,
        })),
      };
    })
    .filter((grupo): grupo is GrupoFrasesView => grupo !== null && grupo.total >= 2)
    .sort((a, b) => b.homogenea - a.homogenea || b.total - a.total)
    .slice(0, limite);
}

function orgFile(orgId: string, nombre: string): string {
  const seguro = orgId.replace(/[^\w-]/g, "_").slice(0, 40) || "sin-org";
  return path.join(repoRoot(), "data", "org", seguro, nombre);
}

function patronesVistosPath(orgId: string): string {
  return orgFile(orgId, "patrones_vistos.json");
}

/** Patrones emergentes que ya ha revisado este despacho. */
export async function getPatronesVistos(orgId: string): Promise<string[]> {
  const list = await readJson<string[]>(patronesVistosPath(orgId));
  return Array.isArray(list) ? list : [];
}

export async function marcarPatronVisto(orgId: string, ejemplo: string): Promise<void> {
  const actuales = await getPatronesVistos(orgId);
  if (actuales.includes(ejemplo)) return;
  const siguiente = [...actuales, ejemplo.slice(0, 300)].slice(-200);
  await fs.mkdir(path.dirname(patronesVistosPath(orgId)), { recursive: true });
  await fs.writeFile(patronesVistosPath(orgId), `${JSON.stringify(siguiente, null, 2)}\n`, "utf8");
}

export async function desmarcarPatrones(orgId: string): Promise<void> {
  await fs.writeFile(patronesVistosPath(orgId), "[]\n", "utf8");
}

function casosOrgPath(): string {
  return path.join(repoRoot(), "data", "casos_org.json");
}

/**
 * Despacho propietario del caso (quien lo subió). Un despacho no tiene
 * derechos sobre los de otro: cada caso queda con la firma de quien lo subió
 * y los demás solo entran por concesión expresa (share grants).
 */
export async function getOrgDelCaso(caseId: string): Promise<string | null> {
  const data = await readJson<Record<string, string>>(casosOrgPath());
  return data?.[caseId] ?? null;
}

export async function setOrgDelCaso(caseId: string, orgId: string): Promise<void> {
  const data = (await readJson<Record<string, string>>(casosOrgPath())) ?? {};
  if (data[caseId] === orgId) return;
  data[caseId] = orgId;
  await fs.mkdir(path.dirname(casosOrgPath()), { recursive: true });
  await fs.writeFile(casosOrgPath(), `${JSON.stringify(data, null, 2)}\n`, "utf8");
}

/** Mapa caso → despacho propietario (lectura única del fichero). */
export async function getMapaOrgs(): Promise<Record<string, string>> {
  return (await readJson<Record<string, string>>(casosOrgPath())) ?? {};
}

function clientesPath(): string {
  return path.join(repoRoot(), "data", "casos_cliente.json");
}

/** Mapa caso → cliente/encargo (lo rellena el despacho desde la ficha). */
export async function getClientes(): Promise<Record<string, string>> {
  const data = await readJson<Record<string, string>>(clientesPath());
  return data && typeof data === "object" ? data : {};
}

export async function setCliente(caseId: string, cliente: string): Promise<void> {
  const data = await getClientes();
  if (cliente.trim()) data[caseId] = cliente.trim().slice(0, 80);
  else delete data[caseId];
  await fs.mkdir(path.dirname(clientesPath()), { recursive: true });
  await fs.writeFile(clientesPath(), `${JSON.stringify(data, null, 2)}\n`, "utf8");
}

export interface VistaGuardada {
  nombre: string;
  qs: Record<string, string>;
}

function vistasPath(orgId: string): string {
  return orgFile(orgId, "vistas_guardadas.json");
}

export async function getVistas(orgId: string): Promise<VistaGuardada[]> {
  const list = await readJson<VistaGuardada[]>(vistasPath(orgId));
  return Array.isArray(list) ? list : [];
}

export async function saveVista(orgId: string, vista: VistaGuardada): Promise<VistaGuardada[]> {
  const actuales = await getVistas(orgId);
  const siguiente = [vista, ...actuales.filter((item) => item.nombre !== vista.nombre)].slice(0, 20);
  await fs.mkdir(path.dirname(vistasPath(orgId)), { recursive: true });
  await fs.writeFile(vistasPath(orgId), `${JSON.stringify(siguiente, null, 2)}\n`, "utf8");
  return siguiente;
}

export async function deleteVista(orgId: string, nombre: string): Promise<VistaGuardada[]> {
  const siguiente = (await getVistas(orgId)).filter((item) => item.nombre !== nombre);
  await fs.writeFile(vistasPath(orgId), `${JSON.stringify(siguiente, null, 2)}\n`, "utf8");
  return siguiente;
}

export interface EntradaHistorialAlertas {
  fecha: string;
  total: number;
  vigencia: number;
  dividido: number;
  calidad: number;
  emergentes: number;
}

function historialAlertasPath(): string {
  return path.join(repoRoot(), "data", "alertas_historial.json");
}

export async function getHistorialAlertas(): Promise<EntradaHistorialAlertas[]> {
  const list = await readJson<EntradaHistorialAlertas[]>(historialAlertasPath());
  return Array.isArray(list) ? list : [];
}

/**
 * Guarda el snapshot del día. Escritura idempotente condicionada: solo
 * escribe si AÚN no hay entrada de hoy (el primer visitante del día), así
 * que una segunda petición del mismo día no vuelve a tocar el fichero. La
 * lectura y la escritura van dentro de la cadena para que dos GET
 * simultáneos (el primero de ambos días) no dupliquen la entrada.
 */
export async function registrarAlertasDelDia(
  entrada: EntradaHistorialAlertas,
): Promise<EntradaHistorialAlertas[]> {
  return conLock(historialAlertasPath(), async () => {
    const historial = await getHistorialAlertas();
    const ultimo = historial[historial.length - 1];
    if (ultimo?.fecha === entrada.fecha) return historial;
    const siguiente = [...historial, entrada].slice(-180);
    await fs.mkdir(path.dirname(historialAlertasPath()), { recursive: true });
    await fs.writeFile(historialAlertasPath(), `${JSON.stringify(siguiente, null, 2)}\n`, "utf8");
    return siguiente;
  });
}

/** Días desde la última revisión (o desde el análisis si no se ha revisado). */
export function diasSinTocar(item: Pick<CaseListItem, "reviewedAt" | "generatedAt">): number {
  const ultima = (item.reviewedAt || item.generatedAt || "").slice(0, 10);
  if (!ultima) return 9999;
  const tiempo = Date.parse(ultima);
  if (Number.isNaN(tiempo)) return 9999;
  return Math.max(0, Math.floor((Date.now() - tiempo) / 86_400_000));
}

export interface Duplicado {
  campo: "ROJ" | "ECLI";
  valor: string;
  casos: string[];
}

/** Mismo ROJ o ECLI en más de un caso: posible PDF repetido en el corpus.
 * Los archivados no cuentan: si un duplicado ya está archivado, la alerta
 * está resuelta. */
export async function getDuplicados(): Promise<Duplicado[]> {
  const manifest = await readJson<{
    entries?: Array<{ caseDir: string; pdf: { roj: string | null; ecli: string | null } }>;
  }>(path.join(repoRoot(), "cases", "manifest.json"));

  const entradas: Array<{ caseDir: string; pdf: { roj: string | null; ecli: string | null } }> = [];
  for (const entry of manifest?.entries ?? []) {
    if (await isArchived(entry.caseDir)) continue;
    entradas.push(entry);
  }

  const porRojo = new Map<string, string[]>();
  const porEcli = new Map<string, string[]>();
  for (const entry of entradas) {
    if (entry.pdf.roj) porRojo.set(entry.pdf.roj, [...(porRojo.get(entry.pdf.roj) ?? []), entry.caseDir]);
    if (entry.pdf.ecli && entry.pdf.ecli !== "UNKNOWN") {
      porEcli.set(entry.pdf.ecli, [...(porEcli.get(entry.pdf.ecli) ?? []), entry.caseDir]);
    }
  }

  const out: Duplicado[] = [];
  for (const [valor, casos] of porRojo) {
    if (casos.length > 1) out.push({ campo: "ROJ", valor, casos });
  }
  for (const [valor, casos] of porEcli) {
    if (casos.length > 1 && !out.some((item) => item.campo === "ROJ" && item.valor.includes(valor))) {
      out.push({ campo: "ECLI", valor, casos });
    }
  }
  return out.slice(0, 10);
}

export interface Recomendaciones {
  frases: GrupoFrasesView[];
  argumentos: Array<{ caseId: string; type: string; description: string }>;
  leyes: Array<{
    norma: string;
    boe_id: string;
    block_id: string | null;
    article: number;
    casos: number;
  }>;
}

/**
 * Qué ha funcionado en los casos parecidos: frases homogéneas que aparecen en
 * ellos, argumentos aceptados y leyes verificadas citadas. Gratis (solo JSON).
 * `permitido(caseId)` descarta cualquier similar que el actor no vea: los
 * argumentos y leyes que salen de aquí son texto de otros casos.
 */
export async function getRecomendaciones(
  caseId: string,
  similares: string[],
  permitido: (caseId: string) => boolean = () => true,
): Promise<Recomendaciones> {
  const visibles = similares.filter((id) => permitido(id));
  const conjunto = new Set([caseId, ...visibles]);
  const frases = filtrarFrasesDelTema(await getGruposFrases(), conjunto, 12);

  const argumentos: Recomendaciones["argumentos"] = [];
  const leyesMap = new Map<string, Recomendaciones["leyes"][number]>();

  for (const id of visibles.slice(0, 6)) {
    const [args, refs] = await Promise.all([
      section<{
        arguments?: Array<{
          type?: string;
          outcome?: string;
          description?: string;
          importance?: number;
        }>;
      }>(id, "arguments.json"),
      section<{
        refs?: Array<{
          status?: string;
          boe_id?: string | null;
          norma?: string;
          articles?: Array<{ number?: number; block_id?: string | null }>;
        }>;
      }>(id, "law_refs.json"),
    ]);

    const aceptados = (args?.arguments ?? [])
      .filter((argumento) => (argumento.outcome ?? "").toUpperCase() === "ACCEPTED")
      .sort((a, b) => (b.importance ?? 0) - (a.importance ?? 0));
    for (const argumento of aceptados) {
      if (argumentos.length >= 12) break;
      argumentos.push({
        caseId: id,
        type: (argumento.type ?? "").toUpperCase(),
        description: (argumento.description ?? "").replace(/\s+/g, " ").slice(0, 240),
      });
    }

    for (const ref of refs?.refs ?? []) {
      if (ref.status !== "VERIFIED" || !ref.boe_id) continue;
      for (const articulo of ref.articles ?? []) {
        const key = `${ref.boe_id}|${articulo.block_id ?? ""}|${articulo.number ?? 0}`;
        const fila =
          leyesMap.get(key) ??
          ({
            norma: ref.norma ?? "",
            boe_id: ref.boe_id,
            block_id: articulo.block_id ?? null,
            article: articulo.number ?? 0,
            casos: 0,
          } satisfies Recomendaciones["leyes"][number]);
        fila.casos += 1;
        leyesMap.set(key, fila);
      }
    }
  }

  return {
    frases,
    argumentos,
    leyes: [...leyesMap.values()].sort((a, b) => b.casos - a.casos).slice(0, 6),
  };
}
