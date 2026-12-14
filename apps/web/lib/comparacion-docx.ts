import type { CompareReport } from "@pipeline/compare";
import { ARG_OUTCOME, label } from "./labels";

export interface CasoComparado {
  id: string;
  headline: string;
}

/**
 * Párrafos del informe comparativo para exportarlo a `.docx` (misma máquina
 * que la ficha y el dossier: `pipeline/lib/docx.ts`).
 *
 * Los títulos de sección van en MAYÚSCULAS a propósito: `crearDocx` los
 * detecta y los pone en negrita, así que no hay que tocar el empaquetado.
 */
export function parrafosDeComparacion(
  base: CasoComparado,
  otro: CasoComparado,
  report: CompareReport,
  generado: string | null = null,
): string[] {
  const lineas: string[] = [
    `Caso base: ${base.headline} (${base.id})`,
    `Caso de referencia: ${otro.headline} (${otro.id})`,
  ];
  if (report.aplicabilidad) lineas.push(`Aplicabilidad: ${report.aplicabilidad}`);
  if (generado) lineas.push(`Generado: ${generado}`);
  lineas.push("");

  const seccion = (titulo: string, items: string[]) => {
    const limpios = items.filter((item) => item.trim().length > 0);
    if (limpios.length === 0) return;
    lineas.push(titulo, ...limpios, "");
  };

  if (report.conclusion) {
    seccion("CONCLUSIÓN", [report.conclusion]);
  }
  seccion(
    "SIMILITUDES",
    (report.similitudes ?? []).map(
      (item) =>
        `${item.aspecto}: ${item.detalle}${item.apoyo_case_id ? ` [${item.apoyo_case_id}]` : ""}`,
    ),
  );
  seccion(
    "DIFERENCIAS",
    (report.diferencias ?? []).map(
      (item) =>
        `${item.aspecto}: ${item.detalle}${item.impacto ? ` (impacto: ${item.impacto})` : ""}`,
    ),
  );
  seccion(
    "ARGUMENTOS EFECTIVOS",
    (report.argumentos_efectivos ?? []).map((item) => {
      const frase =
        item.apoyo_frase && item.apoyo_frase !== "UNKNOWN" ? ` · cita: «${item.apoyo_frase}»` : "";
      const apoyo = item.apoyo_case_id ? ` [${item.apoyo_case_id}]` : "";
      return `${label(ARG_OUTCOME, item.resultado)} — ${item.argumento}${frase}${apoyo}`;
    }),
  );
  seccion(
    "HUECOS DEL EXPEDIENTE",
    (report.huecos ?? []).map((item) => `• ${item.descripcion} → ${item.como_cubrirlo}`),
  );
  seccion(
    "CONTRAARGUMENTOS PREVISTOS",
    (report.contraargumentos ?? []).map(
      (item) => `Dirán: ${item.del_contrario} — Respondemos: ${item.nuestra_respuesta}`,
    ),
  );
  seccion("RIESGOS", report.riesgos ?? []);
  seccion("AVISOS DEL ANÁLISIS", report.avisos ?? []);

  // Sin párrafos vacíos al final.
  while (lineas.length > 0 && lineas[lineas.length - 1] === "") lineas.pop();
  return lineas;
}
