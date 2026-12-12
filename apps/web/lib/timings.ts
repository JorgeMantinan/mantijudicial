import fs from "node:fs/promises";
import path from "node:path";
import { repoRoot } from "./dataset-base";

export interface Medicion {
  at: string;
  ms: number;
  /** Ruta normalizada (los ids sueltos se plantillan para no reventar el agregado). */
  ruta: string;
}

const buffer: Medicion[] = [];
/** Histórico persistido en `data/rendimiento.json`: se carga al arrancar y
 * solo se escribe si la carga fue correcta, para no pisar un fichero que
 * no se ha podido leer. */
let historial: Medicion[] = [];
let historialCargado = false;
let historialSucio = false;
let ultimaEscritura = 0;
const HISTORICO_MAX = 10_000;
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

/**
 * Tiempo de una página completa (layout + datos + render), medido con
 * `after()` en el layout raíz: el callback corre cuando la respuesta ya está
 * enviada, así que recoge todo el trabajo de servidor de la petición.
 * La sesión vive en memoria (se borra al reiniciar) y el histórico se
 * persiste en `data/rendimiento.json` (fuera de git, rama `data`).
 */
export function registrarPagina(ms: number, ruta: string): void {
  const medicion: Medicion = {
    at: new Date().toISOString(),
    ms: Math.max(0, Math.round(ms)),
    ruta: normalizarRuta(ruta),
  };
  buffer.push(medicion);
  if (buffer.length > 300) buffer.shift();
  if (historialCargado) {
    historial.push(medicion);
    if (historial.length > HISTORICO_MAX) historial.splice(0, historial.length - HISTORICO_MAX);
    historialSucio = true;
    void guardarHistorial();
  }
}

/**
 * Carga el histórico en memoria. Se llama en el layout raíz (dentro de
 * `after()`), no en `instrumentation.ts`: ese archivo corre en otra instancia
 * de módulo y su carga no serviría a las páginas. Solo ENOENT deja el
 * histórico en marcha: si el fichero existe y no se puede leer, no se escribe
 * para no perderlo.
 */
export async function cargarHistorial(): Promise<number> {
  if (historialCargado) return historial.length;
  try {
    const bruto = JSON.parse(await fs.readFile(rutaHistorico(), "utf8")) as {
      mediciones?: Medicion[];
    };
    historial = Array.isArray(bruto.mediciones)
      ? bruto.mediciones.slice(-HISTORICO_MAX)
      : [];
    historialCargado = true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException)?.code === "ENOENT") {
      historialCargado = true;
    } else {
      console.warn(`[timings] No se pudo leer el histórico de rendimiento: ${String(error)}`);
    }
  }
  return historial.length;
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
      `${JSON.stringify({ actualizado: new Date().toISOString(), mediciones: historial })}\n`,
      "utf8",
    );
  } catch (error) {
    historialSucio = true;
    console.warn(`[timings] No se pudo guardar el histórico de rendimiento: ${String(error)}`);
  }
}

/** Mediciones disponibles para /eval: el histórico si está cargado (sesión +
 * lo persistido), si no, solo la sesión. */
export function medicionesDisponibles(): Medicion[] {
  return historialCargado ? historial : buffer;
}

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
 * visitadas primero; dentro, las más lentas. */
export function resumenPorRuta(limite = 15, fuente: Medicion[] = medicionesDisponibles()): ResumenRuta[] {
  const porRuta = new Map<string, Medicion[]>();
  for (const medicion of fuente) {
    const lista = porRuta.get(medicion.ruta) ?? [];
    lista.push(medicion);
    porRuta.set(medicion.ruta, lista);
  }
  const resumen: ResumenRuta[] = [...porRuta.entries()].map(([ruta, lista]) => {
    const ms = lista.map((item) => item.ms).sort((a, b) => a - b);
    const media = Math.round(ms.reduce((total, valor) => total + valor, 0) / ms.length);
    const posicionP95 = Math.max(0, Math.ceil(ms.length * 0.95) - 1);
    return {
      ruta,
      n: lista.length,
      media,
      p95: ms[posicionP95] ?? 0,
      max: ms[ms.length - 1] ?? 0,
      ultima: lista[lista.length - 1]?.at ?? "",
    };
  });
  return resumen.sort((a, b) => b.n - a.n || b.media - a.media).slice(0, limite);
}
