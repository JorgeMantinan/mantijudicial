import { describe, expect, it } from "vitest";
import { docsDeFrases } from "./frases_docs.js";
import { buildIndex, search } from "./search.js";

const META = { branch: "CONTRACTUAL", outcome: "DISMISSED", case: "case_000001" };

const FRASES = [
  {
    texto: "El pacto en el que se establezca la citada comisión por devolución, debe determinar de una forma explícita y clara el concepto y la cuantía concreta de la misma.",
    tipo: "DOCTRINA",
    relevancia: "ALTA",
    por_que: "Sirve para impugnar comisiones de devolución pactadas de modo genérico.",
  },
  { texto: "La legitimación exige una adecuación entre la titularidad jurídica afirmada.", tipo: "CRITERIO" },
];

describe("docsDeFrases", () => {
  it("crea un documento por frase con id, tipo y meta del caso", () => {
    const docs = docsDeFrases("case_000001", FRASES, META);

    expect(docs).toHaveLength(2);
    expect(docs[0]).toEqual({
      id: "case_000001#FRASE-1",
      kind: "frase",
      title: FRASES[0]!.texto,
      body: FRASES[0]!.por_que,
      meta: {
        branch: "CONTRACTUAL",
        outcome: "DISMISSED",
        case: "case_000001",
        tipo: "DOCTRINA",
        relevancia: "ALTA",
      },
    });
    // Sin `por_que` el cuerpo queda vacío y los campos opcionales no rompen.
    expect(docs[1]!.body).toBe("");
    expect(docs[1]!.meta.relevancia).toBe("");
    expect(docs[1]!.id).toBe("case_000001#FRASE-2");
  });

  it("guarda la cita entera en el título sin repetirla en el cuerpo", () => {
    // El recorte a dos líneas lo hace la web (clase `cita`): en el índice la
    // cita tiene que estar completa, que es lo que sostiene el bonus por
    // frase exacta y la búsqueda de citas largas (561 de 607 pasan de 140
    // caracteres).
    const largo = "palabra ".repeat(80).trim();
    const [doc] = docsDeFrases("case_000001", [{ texto: largo, por_que: "Motivo." }], META);

    expect(doc!.title).toBe(largo);
    expect(doc!.body).toBe("Motivo.");
    expect(doc!.body).not.toContain(largo);
  });

  it("ignora frases sin texto y devuelve vacío con listas nulas", () => {
    const docs = docsDeFrases(
      "case_000001",
      [{ texto: "   " }, { tipo: "CRITERIO" }, { texto: "Frase válida." }],
      META,
    );

    expect(docs.map((doc) => doc.id)).toEqual(["case_000001#FRASE-3"]);
    expect(docsDeFrases("case_000001", [], META)).toEqual([]);
    expect(docsDeFrases("case_000001", null, META)).toEqual([]);
    expect(docsDeFrases("case_000001", undefined, META)).toEqual([]);
  });

  it("se busca con el resto del índice y acepta el filtro por kind", () => {
    const docs = [
      {
        id: "case_000001",
        kind: "case" as const,
        title: "Comisión por devolución en el contrato marco",
        body: "Resumen del caso sobre comisiones bancarias.",
        meta: META,
      },
      ...docsDeFrases("case_000001", FRASES, META),
    ];
    const index = buildIndex(docs);

    const todos = search(index, "comisión devolución explícita", { limit: 10 });
    expect(todos.map((hit) => hit.id)).toContain("case_000001#FRASE-1");

    const soloFrases = search(index, "legitimación titularidad", { kinds: ["frase"], limit: 10 });
    expect(soloFrases).toHaveLength(1);
    expect(soloFrases[0]!.kind).toBe("frase");
    expect(soloFrases[0]!.meta.branch).toBe("CONTRACTUAL");
  });
});
