import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/**
 * El archivado es "oculto": fuera de /cases (salvo la casilla), del CSV y de
 * todos los agregados. Este test fija el comportamiento de `listCases`, que es
 * por donde pasan portada, informes, patrones, alertas y búsqueda.
 *
 * Se fija MANTIJUDICIAL_ROOT ANTES de importar dataset-base (resuelve la raíz
 * una sola vez y la cachea), por eso la importación es dinámica y este archivo
 * va aparte del resto de tests del módulo.
 */
let raiz = "";
let listCases: typeof import("./dataset-base").listCases;

beforeAll(async () => {
  raiz = fs.mkdtempSync(path.join(os.tmpdir(), "mj-archivados-"));
  for (const caso of ["case_000001", "case_000002", "case_000003"]) {
    fs.mkdirSync(path.join(raiz, "cases", caso, "structured"), { recursive: true });
    fs.writeFileSync(
      path.join(raiz, "cases", caso, "structured", "summary.json"),
      JSON.stringify({ summary: { headline: `Asunto de ${caso}` } }),
    );
  }
  fs.writeFileSync(
    path.join(raiz, "cases", "case_000002", "archived.flag"),
    `${new Date().toISOString()}\n`,
    "utf8",
  );
  process.env.MANTIJUDICIAL_ROOT = raiz;
  ({ listCases } = await import("./dataset-base"));
});

afterAll(() => {
  delete process.env.MANTIJUDICIAL_ROOT;
  fs.rmSync(raiz, { recursive: true, force: true });
});

describe("listCases y los casos archivados", () => {
  it("los archivados quedan fuera por defecto (agregados, CSV, búsqueda)", async () => {
    const casos = await listCases();
    expect(casos.map((item) => item.id)).toEqual(["case_000001", "case_000003"]);
  });

  it("se piden expresamente cuando la pantalla muestra archivados", async () => {
    const casos = await listCases({ archivados: true });
    expect(casos.map((item) => item.id)).toEqual([
      "case_000001",
      "case_000002",
      "case_000003",
    ]);
    expect(casos.find((item) => item.id === "case_000002")?.archived).toBe(true);
    expect(casos.find((item) => item.id === "case_000001")?.archived).toBe(false);
  });

  it("los filtros ordinarios siguen funcionando sobre el resultado", async () => {
    const casos = await listCases({ q: "Asunto de case_000002", archivados: true });
    expect(casos.map((item) => item.id)).toEqual(["case_000002"]);
    expect(await listCases({ q: "Asunto de case_000002" })).toEqual([]);
  });
});
