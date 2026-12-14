import { describe, expect, it } from "vitest";
import { parrafosDeComparacion } from "./comparacion-docx";
import type { CompareReport } from "@pipeline/compare";

const BASE = { id: "case_000034", headline: "Nulidad de cláusula suelo" };
const OTRO = { id: "case_000037", headline: "Impugnación de cláusula suelo" };

function reporte(parcial: Partial<CompareReport>): CompareReport {
  return {
    aplicabilidad: "ALTA",
    conclusion: "El caso de referencia resolvió la misma cuestión con estimación íntegra.",
    similitudes: [{ aspecto: "Misma cláusula", detalle: "Límite al tipo de interés", apoyo_case_id: "case_000037" }],
    diferencias: [{ aspecto: "Fecha", detalle: "Préstamo anterior", impacto: "Sin trascendencia" }],
    argumentos_efectivos: [
      { resultado: "ACCEPTED", argumento: "Falta de oferta vinculante", apoyo_case_id: "case_000037", apoyo_frase: "no hubo simulación" },
      { resultado: "REJECTED", argumento: "Prescripción alegada", apoyo_case_id: "case_000037", apoyo_frase: "UNKNOWN" },
    ],
    huecos: [{ descripcion: "Falta la escritura", como_cubrirlo: "Pedirla al registro" }],
    contraargumentos: [{ del_contrario: "El notario dio fe", nuestra_respuesta: "Fe de lectura, no de comprensión" }],
    riesgos: ["Que la instancia se entendiera por consentimiento tácito"],
    avisos: ["Análisis generado con asistencia de IA"],
    ...parcial,
  } as CompareReport;
}

describe("parrafosDeComparacion", () => {
  const lineas = parrafosDeComparacion(BASE, OTRO, reporte({}), "12/12/2026, 10:00");

  it("cabecera con los dos casos, aplicabilidad y fecha", () => {
    expect(lineas[0]).toContain("case_000034");
    expect(lineas[1]).toContain("case_000037");
    expect(lineas.join("\n")).toContain("Aplicabilidad: ALTA");
    expect(lineas.join("\n")).toContain("Generado: 12/12/2026, 10:00");
  });

  it("los títulos de sección van en mayúsculas (para que `crearDocx` los ponga en negrita)", () => {
    const texto = lineas.join("\n");
    for (const titulo of [
      "CONCLUSIÓN",
      "SIMILITUDES",
      "DIFERENCIAS",
      "ARGUMENTOS EFECTIVOS",
      "HUECOS DEL EXPEDIENTE",
      "CONTRAARGUMENTOS PREVISTOS",
      "RIESGOS",
      "AVISOS DEL ANÁLISIS",
    ]) {
      expect(texto, `falta ${titulo}`).toContain(`\n${titulo}\n`);
    }
  });

  it("cada apartado lleva sus campos (aspecto, impacto, cita, respuesta…)", () => {
    const texto = lineas.join("\n");
    expect(texto).toContain("Misma cláusula: Límite al tipo de interés [case_000037]");
    expect(texto).toContain("(impacto: Sin trascendencia)");
    expect(texto).toContain("cita: «no hubo simulación»");
    expect(texto).toContain("Prescripción alegada"); // sin cita: no añade «cita:»
    expect(texto).not.toContain("cita: «UNKNOWN»");
    expect(texto).toContain("• Falta la escritura → Pedirla al registro");
    expect(texto).toContain("Dirán: El notario dio fe — Respondemos: Fe de lectura");
  });

  it("omite las secciones vacías y no deja párrafos en blanco al final", () => {
    const vacio = parrafosDeComparacion(
      BASE,
      OTRO,
      { conclusion: "Solo conclusión." } as CompareReport,
    );
    expect(vacio.join("\n")).toContain("CONCLUSIÓN");
    expect(vacio.join("\n")).not.toContain("SIMILITUDES");
    expect(vacio[vacio.length - 1]).not.toBe("");
    expect(vacio.join("\n")).not.toMatch(/\n{3,}/);
  });
});
