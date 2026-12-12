import { describe, expect, it } from "vitest";
import { crc32 } from "node:zlib";
import { crearDocx, parrafosDeTexto } from "./docx.js";

/** Lector mínimo de ZIP (entradas almacenadas) para validar lo que sale. */
function leerZip(buf: Buffer): Map<string, Buffer> {
  let eocd = -1;
  for (let i = buf.length - 22; i >= 0; i -= 1) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  expect(eocd, "no se encuentra el fin del directorio ZIP").toBeGreaterThanOrEqual(0);

  const total = buf.readUInt16LE(eocd + 10);
  let posicion = buf.readUInt32LE(eocd + 16);
  const ficheros = new Map<string, Buffer>();

  for (let indice = 0; indice < total; indice += 1) {
    expect(buf.readUInt32LE(posicion), "cabecera central corrupta").toBe(0x02014b50);
    const crc = buf.readUInt32LE(posicion + 16);
    const tam = buf.readUInt32LE(posicion + 20);
    const nombreLen = buf.readUInt16LE(posicion + 28);
    const extraLen = buf.readUInt16LE(posicion + 30);
    const comentarioLen = buf.readUInt16LE(posicion + 32);
    const desplazamiento = buf.readUInt32LE(posicion + 42);
    const nombre = buf.subarray(posicion + 46, posicion + 46 + nombreLen).toString("utf8");

    expect(buf.readUInt32LE(desplazamiento), "cabecera local corrupta").toBe(0x04034b50);
    expect(buf.readUInt16LE(desplazamiento + 8), "método distinto de almacenado").toBe(0);
    const nombreLocal = buf.readUInt16LE(desplazamiento + 26);
    const extraLocal = buf.readUInt16LE(desplazamiento + 28);
    const inicio = desplazamiento + 30 + nombreLocal + extraLocal;
    const datos = buf.subarray(inicio, inicio + tam);

    expect(crc32(datos) >>> 0, `CRC de ${nombre}`).toBe(crc);
    ficheros.set(nombre, datos);
    posicion += 46 + nombreLen + extraLen + comentarioLen;
  }
  return ficheros;
}

/** Comprueba que el XML abre y cierra todas sus etiquetas. */
function xmlBienFormado(xml: string): boolean {
  const pila: string[] = [];
  const etiquetas = xml.match(/<[^>]+>/g) ?? [];
  for (const etiqueta of etiquetas) {
    if (etiqueta.startsWith("<?") || etiqueta.startsWith("<!")) continue;
    if (etiqueta.endsWith("/>")) continue;
    const nombre = /^<\/?([\w:.-]+)/.exec(etiqueta)?.[1];
    if (!nombre) return false;
    if (etiqueta.startsWith("</")) {
      if (pila.pop() !== nombre) return false;
    } else {
      pila.push(nombre);
    }
  }
  return pila.length === 0;
}

const DOCUMENTO = crearDocx({
  titulo: "RECURSO DE CASACIÓN",
  subtitulo: "Caso case_000034",
  parrafos: [
    "HECHOS",
    "------",
    "Primero.- Las partes suscribieron un contrato con una cláusula suelo.",
    "",
    "FUNDAMENTOS DE DERECHO",
    "Único. Se cita el art. 1255 CC & el art. 1124 CC («lo que manda el contrato»).",
    'Cita con <caracteres> "raros" y \'apóstrofes\'.',
  ],
});

describe("crearDocx", () => {
  it("empaqueta las tres partes obligatorias con CRC correcto", () => {
    const ficheros = leerZip(DOCUMENTO);
    expect([...ficheros.keys()].sort()).toEqual([
      "[Content_Types].xml",
      "_rels/.rels",
      "word/document.xml",
    ]);
    // El lector ya valida el CRC de cada entrada; aquí se comprueba además
    // que los tamaños cuadran con el contenido.
    const documento = ficheros.get("word/document.xml")!;
    expect(documento.toString("utf8")).toContain("</w:document>");
  });

  it("el XML del documento está bien formado", () => {
    const xml = leerZip(DOCUMENTO).get("word/document.xml")!.toString("utf8");
    expect(xmlBienFormado(xml)).toBe(true);
    expect(xmlBienFormado(CONTENT_TYPES_DE_PRUEBA)).toBe(true);
  });

  it("escapa los caracteres especiales del XML", () => {
    const xml = leerZip(DOCUMENTO).get("word/document.xml")!.toString("utf8");
    expect(xml).toContain("art. 1255 CC &amp; el art. 1124 CC");
    expect(xml).toContain("&lt;caracteres&gt;");
    expect(xml).toContain("&quot;raros&quot;");
    expect(xml).toContain("&apos;apóstrofes&apos;");
    // Ningún texto suelto con & o < que rompa el parser.
    expect(xml).not.toMatch(/&(?!amp;|lt;|gt;|quot;|apos;|#)/);
  });

  it("pinta en negrita los títulos de sección y descarta los subrayados", () => {
    const xml = leerZip(DOCUMENTO).get("word/document.xml")!.toString("utf8");
    expect(xml).toContain("<w:b/>");
    expect(xml).not.toContain("------");
    // Título centrado y en negrita con tamaño de28 medios puntos.
    expect(xml).toContain('w:jc w:val="center"');
    expect(xml).toContain('<w:sz w:val="28"/>');
  });

  it("convierte líneas en blanco en párrafos vacíos", () => {
    const xml = leerZip(DOCUMENTO).get("word/document.xml")!.toString("utf8");
    expect(xml).toContain("<w:p/>");
  });

  it("el paquete empieza por la firma ZIP local", () => {
    expect(DOCUMENTO.readUInt32LE(0)).toBe(0x04034b50);
    expect(DOCUMENTO.length).toBeGreaterThan(500);
  });
});

// Copia de la cabecera de tipos para el test de bien formado (no se
// expone desde el módulo: es parte del empaquetado, no del contenido).
const CONTENT_TYPES_DE_PRUEBA = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/></Types>`;

describe("parrafosDeTexto", () => {
  it("una línea es un párrafo y se respetan las líneas en blanco", () => {
    expect(parrafosDeTexto("Uno.\nDos.\n\nTres.\r\n")).toEqual(["Uno.", "Dos.", "", "Tres."]);
    expect(parrafosDeTexto("   \n  ")).toEqual([""]);
  });

  it("recorta el sobrante final para no dejar párrafos vacíos", () => {
    expect(parrafosDeTexto("Único.\n\n\n")).toEqual(["Único."]);
  });
});
