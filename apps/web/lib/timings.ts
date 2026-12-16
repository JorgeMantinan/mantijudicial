import fs from "node:fs/promises";
import path from "node:path";
import { repoRoot } from "./dataset-base";

export interface Medicion {
  at: string;
  ms: number;
  /** Ruta normalizada (los ids sueltos se plantillan para no reventar el agregado). */
  ruta: string;
}

/** Agregado por ruta: así el histórico no se limita a N mediciones crudas
 * (con crudas, a las pocas horas se llenaba y se perdía lo antiguo). */
interface RutaHistorico {
  n: number;
  suma: number;
  max: number;
  /** Últimas mediciones de la ruta: de ahí sale el p95. */
  muestras: number[];
  primera: string;
  ultima: string;
}

const buffer: Medicion[] = [];
const rutas = new Map<string, RutaHistorico>();
let historialCargado = false;
let historialSucio = false;
let ultimaEscritura = 0;

const SESION_MAX = 300;
const MUESTRAS_MAX = 300;
const INTERVALO_ESCRITURA_MS = 30_000;

/** `/cases/case_000034`, `/laws/BOE-A-2000-323` o un tema con espacios no
 * deben contar como su patrón: si no, la tabla de /eval tendría una fila por
 * caso, por norma o por tema del corpus. */
