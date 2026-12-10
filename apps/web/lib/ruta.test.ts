import { describe, expect, it } from "vitest";
import { candidatosParam, descifrarParam } from "./ruta";

describe("candidatosParam", () => {
  it("devuelve solo el valor cuando no hay nada que descifrar", () => {
    expect(candidatosParam("actos propios")).toEqual(["actos propios"]);
    expect(candidatosParam("case_000001")).toEqual(["case_000001"]);
    expect(candidatosParam("BOE-A-2000-323")).toEqual(["BOE-A-2000-323"]);
  });

  it("ofrece las dos formas cuando llega percent-encoded", () => {
    // Así llega /temas/actos%20propios en esta versión de Next.
    expect(candidatosParam("actos%20propios")).toEqual(["actos%20propios", "actos propios"]);
    expect(candidatosParam("Garc%C3%ADa")).toEqual(["Garc%C3%ADa", "García"]);
  });

  it("aguanta un % literal que no es percent-encoding", () => {
    // «100% legal» ya descifrado: decodeURIComponent lanza y se conserva.
    expect(candidatosParam("100% legal")).toEqual(["100% legal"]);
    expect(descifrarParam("100% legal")).toBe("100% legal");
  });

  it("descifra doble codificación (nombre que contenía %20 literal)", () => {
    expect(descifrarParam("Cliente%2520Prueba")).toBe("Cliente%20Prueba");
  });
});

describe("descifrarParam", () => {
  it("devuelve el texto real para pintar y enlazar", () => {
    expect(descifrarParam("actos%20propios")).toBe("actos propios");
    expect(descifrarParam("costas")).toBe("costas");
  });
});
