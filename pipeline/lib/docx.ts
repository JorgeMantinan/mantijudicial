import { crc32 } from "node:zlib";

/**
 * Generador de `.docx` SIN dependencias.
 *
 * Un `.docx` es un ZIP con XML dentro (Open Packaging Convention). Aquí va el
 * mínimo imprescindible para que Word lo abra: tres partes
 * (`[Content_Types].xml`, `_rels/.rels` y `word/document.xml`) empaquetadas
 * en un ZIP con entradas **almacenadas** (sin comprimir), que es lo más
 * simple de escribir bien: solo hace falta el CRC-32 de cada entrada, que
 * saca `node:zlib`. Nada de librerías de terceros.
 *
 * El texto llega en párrafos; las líneas en mayúsculas cortas se pintan en
 * negrita (títulos de sección del borrador) y las líneas de guiones o
 * signos de igual que las separan se descartan, que en Word sobran.
 */

export interface OpcionesDocx {
  /** Título centrado en negrita (opcional). */
  titulo?: string;
  /** Subtítulo centrado debajo del título (opcional). */
  subtitulo?: string;
  /** Párrafos en orden. Las cadenas vacías separan bloques. */
  parrafos: string[];
}

/** Caracteres que el XML no admite (salto de página, tabulaciones…): se
 * quitan antes de escapar, que para el lector da igual. */
const INVALIDOS_XML = /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g;

function escaparXml(texto: string): string {
  return texto
    .replace(INVALIDOS_XML, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/** Línea de sección: corta y toda en mayúsculas (HECHOS, FUNDAMENTOS…). */
function esTituloSeccion(texto: string): boolean {
  const limpio = texto.trim();
  if (limpio.length === 0 || limpio.length > 60) return false;
  if (!/^[A-ZÁÉÍÓÚÜÑ0-9]/.test(limpio)) return false;
  return !/[a-záéíóúüñ]/.test(limpio);
}

/** Raya o línea de igual con la que el `.txt` subraya un título. */
function esSubrayado(texto: string): boolean {
  return /^[-=_]{3,}$/.test(texto.trim());
}

function parrafo(
  texto: string,
  opciones: { negrita?: boolean; centrado?: boolean; tam?: number; interlineado?: boolean } = {},
): string {
  const pPr = [
    opciones.centrado ? '<w:jc w:val="center"/>' : "",
    opciones.interlineado ? '<w:spacing w:after="120" w:line="276" w:lineRule="auto"/>' : "",
  ]
    .filter(Boolean)
    .join("");
  const rPr = [
    opciones.negrita ? "<w:b/>" : "",
    opciones.tam ? `<w:sz w:val="${opciones.tam}"/><w:szCs w:val="${opciones.tam}"/>` : "",
  ]
    .filter(Boolean)
    .join("");
  return (
    `<w:p>${pPr ? `<w:pPr>${pPr}</w:pPr>` : ""}` +
    `<w:r>${rPr ? `<w:rPr>${rPr}</w:rPr>` : ""}` +
    `<w:t xml:space="preserve">${escaparXml(texto)}</w:t></w:r></w:p>`
  );
}

const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`;

const RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`;

/** A4 con márgenes de 2,54 cm: el formato por el que piden los escritos. */
const SECT_PR =
  '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr>';

function documentXml(opciones: OpcionesDocx): string {
  const cuerpo: string[] = [];
  if (opciones.titulo) {
    cuerpo.push(parrafo(opciones.titulo, { negrita: true, centrado: true, tam: 28 }));
  }
  if (opciones.subtitulo) {
    cuerpo.push(parrafo(opciones.subtitulo, { centrado: true, tam: 22 }));
  }
  if (opciones.titulo || opciones.subtitulo) {
    cuerpo.push(parrafo(""));
  }
  for (const linea of opciones.parrafos) {
    if (esSubrayado(linea)) continue;
    if (linea.trim() === "") {
      cuerpo.push("<w:p/>");
      continue;
    }
    const titulo = esTituloSeccion(linea);
    cuerpo.push(parrafo(linea, { negrita: titulo, tam: titulo ? 24 : undefined }));
  }
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
    `<w:body>${cuerpo.join("")}${SECT_PR}</w:body></w:document>`
  );
}

function fechaDosTiempo(fecha: Date): { time: number; date: number } {
  const time =
    (fecha.getHours() << 11) | (fecha.getMinutes() << 5) | (fecha.getSeconds() >> 1);
  const date =
    ((fecha.getFullYear() - 1980) << 9) | ((fecha.getMonth() + 1) << 5) | fecha.getDate();
  return { time, date };
}

/** ZIP con entradas almacenadas (método 0) y nombres en UTF-8 (flag 0x0800). */
function crearZip(entradas: Array<{ nombre: string; datos: Buffer }>, fecha: Date): Buffer {
  const { time, date } = fechaDosTiempo(fecha);
  const locales: Buffer[] = [];
  const centrales: Buffer[] = [];
  let desplazamiento = 0;

  for (const entrada of entradas) {
    const nombre = Buffer.from(entrada.nombre, "utf8");
    const crc = crc32(entrada.datos) >>> 0;
    const tam = entrada.datos.length;

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(0, 8);
    local.writeUInt16LE(time, 10);
    local.writeUInt16LE(date, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(tam, 18);
    local.writeUInt32LE(tam, 22);
    local.writeUInt16LE(nombre.length, 26);
    local.writeUInt16LE(0, 28);
    locales.push(local, nombre, entrada.datos);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(0, 10);
    central.writeUInt16LE(time, 12);
    central.writeUInt16LE(date, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(tam, 20);
    central.writeUInt32LE(tam, 24);
    central.writeUInt16LE(nombre.length, 28);
    central.writeUInt32LE(desplazamiento, 42);
    centrales.push(central, nombre);

    desplazamiento += local.length + nombre.length + tam;
  }

  const central = Buffer.concat(centrales);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entradas.length, 8);
  eocd.writeUInt16LE(entradas.length, 10);
  eocd.writeUInt32LE(central.length, 12);
  eocd.writeUInt32LE(desplazamiento, 16);
  return Buffer.concat([...locales, central, eocd]);
}

/** Construye el `.docx` completo listo para descargarse. */
export function crearDocx(opciones: OpcionesDocx, fecha: Date = new Date()): Buffer {
  return crearZip(
    [
      { nombre: "[Content_Types].xml", datos: Buffer.from(CONTENT_TYPES, "utf8") },
      { nombre: "_rels/.rels", datos: Buffer.from(RELS, "utf8") },
      { nombre: "word/document.xml", datos: Buffer.from(documentXml(opciones), "utf8") },
    ],
    fecha,
  );
}

/** Divide el texto de un borrador en párrafos: una línea del `.txt` es un
 * párrafo (no hay cortes duros: los párrafos van enteros en su línea) y las
 * líneas en blanco separan bloques. */
export function parrafosDeTexto(texto: string): string[] {
  return texto
    .replace(/\r\n/g, "\n")
    .trimEnd()
    .split("\n")
    .map((linea) => linea.trim());
}
