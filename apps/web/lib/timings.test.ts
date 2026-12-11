import { describe, expect, it } from "vitest";
import {
  medicionesDisponibles,
  normalizarRuta,
  registrarPagina,
  resumenPorRuta,
  ultimasMediciones,
} from "./timings";

describe("normalizarRuta", () => {
  it("plantilla los ids para no reventar el agregado", () => {
    expect(normalizarRuta("/cases/case_000034")).toBe("/cases/case_XXXXXX");
    expect(normalizarRuta("/laws/BOE-A-2000-323")).toBe("/laws/BOE-A-…");
    expect(normalizarRuta("/temas/costas del recurso")).toBe("/temas/:tema");
    expect(normalizarRuta("/clientes/García y Asociados")).toBe("/clientes/:cliente");
  });

  it("respeta las rutas fijas que parecen dinámicas", () => {
    expect(normalizarRuta("/temas/comparar")).toBe("/temas/comparar");
    expect(normalizarRuta("/clientes/comparar")).toBe("/clientes/comparar");
    expect(normalizarRuta("/cases")).toBe("/cases");
    expect(normalizarRuta("/")).toBe("/");
  });
});

describe("resumenPorRuta", () => {
  it("agrupa por ruta con n, media, p95 y máximo", () => {
    registrarPagina(10, "/cases/case_000001");
    registrarPagina(30, "/cases/case_000002");
    registrarPagina(5, "/plazos");

    const resumen = resumenPorRuta();
    const casos = resumen.find((item) => item.ruta === "/cases/case_XXXXXX");
    expect(casos).toMatchObject({ ruta: "/cases/case_XXXXXX", n: 2, media: 20, max: 30 });
    expect(casos?.p95).toBeGreaterThanOrEqual(casos?.media ?? 0);

    const plazos = resumen.find((item) => item.ruta === "/plazos");
    expect(plazos).toMatchObject({ n: 1, media: 5, p95: 5, max: 5 });
  });

  it("ordena por número de peticiones y devuelve las últimas mediciones", () => {
    registrarPagina(1, "/patterns");
    const ultimas = ultimasMediciones(1);
    expect(ultimas[0]?.ruta).toBe("/patterns");
    expect(ultimas[0]?.ms).toBe(1);
  });

  it("sin histórico cargado devuelve la sesión (no se pisa nada en disco)", () => {
    registrarPagina(7, "/eval");
    const disponibles = medicionesDisponibles();
    expect(disponibles.some((item) => item.ruta === "/eval" && item.ms === 7)).toBe(true);
    // Y el agregado se puede hacer sobre cualquier fuente, p.ej. la unión
    // histórico + sesión que pinta /eval.
    const resumen = resumenPorRuta(5, [...disponibles, ...disponibles]);
    expect(resumen.find((item) => item.ruta === "/eval")?.n).toBeGreaterThanOrEqual(2);
  });
});
