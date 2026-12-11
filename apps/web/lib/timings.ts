export interface Medicion {
  at: string;
  ms: number;
  /** Ruta normalizada (los ids sueltos se plantillan para no reventar el agregado). */
  ruta: string;
}

const buffer: Medicion[] = [];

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

/**
 * Tiempo de una página completa (layout + datos + render), medido con
 * `after()` en el layout raíz: el callback corre cuando la respuesta ya está
 * enviada, así que recoge todo el trabajo de servidor de la petición.
 * Solo memoria: se borra al reiniciar el proceso.
 */
export function registrarPagina(ms: number, ruta: string): void {
  buffer.push({
    at: new Date().toISOString(),
    ms: Math.max(0, Math.round(ms)),
    ruta: normalizarRuta(ruta),
  });
  if (buffer.length > 300) buffer.shift();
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
export function resumenPorRuta(limite = 15): ResumenRuta[] {
  const porRuta = new Map<string, Medicion[]>();
  for (const medicion of buffer) {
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
