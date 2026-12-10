import type { SearchDoc } from "./search.js";

/** Frase candidata tal y como viene en `structured/frases_candidatas.json`
 * (rubric `frases-v1`: cita verbatim con criterio, no frase de cajón). */
export interface FraseCandidata {
  texto?: string;
  tipo?: string;
  relevancia?: string;
  por_que?: string;
}

/**
 * Documentos BM25 de las frases candidatas de un caso.
 *
 * Sin esto, las frases del sprint solo se veían dentro de la ficha de su caso:
 * indexarlas permite localizar la doctrina útil desde la búsqueda general,
 * filtrando por rama/resultado igual que el resto de documentos.
 *
 * `meta` es el mismo objeto que ya llevan los documentos del caso, de modo que
 * los filtros (`branch`, `outcome`) le afectan igual; el id lleva `#FRASE-n`
 * para que la visibilidad por caso (`id.split("#")[0]`) siga funcionando.
 */
/** El título es la propia cita: en la lista de resultados se muestra recortado
 * a dos líneas (clase `cita`, ver `globals.css`), pero en el índice va
 * entero, que es lo que permite el bonus por frase exacta. */
export function docsDeFrases(
  caseId: string,
  frases: FraseCandidata[] | null | undefined,
  meta: Record<string, string | undefined>,
): SearchDoc[] {
  const docs: SearchDoc[] = [];
  (frases ?? []).forEach((frase, index) => {
    const texto = frase.texto?.trim();
    if (!texto) return;
    docs.push({
      id: `${caseId}#FRASE-${index + 1}`,
      kind: "frase",
      title: texto,
      // El cuerpo solo lleva el «por qué»: repetir la cita aquí la haría
      // aparecer dos veces en el fragmento (snippet) de cada resultado.
      body: frase.por_que?.trim() ?? "",
      meta: { ...meta, tipo: frase.tipo ?? "", relevancia: frase.relevancia ?? "" },
    });
  });
  return docs;
}