export function normalizarRuta(ruta: string): string {
  if (ruta === "/temas/comparar" || ruta === "/clientes/comparar") return ruta;
  return ruta
    .replace(/\/case_\d{6}/g, "/case_XXXXXX")
    .replace(/\/BOE-A-[^/?#]+/g, "/BOE-A-…")
    .replace(/^\/temas\/[^/?#]+/, "/temas/:tema")
    .replace(/^\/clientes\/[^/?#]+/, "/clientes/:cliente");
}

function rutaHistorico(): string {
  return path.join(repoRoot(), "data", "rendimiento.json");
}

function nuevaRuta(at: string): RutaHistorico {
  return { n: 0, suma: 0, max: 0, muestras: [], primera: at, ultima: at };
}

function agregar(ruta: string, ms: number, at: string): void {
  const registro = rutas.get(ruta) ?? nuevaRuta(at);
  registro.n += 1;
  registro.suma += ms;
  registro.max = Math.max(registro.max, ms);
  registro.muestras.push(ms);
  if (registro.muestras.length > MUESTRAS_MAX) registro.muestras.shift();
  registro.ultima = at;
  rutas.set(ruta, registro);
}

/** Une un registro leído del disco con el que haya en memoria (por si se
 * midió algo antes de cargar). */
function fusionar(ruta: string, otro: Partial<RutaHistorico>): void {
  const at = otro.ultima ?? new Date().toISOString();
  const registro = rutas.get(ruta) ?? nuevaRuta(otro.primera ?? at);
  registro.n += Number(otro.n) || 0;
  registro.suma += Number(otro.suma) || 0;
  registro.max = Math.max(registro.max, Number(otro.max) || 0);
  for (const muestra of Array.isArray(otro.muestras) ? otro.muestras : []) {
    if (typeof muestra === "number") registro.muestras.push(muestra);
  }
  if (registro.muestras.length > MUESTRAS_MAX) {
    registro.muestras.splice(0, registro.muestras.length - MUESTRAS_MAX);
  }
  if (otro.primera && (!registro.primera || otro.primera < registro.primera)) registro.primera = otro.primera;
  if (otro.ultima && (!registro.ultima || otro.ultima > registro.ultima)) registro.ultima = otro.ultima;
  rutas.set(ruta, registro);
}

/**
 * Tiempo de una página completa (layout + datos + render), medido con
 * `after()` en el layout raíz: el callback corre cuando la respuesta ya está
 * enviada, así que recoge todo el trabajo de servidor de la petición.
 * La sesión vive en memoria (se borra al reiniciar) y el histórico agregado
 * se persiste en `data/rendimiento.json` (fuera de git, rama `data`).
 */
export function registrarPagina(ms: number, ruta: string): void {
  const medicion: Medicion = {
    at: new Date().toISOString(),
    ms: Math.max(0, Math.round(ms)),
    ruta: normalizarRuta(ruta),
  };
  buffer.push(medicion);
  if (buffer.length > SESION_MAX) buffer.shift();
  agregar(medicion.ruta, medicion.ms, medicion.at);
  historialSucio = true;
  void guardarHistorial();
}

/** Carga el histórico agregado. Se llama en el layout raíz (antes de los
 * hijos), no en `instrumentation.ts`: ese archivo corre en otra instancia de
 * módulo y su carga no serviría a las páginas. Solo ENOENT deja el histórico
 * en marcha: si el fichero existe y no se puede leer, no se escribe para no
 * perderlo. Acepta el formato antiguo (`mediciones: []`) y lo convierte. */
export async function cargarHistorial(): Promise<number> {
  if (historialCargado) return rutas.size;
  try {
    const bruto = JSON.parse(await fs.readFile(rutaHistorico(), "utf8")) as {
      mediciones?: Array<{ at?: string; ms?: number; ruta?: string }>;
      rutas?: Record<string, Partial<RutaHistorico>>;
    };
    if (Array.isArray(bruto.mediciones)) {
      for (const medicion of bruto.mediciones) {
        fusionar(normalizarRuta(medicion.ruta ?? ""), {
          n: 1,
          suma: medicion.ms ?? 0,
          max: medicion.ms ?? 0,
          muestras: [medicion.ms ?? 0],
          primera: medicion.at,
          ultima: medicion.at,
        });
      }
    } else if (bruto.rutas && typeof bruto.rutas === "object") {
      for (const [ruta, registro] of Object.entries(bruto.rutas)) fusionar(ruta, registro);
    }
    historialCargado = true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException)?.code === "ENOENT") {
      historialCargado = true;
    } else {
      console.warn(`[timings] No se pudo leer el histórico de rendimiento: ${String(error)}`);
    }
  }
  return rutas.size;
}

/** Escritura diferida: como mucho una cada 30 s y solo si hay cambios. */
export async function guardarHistorial(fuerza = false): Promise<void> {
  if (!historialCargado || !historialSucio) return;
  const ahora = Date.now();
  if (!fuerza && ahora - ultimaEscritura < INTERVALO_ESCRITURA_MS) return;
  ultimaEscritura = ahora;
  historialSucio = false;
  try {
    await fs.mkdir(path.dirname(rutaHistorico()), { recursive: true });
    await fs.writeFile(
      rutaHistorico(),
      `${JSON.stringify({ actualizado: new Date().toISOString(), rutas: Object.fromEntries(rutas) })}\n`,
      "utf8",
    );
  } catch (error) {
    historialSucio = true;
    console.warn(`[timings] No se pudo guardar el histórico de rendimiento: ${String(error)}`);
  }
}

/** Medidas del histórico agregado (para el encabezado de /eval). */
export function estadisticasHistorico(): { n: number; desde: string | null } {
  let n = 0;
  let desde: string | null = null;
  for (const registro of rutas.values()) {
    n += registro.n;
    if (!desde || registro.primera < desde) desde = registro.primera;
  }
  return { n, desde };
}

/** Últimas mediciones de ESTA sesión (la lista reciente de /eval). */
export function ultimasMediciones(limite = 15): Medicion[] {
  return [...buffer].reverse().slice(0, limite);
}

export interface ResumenRuta {
  ruta: string;
  n: number;
  media: number;
  p95: number;
  max: number;
  ultima: string;
}

/** Agregado por ruta (lo que pinta /eval). Orden por defecto: las más
 * visitadas primero; dentro, las más lentas. El p95 sale de las últimas
 * `MUESTRAS_MAX` mediciones de cada ruta. */
export function resumenPorRuta(limite = 15): ResumenRuta[] {
  const resumen: ResumenRuta[] = [...rutas.entries()].map(([ruta, registro]) => {
    const muestras = [...registro.muestras].sort((a, b) => a - b);
    const posicionP95 = Math.max(0, Math.ceil(muestras.length * 0.95) - 1);
    return {
      ruta,
      n: registro.n,
      media: registro.n > 0 ? Math.round(registro.suma / registro.n) : 0,
      p95: muestras[posicionP95] ?? 0,
      max: registro.max,
      ultima: registro.ultima,
    };
  });
  return resumen.sort((a, b) => b.n - a.n || b.media - a.media).slice(0, limite);
}
