#!/usr/bin/env node
/**
 * Crea un corpus DEMO sintético para enseñar MantiJudicial sin exponer nada.
 *
 * Por qué existe:
 *  - El corpus real son sentencias de CENDOJ: enseñarlo comercialmente
 *    puede requerir licencia (docs/11 §3.1) y no todas las sentencias son
 *    tuyas que enseñar.
 *  - data/ contiene datos internos del despacho (usuarios, clientes, notas,
 *    búsquedas, auditoría): nunca deben verse en una demo.
 * Este script genera casos FALSOS pero con la estructura completa, para que
 * la web se vea viva (patrones, informes, evolución, frases, borradores).
 *
 * Uso:
 *   node scripts/crear-corpus-demo.mjs <directorio-raíz> [nº de casos=12]
 *
 * El directorio NO debe estar dentro de este repo (no se versiona). El que
 * lanza la demo es scripts/demo.ps1, que apunta MANTIJUDICIAL_ROOT ahí.
 */
import fs from "node:fs";
import path from "node:path";

const raiz = process.argv[2];
const total = Number(process.argv[3] ?? 12);
if (!raiz || !Number.isFinite(total) || total < 1) {
  console.error("Uso: node scripts/crear-corpus-demo.mjs <directorio-raíz> [casos=12]");
  process.exit(1);
}
const raizAbs = path.resolve(raiz);

// Determinista: dos corridas dan el mismo corpus (las demos son reproducibles).
let semilla = 20261213;
function rnd() {
  semilla = (semilla * 1664525 + 1013904223) % 4294967296;
  return semilla / 4294967296;
}
const elige = (lista) => lista[Math.floor(rnd() * lista.length)];
const entero = (min, max) => min + Math.floor(rnd() * (max - min + 1));

/** Vocabulario idéntico al de apps/web/lib/labels.ts (si no, se vería el crudo). */
const RAMAS = [
  {
    branch: "CONTRACTUAL",
    subtopic: "resolución contractual por impago del precio aplazado",
    topic: "incumplimiento esencial y cláusula resolutoria",
    titulos: [
      "Resolución de compraventa por impago del precio aplazado",
      "Cláusula resolutoria expresa frente a la acción del art. 1124 CC",
    ],
    hechos: [
      "Las partes suscribieron un contrato de compraventa con precio aplazado en plazos mensuales.",
      "El comprador dejó de abonar tres plazos consecutivos tras la entrega de la cosa.",
      "El vendedor requirió de pago al comprador por burofax sin resultado y formuló demanda de resolución.",
    ],
    fundamentos: [
      "La cláusula resolutoria expresa opera sin necesidad de intimación judicial cuando el contrato la prevé de forma clara y fehaciente.",
      "El impago reiterado de plazos constituye incumplimiento esencial al privar al vendedor de la contraprestación esencial del contrato.",
    ],
    falloEstimado:
      "FALLAMOS: que debemos ESTIMAR el recurso de casación interpuesto, casar la sentencia recurrida y resolver la cuestión planteada con estimación de la demanda.",
    falloDesestimado:
      "FALLAMOS: que debemos DESESTIMAR el recurso de casación interpuesto y confirmar la sentencia recurrida con las costas del recurso.",
    leyes: [
      { raw: "art. 1124 del Código Civil", norma: "CC", article: "1124", boe_id: "BOE-A-1889-4763" },
      { raw: "art. 250.1.1.º LEC", norma: "LEC", article: "250", boe_id: "BOE-A-2000-323" },
    ],
    partes: [
      { name: "Mercantil Ejemplo S.L.", side: "PLAINTIFF", kind: "COMPANY", repr: "Letrada Sra. Garrido", consumer: "NO" },
      { name: "D. Alvaro Puente", side: "DEFENDANT", kind: "PERSON", repr: "Letrado Sr. Barrera", consumer: "NO" },
      { name: "D.ª Nuria Salas", side: "DEFENDANT", kind: "PERSON", repr: "Letrada Sra. Iriarte", consumer: "NO" },
    ],
    pretensiones: [
      { description: "Declaración de resuelto el contrato de compraventa", claimant: "Mercantil Ejemplo S.L.", outcome: "GRANTED", scope: "FINAL" },
      { description: "Devolución de la cosa vendida", claimant: "Mercantil Ejemplo S.L.", outcome: "GRANTED", scope: "APPEAL" },
    ],
    argumentos: [
      { side: "PLAINTIFF", type: "LEGAL", description: "La cláusula resolutoria expresa faculta al vendedor para resolver sin requerimiento previo.", legal: "art. 1124 CC", outcome: "ACCEPTED" },
      { side: "DEFENDANT", type: "FACTUAL", description: "El comprador alegó que la entrega se retrasó y por eso dejó de pagar.", legal: "art. 1469 CC", outcome: "REJECTED" },
      { side: "DEFENDANT", type: "PROCEDURAL", description: "Subsidiariamente solicitó la aplazación del pago en la vista.", legal: "art. 114 LEC", outcome: "NOT_ANALYZED" },
    ],
    eventos: [
      { offset: -420, type: "CONTRACT", description: "Otorgamiento de la escritura de compraventa." },
      { offset: -180, type: "NOTIFICATION", description: "Requerimiento de pago por burofax al comprador." },
      { offset: -90, type: "PROCEDURAL", description: "Interposición de la demanda de resolución contractual." },
    ],
    frase: "La cláusula resolutoria pactada por las partes opera de forma automática cuando el incumplimiento resulta esencial y fehaciente.",
    escrito: {
      asunto: "Recurso de casación en materia contractual por impago del precio aplazado",
      bloques: [
        { titulo: "HECHOS", texto: "PRIMERO.- El contrato de compraventa con precio aplazado y la entrega de la cosa. SEGUNDO.- El impago de tres plazos consecutivos. TERCERO.- El requerimiento de pago sin resultado y la demanda de resolución." },
        { titulo: "FUNDAMENTOS DE DERECHO", texto: "ÚNICO.- Se infringe el art. 1124 CC por aplicación errónea de la doctrina sobre cláusulas resolutorias expresas y sobre el requisito de la intimación previa." },
        { titulo: "SÚPLICO", texto: "Se dicte sentencia casando la resolución recurrida y estimando la pretensión de resolución contractual." },
      ],
      pedidos: ["Casación de la sentencia recurrida", "Estimación de la demanda de resolución", "Condena en costas"],
      comprobar: ["Números de colegiado de la parte recurrente", "Fecha exacta del último pago no satisfecho"],
    },
  },
  {
    branch: "CIVIL_LIABILITY",
    subtopic: "responsabilidad civil extracontractual por daños en propiedad ajena",
    topic: "nexo causal y deber de cuidado",
    titulos: [
      "Indemnización por daños causados en finca colindante durante obra privada",
      "Responsabilidad del autor de la obra por filtraciones a la finca vecina",
    ],
    hechos: [
      "La demandante era propietaria de una vivienda colindante con la finca donde el demandado ejecutaba una obra privada.",
      "Tras las obras aparecieron filtraciones en el muro medianero que afectaron a la habitación principal.",
      "La demandante reclamó el coste de reparación y una indemnización por daños materiales.",
    ],
    fundamentos: [
      "La responsabilidad extracontractual exige acción u omisión, daño, nexo causal y culpa o negligencia acreditada.",
      "El mero hecho de la filtración no basta si no se acredita que la obra fue la causa del deterioro observado.",
    ],
    falloEstimado:
      "FALLAMOS: que debemos ESTIMAR en parte el recurso, casar la sentencia y fijar la indemnización por los daños acreditados.",
    falloDesestimado:
      "FALLAMOS: que debemos DESESTIMAR el recurso de casación interpuesto por no acreditarse el nexo causal exigido.",
    leyes: [
      { raw: "art. 1902 del Código Civil", norma: "CC", article: "1902", boe_id: "BOE-A-1889-4763" },
      { raw: "art. 1968 del Código Civil", norma: "CC", article: "1968", boe_id: "BOE-A-1889-4763" },
    ],
    partes: [
      { name: "D.ª Clara Ibáñez", side: "PLAINTIFF", kind: "PERSON", repr: "Letrada Sra. Pardo", consumer: "YES" },
      { name: "Construcciones Peñalver S.A.", side: "DEFENDANT", kind: "COMPANY", repr: "Letrado Sr. Ortega", consumer: "NO" },
    ],
    pretensiones: [
      { description: "Indemnización del coste de reparación de las filtraciones", claimant: "D.ª Clara Ibáñez", outcome: "PARTIALLY_ESTIMATED", scope: "FIRST_INSTANCE" },
      { description: "Daños materiales en el mobiliario afectado", claimant: "D.ª Clara Ibáñez", outcome: "REJECTED", scope: "NONE" },
    ],
    argumentos: [
      { side: "PLAINTIFF", type: "EVIDENTIARY", description: "Informe pericial que concluye que la obra es la causa de las filtraciones.", legal: "art. 348 LEC", outcome: "ACCEPTED" },
      { side: "DEFENDANT", type: "LEGAL", description: "La actora incumple su deber de denuncia previa del daño.", legal: "art. 1968 CC", outcome: "REJECTED" },
      { side: "PLAINTIFF", type: "FACTUAL", description: "Testimonio del vecino sobre el aparecimiento de humedades tras la obra.", legal: "—", outcome: "PARTIALLY_ACCEPTED" },
    ],
    eventos: [
      { offset: -510, type: "OTHER", description: "Comunicación previa de la filtración a la comunidad." },
      { offset: -300, type: "PROCEDURAL", description: "Demanda de responsabilidad extracontractual." },
      { offset: -60, type: "JUDGMENT", description: "Sentencia de la Audiencia Provincial." },
    ],
    frase: "Para que nazca la responsabilidad del art. 1902 es imprescindible la prueba del nexo causal entre la conducta del demandado y el daño efectivamente producido.",
    escrito: {
      asunto: "Recurso de casación en responsabilidad civil extracontractual por daños en propiedad ajena",
      bloques: [
        { titulo: "HECHOS", texto: "PRIMERO.- La finca colindante y la obra privada. SEGUNDO.- Aparición de filtraciones en el muro medianero. TERCERO.- Informe pericial y reclamación indemnizatoria." },
        { titulo: "FUNDAMENTOS DE DERECHO", texto: "ÚNICO.- Infracción de los arts. 1902 y 1968 CC: se desconoce la doctrina sobre la carga de la prueba del nexo causal." },
        { titulo: "SÚPLICO", texto: "Se dicte sentencia casando la resolución y estimando íntegramente la indemnización reclamada." },
      ],
      pedidos: ["Casación de la sentencia recurrida", "Indemnización íntegra", "Costas de las instancias"],
      comprobar: ["Identidad completa de la parte perjudicada", "Presupuesto de reparación definitivo"],
    },
  },
  {
    branch: "CONSUMER_ABUSIVE_CLAUSES",
    subtopic: "control de transparencia de cláusulas suelo en préstamo hipotecario",
    topic: "transparencia y control de abusividad",
    titulos: [
      "Nulidad de cláusula suelo por falta de transparencia en préstamo hipotecario",
      "Impugnación de cláusula suelo incorporada sin consentimiento informado",
    ],
    hechos: [
      "La entidad bancaria incorporó al préstamo hipotecario una cláusula limitadora de la variabilidad del tipo de interés.",
      "El prestatario no recibió oferta vinculante ni simulación de escenarios con el índice de referencia antes de la firma.",
      "El notario dio fe de la lectura de la cláusula pero no de la comprensión de su alcance económico.",
    ],
    fundamentos: [
      "La transparencia exige que el consumidor medio pueda comprender el método de cálculo y sus consecuencias económicas.",
      "La mera lectura notarial no subsana la falta de información previa clara y comprensible sobre la cláusula.",
    ],
    falloEstimado:
      "FALLAMOS: que debemos ESTIMAR el recurso, declarar la nulidad de la cláusula suelo y ordenar la restitución de lo cobrado indebidamente.",
    falloDesestimado:
      "FALLAMOS: que debemos DESESTIMAR el recurso por considerarse superado el control de transparencia en la instancia.",
    leyes: [
      { raw: "art. 82.1 del TRLGDCU", norma: "TRLGDCU", article: "82", boe_id: "BOE-A-2007-20555" },
      { raw: "Directiva 93/13/CEE", norma: "Directiva 93/13/CEE", article: "", boe_id: null },
    ],
    partes: [
      { name: "D. Ramón Escudero", side: "PLAINTIFF", kind: "PERSON", repr: "Letrada Sra. Ferrer", consumer: "YES" },
      { name: "Banco Ejemplo S.A.", side: "DEFENDANT", kind: "COMPANY", repr: "Letrado Sr. Nieto", consumer: "NO" },
    ],
    pretensiones: [
      { description: "Nulidad de la cláusula limitadora del tipo de interés", claimant: "D. Ramón Escudero", outcome: "GRANTED", scope: "FINAL" },
      { description: "Restitución de cantidades cobradas de más", claimant: "D. Ramón Escudero", outcome: "PARTIALLY_GRANTED", scope: "APPEAL" },
    ],
    argumentos: [
      { side: "PLAINTIFF", type: "LEGAL", description: "La cláusula no supera el control de transparencia material exigido por la doctrina del Tribunal.", legal: "art. 82.1 TRLGDCU", outcome: "ACCEPTED" },
      { side: "DEFENDANT", type: "FACTUAL", description: "El prestatario contaba con asesoramiento financiero previo independiente.", legal: "—", outcome: "REJECTED" },
      { side: "DEFENDANT", type: "PROCEDURAL", description: "Alega prescripción de la acción de nulidad.", legal: "art. 130 CC", outcome: "REJECTED" },
    ],
    eventos: [
      { offset: -700, type: "CONTRACT", description: "Firma del préstamo hipotecario con cláusula suelo." },
      { offset: -250, type: "NOTIFICATION", description: "Comunicación de subida del tipo de interés referencial." },
      { offset: -40, type: "PROCEDURAL", description: "Demanda de nulidad de cláusula suelo." },
    ],
    frase: "El control de transparencia exige que el consumidor medio esté en condiciones de comprender el método de cálculo del tipo y las consecuencias económicas de la cláusula.",
    escrito: {
      asunto: "Recurso de casación en materia de cláusulas abusivas (control de transparencia)",
      bloques: [
        { titulo: "HECHOS", texto: "PRIMERO.- La cláusula limitadora del tipo de interés. SEGUNDO.- Ausencia de oferta vinculante y simulación de escenarios. TERCERO.- Lectura notarial sin explicación del alcance económico." },
        { titulo: "FUNDAMENTOS DE DERECHO", texto: "ÚNICO.- Infracción del art. 82.1 TRLGDCU y de la doctrina sobre transparencia material: no basta la firma para entenderse informado." },
        { titulo: "SÚPLICO", texto: "Se dicte sentencia casando la sentencia recurrida y declarando la nulidad de la cláusula." },
      ],
      pedidos: ["Casación de la sentencia", "Declaración de nulidad de la cláusula", "Restitución de cantidades"],
      comprobar: ["Fecha de la escritura pública", "Cuantía reclamada en cada período"],
    },
  },
  {
    branch: "LEASE_PROPERTY",
    subtopic: "desahucio por falta de pago de renta en arrendamiento urbano",
    topic: "impago de renta y caducidad del procedimiento",
    titulos: [
      "Desahucio por impago de renta: caducidad del procedimiento monitorio",
      "Ejecución de la renta devengada tras la caducidad del lanzamiento",
    ],
    hechos: [
      "El arrendatario dejó de satisfacer las rentas durante varios meses consecutivos.",
      "El arrendador solicitó la devolución de la finca y el abono de las rentas impagadas.",
      "El juzgado estimó la demanda pero la Audiencia declaró caducado el procedimiento.",
    ],
    fundamentos: [
      "La caducidad del procedimiento impide el lanzamiento sin que se extinga la obligación de pago de las rentas devengadas.",
      "El arrendador conserva la acción personal de reclamación de rentas dentro del plazo de prescripción general.",
    ],
    falloEstimado:
      "FALLAMOS: que debemos ESTIMAR el recurso, casar la resolución y declarar no haber lugar a la caducidad del procedimiento.",
    falloDesestimado:
      "FALLAMOS: que debemos DESESTIMAR el recurso, confirmar la resolución y imponer las costas del recurso de casación.",
    leyes: [
      { raw: "art. 250.1.1.º LEC", norma: "LEC", article: "250", boe_id: "BOE-A-2000-323" },
      { raw: "art. 27.2 de la LAU", norma: "LAU", article: "27", boe_id: "BOE-A-1994-26003" },
    ],
    partes: [
      { name: "Inversiones Cauce S.L.", side: "PLAINTIFF", kind: "COMPANY", repr: "Letrado Sr. Vidal", consumer: "NO" },
      { name: "D. Ismael Redondo", side: "DEFENDANT", kind: "PERSON", repr: "Letrada Sra. Cano", consumer: "YES" },
    ],
    pretensiones: [
      { description: "Devolución de la finca arrendada", claimant: "Inversiones Cauce S.L.", outcome: "REJECTED", scope: "APPEAL" },
      { description: "Pago de las rentas impagadas", claimant: "Inversiones Cauce S.L.", outcome: "GRANTED", scope: "FINAL" },
    ],
    argumentos: [
      { side: "PLAINTIFF", type: "LEGAL", description: "La caducidad no extingue la acción de reclamación de rentas devengadas.", legal: "art. 27.2 LAU", outcome: "ACCEPTED" },
      { side: "DEFENDANT", type: "PROCEDURAL", description: "La caducidad afecta también al resto de pretensiones deducidas.", legal: "art. 22.4 LEC", outcome: "REJECTED" },
      { side: "PLAINTIFF", type: "FACTUAL", description: "Relación mensual de rentas impagadas con sus vencimientos.", legal: "—", outcome: "ACCEPTED" },
    ],
    eventos: [
      { offset: -620, type: "CONTRACT", description: "Contrato de arrendamiento de local urbano." },
      { offset: -200, type: "PROCEDURAL", description: "Demanda de desahucio por impago de renta." },
      { offset: -70, type: "JUDGMENT", description: "Auto de caducidad del procedimiento." },
    ],
    frase: "La caducidad del procedimiento de desahucio no extingue la obligación del arrendatario de satisfacer las rentas devengadas hasta la devolución de la cosa.",
    escrito: {
      asunto: "Recurso de casación en arrendamiento urbano (caducidad y rentas devengadas)",
      bloques: [
        { titulo: "HECHOS", texto: "PRIMERO.- Contrato de arrendamiento y rentas mensuales. SEGUNDO.- Impago de varias mensualidades. TERCERO.- Auto de caducidad y reclamación posterior." },
        { titulo: "FUNDAMENTOS DE DERECHO", texto: "ÚNICO.- Infracción de los arts. 250.1.1.º LEC y 27.2 LAU sobre el alcance de la caducidad." },
        { titulo: "SÚPLICO", texto: "Se dicte sentencia casando el auto recurrido y declarando la subsistencia de la acción de reclamación." },
      ],
      pedidos: ["Casación del auto recurrido", "Declaración de rentas devengadas", "Costas"],
      comprobar: ["Relación exacta de mensualidades impagadas", "Fecha de la devolución de la finca"],
    },
  },
  {
    branch: "PROPERTY_COMMUNITY",
    subtopic: "obras en elementos comunes y gastos extraordinarios en comunidad",
    topic: "acuerdo mayoritario y gastos extraordinarios",
    titulos: [
      "Impugnación de acuerdos de la comunidad sobre obras en elemento común",
      "Reparto de gastos extraordinarios entre propietarios disidentes",
    ],
    hechos: [
      "La junta de propietarios acordó la reparación de la cubierta con una votación a simple mayoría.",
      "Una propietaria impugnó el acuerdo alegando defecto de convocatoria y desproporción en el reparto.",
      "El administrador acredita la convocatoria mediante carta certificada y el acta notarial del acuerdo.",
    ],
    fundamentos: [
      "El acuerdo que no excede de la competencia de la junta es válido si se adopta por mayoría legal y con correcta convocatoria.",
      "El propietario disidente solo puede impugnar dentro del plazo de tres meses desde la aprobación del acta.",
    ],
    falloEstimado:
      "FALLAMOS: que debemos ESTIMAR el recurso, casar la sentencia y declarar la validez del acuerdo impugnado.",
    falloDesestimado:
      "FALLAMOS: que debemos DESESTIMAR el recurso y confirmar la nulidad del acuerdo por defecto en la convocatoria.",
    leyes: [
      { raw: "art. 18 de la LPH", norma: "LPH", article: "18", boe_id: "BOE-A-1960-10906" },
      { raw: "art. 16.2 de la LPH", norma: "LPH", article: "16", boe_id: "BOE-A-1960-10906" },
    ],
    partes: [
      { name: "D.ª Elena Vargas", side: "PLAINTIFF", kind: "PERSON", repr: "Letrada Sra. Mur", consumer: "YES" },
      { name: "Comunidad Propietarios Alameda 14", side: "DEFENDANT", kind: "PUBLIC_ENTITY", repr: "Letrado Sr. Prieto", consumer: "NO" },
      { name: "Administrador Fincas Trigo", side: "THIRD_PARTY", kind: "COMPANY", repr: "Letrado Sr. Lago", consumer: "NO" },
    ],
    pretensiones: [
      { description: "Nulidad del acuerdo de reparación de la cubierta", claimant: "D.ª Elena Vargas", outcome: "REJECTED", scope: "FINAL" },
      { description: "Devolución de la cuota abonada en exceso", claimant: "D.ª Elena Vargas", outcome: "NOT_ANALYZED", scope: "NONE" },
    ],
    argumentos: [
      { side: "PLAINTIFF", type: "PROCEDURAL", description: "Defecto de convocatoria: no se indicó el orden del día completo.", legal: "art. 16.2 LPH", outcome: "REJECTED" },
      { side: "DEFENDANT", type: "LEGAL", description: "La mayoría de cuota es suficiente para acuerdos de reparación ordinaria.", legal: "art. 18 LPH", outcome: "ACCEPTED" },
      { side: "PLAINTIFF", type: "FACTUAL", description: "El coste del proyecto supera el presupuesto inicial comunicado.", legal: "—", outcome: "NOT_ANALYZED" },
    ],
    eventos: [
      { offset: -430, type: "PROCEDURAL", description: "Convocatoria de junta de propietarios." },
      { offset: -400, type: "JUDGMENT", description: "Aprobación del acuerdo de reparación de la cubierta." },
      { offset: -80, type: "PROCEDURAL", description: "Demanda de impugnación de acuerdos." },
    ],
    frase: "El acuerdo que no excede de las atribuciones de la asamblea es eficaz frente al propietario disidente si fue adoptado por mayoría legal y debidamente convocado.",
    escrito: {
      asunto: "Recurso de casación en propiedad horizontal (impugnación de acuerdos)",
      bloques: [
        { titulo: "HECHOS", texto: "PRIMERO.- Convocatoria de junta y orden del día. SEGUNDO.- Aprobación del acuerdo de reparación. TERCERO.- Demanda de impugnación y contestación." },
        { titulo: "FUNDAMENTOS DE DERECHO", texto: "ÚNICO.- Infracción de los arts. 16.2 y 18 LPH sobre mayoría y plazo de impugnación." },
        { titulo: "SÚPLICO", texto: "Se dicte sentencia casando la resolución y declarando la validez del acuerdo." },
      ],
      pedidos: ["Casación de la sentencia", "Declaración de validez del acuerdo", "Costas"],
      comprobar: ["Fecha de aprobación del acta", "Cómputo de cuotas del voto"],
    },
  },
  {
    branch: "COMMERCIAL",
    subtopic: "incumplimiento de contrato de distribución y cláusula de exclusividad",
    topic: "cese de suministros y daño por lucro cesante",
    titulos: [
      "Cese de suministros en contrato de distribución sin exclusividad",
      "Indemnización por lucro cesante tras el fin de la relación comercial",
    ],
    hechos: [
      "El fabricante comunicó al distribuidor la no renovación del contrato al vencimiento de su anualidad.",
      "El distribuidor reclamó indemnización por daño por lucro cesante alegando inversión confiada.",
      "El contrato contenía una cláusula de no exclusividad y preaviso de treinta días.",
    ],
    fundamentos: [
      "Sin cláusula de exclusividad, el cese al vencimiento no constituye incumplimiento resolutorio sino ejercicio legítimo de la autonomía de la voluntad.",
      "El lucro cesante exige certeza del beneficio frustrado y su relación de causalidad con el incumplimiento.",
    ],
    falloEstimado:
      "FALLAMOS: que debemos ESTIMAR el recurso, casar la sentencia y fijar la indemnización por daño por lucro cesante acreditado.",
    falloDesestimado:
      "FALLAMOS: que debemos DESESTIMAR el recurso por no concurrir incumplimiento imputable ni lucro cesante cierto.",
    leyes: [
      { raw: "art. 1256 del Código Civil", norma: "CC", article: "1256", boe_id: "BOE-A-1889-4763" },
      { raw: "art. 347 CCom", norma: "CCom", article: "347", boe_id: "BOE-A-1885-6627" },
    ],
    partes: [
      { name: "Talleres Nervión S.A.", side: "PLAINTIFF", kind: "COMPANY", repr: "Letrado Sr. Abad", consumer: "NO" },
      { name: "Distribuidora Levante S.L.", side: "DEFENDANT", kind: "COMPANY", repr: "Letrada Sra. Quintana", consumer: "NO" },
    ],
    pretensiones: [
      { description: "Indemnización por daño por lucro cesante", claimant: "Talleres Nervión S.A.", outcome: "REJECTED", scope: "FINAL" },
      { description: "Devolución de existencias no vendidas", claimant: "Distribuidora Levante S.L.", outcome: "GRANTED", scope: "FIRST_INSTANCE" },
    ],
    argumentos: [
      { side: "DEFENDANT", type: "LEGAL", description: "El contrato no otorga exclusividad ni continuidad renovable.", legal: "art. 1256 CC", outcome: "ACCEPTED" },
      { side: "PLAINTIFF", type: "FACTUAL", description: "Inversión en maquinaria específica para el producto distribuido.", legal: "—", outcome: "PARTIALLY_ACCEPTED" },
      { side: "DEFENDANT", type: "EVIDENTIARY", description: "El preaviso de treinta días se acredita con acuse de recibo.", legal: "art. 1256 CC", outcome: "ACCEPTED" },
    ],
    eventos: [
      { offset: -800, type: "CONTRACT", description: "Firma del contrato de distribución anual." },
      { offset: -150, type: "NOTIFICATION", description: "Comunicación de no renovación del contrato." },
      { offset: -30, type: "PROCEDURAL", description: "Demanda por lucro cesante." },
    ],
    frase: "En ausencia de cláusula de exclusividad, el cese al vencimiento del contrato es ejercicio legítimo de la autonomía de la voluntad y no genera derecho a indemnización.",
    escrito: {
      asunto: "Recurso de casación en materia mercantil (contrato de distribución)",
      bloques: [
        { titulo: "HECHOS", texto: "PRIMERO.- Contrato de distribución sin exclusividad. SEGUNDO.- Comunicación de no renovación y preaviso. TERCERO.- Reclamación de lucro cesante." },
        { titulo: "FUNDAMENTOS DE DERECHO", texto: "ÚNICO.- Infracción de los arts. 1256 CC y 347 CCom sobre autonomía de la voluntad y certeza del lucro." },
        { titulo: "SÚPLICO", texto: "Se dicte sentencia casando la resolución recurrida y desestimando la indemnización." },
      ],
      pedidos: ["Casación de la sentencia", "Desestimación del lucro cesante", "Costas"],
      comprobar: ["Contabilidad que acredite el margen alegado", "Fecha del preaviso"],
    },
  },
];

/** Nombres y datos sintéticos: inventados, nunca de personas reales. */
const NOMBRES = [
  "D. Álvaro Puente", "D.ª Nuria Salas", "D.ª Clara Ibáñez", "D. Ramón Escudero",
  "D. Ismael Redondo", "D.ª Elena Vargas", "D.ª Marta Solís", "D. Julián Bravo",
];
const SOCIOS = [
  "Mercantil Ejemplo S.L.", "Construcciones Peñalver S.A.", "Banco Ejemplo S.A.",
  "Inversiones Cauce S.L.", "Talleres Nervión S.A.", "Distribuidora Levante S.L.",
];
const LETRADOS = ["Sra. Garrido", "Sr. Barrera", "Sra. Iriarte", "Sr. Ortega", "Sra. Pardo", "Sr. Nieto"];

function fechaDe(offsetDias) {
  const base = Date.UTC(2026, 5, 15); // 15 de junio de 2026 como ancla
  return new Date(base + offsetDias * 86_400_000);
}
const iso = (fecha) => fecha.toISOString().slice(0, 10);

function escribir(ruta, datos) {
  fs.mkdirSync(path.dirname(ruta), { recursive: true });
  fs.writeFileSync(ruta, `${JSON.stringify(datos, null, 2)}\n`, "utf8");
}

/** Texto del sentencia: cabecera + hechos + fundamentos + fallo. */
function judgment(p, caso, fecha, outcome) {
  const roj = `STS ${9000 + caso}/2026`;
  const ecli = `ES:TS:2026:${9000 + caso}`;
  const fallo = outcome === "ESTIMED" ? p.falloEstimado : p.falloDesestimado;
  return [
    "===== PAGINA 1 =====",
    "JURISPRUDENCIA",
    `Roj: ${roj} - ECLI:${ecli}`,
    `Id Cendoj: 2800000${caso}202600000`,
    `Fecha: ${iso(fecha)}`,
    "",
    `SENTENCIA Nº ${9000 + caso} DE 2026`,
    "SALA DE LO CIVIL DEL TRIBUNAL SUPREMO",
    "",
    "HECHOS",
    "------",
    ...p.hechos,
    "",
    "FUNDAMENTOS DE DERECHO",
    "----------------------",
    ...p.fundamentos,
    "",
    "FALLO",
    "-----",
    fallo,
    "",
    "(Sentencia sintética de demostración: no corresponde a ningún procedimiento real.)",
    "",
  ].join("\n");
}

/** Frases candidatas extraídas del propio texto (verbatim por construcción). */
function frasesDe(texto) {
  const frases = texto
    .replace(/===== PAGINA \d+ =====/g, "")
    .split(/(?<=\.)\s+(?=[A-ZÁÉÍÓÚÑ])/)
    .map((frase) => frase.replace(/\s+/g, " ").trim())
    .filter((frase) => frase.length > 70 && frase.length < 400);
  // Si el corte no deja frases suficientes, se usan las más largas.
  const elegidas = frases.length >= 2
    ? frases.slice(0, 3)
    : texto
        .replace(/===== PAGINA \d+ =====/g, "")
        .split(/\n+/)
        .map((linea) => linea.replace(/\s+/g, " ").trim())
        .filter((linea) => linea.length > 60)
        .sort((a, b) => b.length - a.length)
        .slice(0, 3);
  return elegidas.map((frase, index) => ({
    texto: frase,
    tipo: index === 0 ? "DOCTRINA" : "CRITERIO",
    relevancia: index === 0 ? "ALTA" : "MEDIA",
    por_que: "Criterio sintético de demostración: sirve como ejemplo de cita reutilizable en casos semejantes.",
    fuente: { archivo: "judgment.txt", localizador: `fondo del texto, frase ${index + 1}` },
  }));
}

function lawRef(ley, caso, index) {
  return {
    citation_id: `LAW-${String(index + 1).padStart(3, "0")}`,
    raw_text: ley.raw,
    norma: ley.norma,
    article_raw: ley.article || "UNKNOWN",
    norma_kind: "BOE",
    boe_id: ley.boe_id,
    ai_boe_id: ley.boe_id,
    ai_boe_id_in_catalog: Boolean(ley.boe_id),
    id_source: "pipeline",
    id_conflict: false,
    vigencia_agotada: "N",
    status: ley.boe_id ? "VERIFIED" : "NON_BOE",
    articles: ley.boe_id && ley.article
      ? [{ article: ley.article, block_id: `art${ley.article}`, titulo: "" }]
      : [],
    quote: "",
    quote_check: "NOT_CHECKED",
    relevance: "CITED",
    sources: [{ page: 1 + (caso % 5) }],
  };
}

function main() {
  const casosDir = path.join(raizAbs, "cases");
  fs.mkdirSync(path.join(raizAbs, "laws"), { recursive: true });
  fs.rmSync(casosDir, { recursive: true, force: true });

  const manifest = [];
  for (let caso = 1; caso <= total; caso += 1) {
    // Ids en el rango 900000+: así NO colisionan con los del corpus real
    // (case_000001…case_000080) y una comprobación de fugas los detecta al
    // instante si algún dato real se colara en la demo.
    const id = `case_${String(900000 + caso).padStart(6, "0")}`;
    const plantilla = RAMAS[(caso - 1) % RAMAS.length];
    // Alterna estimado/desestimado dentro de cada rama para que los patrones
    // muestren asociaciones con homogeneidad realista.
    const outcome = caso % 2 === 0 ? "ESTIMED" : "DISMISSED";
    const fecha = fechaDe(-30 * caso - entero(0, 20));
    const anio = fecha.getUTCFullYear();
    const base = path.join(casosDir, id);

    fs.mkdirSync(path.join(base, "original"), { recursive: true });
    fs.mkdirSync(path.join(base, "metadata"), { recursive: true });
    fs.mkdirSync(path.join(base, "extracted"), { recursive: true });
    const structured = path.join(base, "structured");
    fs.mkdirSync(structured, { recursive: true });

    // PDF de mentira: solo para que exista la ruta (isStale, manifest).
    fs.writeFileSync(path.join(base, "original", "STS_demo.pdf"), "%PDF-1.4\n% demo sintética\n%%EOF\n", "utf8");

    const texto = judgment(plantilla, caso, fecha, outcome);
    fs.writeFileSync(path.join(base, "extracted", "judgment.txt"), texto, "utf8");

    const ahora = new Date().toISOString();
    const roj = `STS ${9000 + caso}/${anio}`;
    const ecli = `ES:TS:${anio}:${9000 + caso}`;
    const titulo = plantilla.titulos[caso % plantilla.titulos.length];

    escribir(path.join(base, "metadata", "case.json"), {
      case_id: id,
      roj,
      ecli,
      resolution_date: iso(fecha),
      court: "Tribunal Supremo, Sala de lo Civil",
      source: "demo sintética",
    });

    escribir(path.join(structured, "review.json"), {
      case_id: id,
      extraction: {
        provider: "demo",
        model: "corpus sintético",
        prompt_version: "demo-v1",
        generated_at: ahora,
        input_chars: texto.length,
        tokens: null,
        cost: null,
        validation: "OK",
        schema_errors: [],
      },
      review: { status: "REVIEWED", reviewed_by: "demo", reviewed_at: ahora, notes: "corpus sintético de demostración" },
      golden: { isGoldenDataset: false, groundTruthVersion: null, reviewedBy: null, reviewedAt: null },
    });

    escribir(path.join(structured, "summary.json"), {
      case_id: id,
      summary: {
        headline: titulo,
        summary: `${plantilla.hechos.join(" ")} ${plantilla.fundamentos[0]}`,
        key_points: plantilla.hechos.slice(0, 3),
        missing_information: ["Datos sintéticos: no corresponde a un procedimiento real"],
      },
    });

    escribir(path.join(structured, "classification.json"), {
      case_id: id,
      classification: { civil_branch: plantilla.branch, subtopic: plantilla.subtopic, finality_status: "FIRM" },
    });

    escribir(path.join(structured, "outcome.json"), {
      case_id: id,
      outcome: {
        cassation_outcome: outcome,
        recurring_side: "PLAINTIFF",
        decisions: [
          { instance: "FIRST_INSTANCE", court: "Juzgado de Primera Instancia", date: iso(fechaDe(-400 - caso)), result: "FAVOR_PLAINTIFF", description: "Estimación parcial de la demanda." },
          { instance: "APPEAL", court: "Audiencia Provincial", date: iso(fechaDe(-120 - caso)), result: "FAVOR_DEFENDANT", description: "Estimación del recurso de apelación." },
          { instance: "CASSATION", court: "Tribunal Supremo", date: iso(fecha), result: outcome === "ESTIMED" ? "FAVOR_PLAINTIFF" : "FAVOR_DEFENDANT", description: "Resolución del recurso de casación." },
        ],
        claim_outcomes: plantilla.pretensiones.map((p) => ({ claim_ref: p.description, outcome: p.outcome })),
        reasoning_summary: plantilla.fundamentos[0],
      },
    });

    escribir(path.join(structured, "facts.json"), {
      case_id: id,
      facts: plantilla.hechos.map((descripcion, i) => ({
        fact_id: `FACT-${i + 1}`,
        description: descripcion,
        fact_type: i === 2 ? "PROCEDURAL" : "FACTUAL",
        status: "PROVEN",
        importance: 3 - i,
      })),
    });

    escribir(path.join(structured, "reasoning.json"), {
      case_id: id,
      holdings: plantilla.fundamentos.map((statement, i) => ({
        holding_id: `HOLD-${String(i + 1).padStart(3, "0")}`,
        statement,
        topic: plantilla.topic,
        doctrine: i === 0 ? "Doctrina reiterada del Tribunal Supremo (sintética)" : "",
        importance: i === 0 ? 5 : 4,
      })),
    });

    escribir(path.join(structured, "arguments.json"), {
      case_id: id,
      arguments: plantilla.argumentos.map((arg, i) => ({
        argument_id: `ARG-${i + 1}`,
        side: arg.side,
        type: arg.type,
        description: arg.description,
        legal_basis: arg.legal,
        outcome: arg.outcome,
        sources: [{ document_id: id, page: 2 + i }],
      })),
    });

    escribir(path.join(structured, "claims.json"), {
      case_id: id,
      claims: plantilla.pretensiones.map((claim, i) => ({
        claim_id: `CLAIM-${i + 1}`,
        description: claim.description,
        claimant: claim.claimant,
        outcome: claim.outcome,
        outcome_scope: claim.scope,
      })),
    });

    escribir(path.join(structured, "parties.json"), {
      case_id: id,
      parties: plantilla.partes.map((parte, i) => ({
        party_id: `PARTY-${i + 1}`,
        name: parte.name,
        side: parte.side,
        kind: parte.kind,
        representation: parte.repr,
        is_consumer: parte.consumer,
      })),
    });

    escribir(path.join(structured, "timeline.json"), {
      case_id: id,
      timeline: plantilla.eventos.map((evento, i) => ({
        event_id: `EV-${i + 1}`,
        date: iso(fechaDe(evento.offset - caso)),
        event_type: evento.type,
        description: evento.description,
      })),
    });

    escribir(path.join(structured, "cited_laws.json"), {
      case_id: id,
      citations: plantilla.leyes.map((ley, i) => ({
        citation_id: `CIT-${i + 1}`,
        raw_text: ley.raw,
        norma: ley.norma,
        article: ley.article || "",
      })),
    });

    escribir(path.join(structured, "law_refs.json"), {
      case_id: id,
      refs: plantilla.leyes.map((ley, i) => lawRef(ley, caso, i)),
      source: "demo",
    });

    escribir(path.join(structured, "issues.json"), {
      case_id: id,
      issues: [
        { topic: plantilla.topic, description: plantilla.subtopic },
        { topic: "cuestiones procesales", description: "Plazo de interposición y costas (sintético)." },
      ],
    });

    escribir(path.join(structured, "frases_candidatas.json"), {
      case_id: id.replace("case_", "CASE-"),
      frases: frasesDe(texto),
      extraction: {
        provider: "demo",
        model: "corpus sintético",
        prompt_version: "frases-v1",
        generated_at: ahora,
        input_chars: texto.length,
        tokens: { input: 0, output: 0, total: 0 },
        cost: 0,
        validation: "OK",
        schema_errors: [],
      },
    });

    // Borradores de escrito (los tres tipos, para el selector y el .docx)
    for (const [sufijo, tipo] of [["", "RECURSO_CASACION"], ["_alegaciones", "ALEGACIONES"], ["_oposicion", "OPOSICION"]]) {
      const prefijo = sufijo ? `escrito${sufijo}` : "escrito";
      const asunto = tipo === "RECURSO_CASACION"
        ? plantilla.escrito.asunto
        : `${tipo === "ALEGACIONES" ? "Alegaciones" : "Oposición"} · ${plantilla.escrito.asunto.replace("Recurso de casación", "recurso de casación")}`;
      const bloques = tipo === "RECURSO_CASACION"
        ? plantilla.escrito.bloques
        : [
            { titulo: "A LA PRETENSIÓN DE LA PARTE CONTRARIA", texto: "La parte contraria no acredita los presupuestos de hecho que invoca; los hechos alegados quedan desvirtuados por la prueba practificada en la instancia (sintético)." },
            { titulo: "FUNDAMENTOS DE DERECHO", texto: plantilla.escrito.bloques[1].texto },
            { titulo: "SÚPLICO", texto: "Se tenga por presentado este escrito y por evacuado el traslado conferido, o lo que la Sala tenga por conveniente." },
          ];
      escribir(path.join(structured, `${prefijo}.json`), {
        case_id: id,
        analysis: { provider: "demo", model: "corpus sintético", prompt_version: "escrito-v1", generated_at: ahora, cost: 0 },
        report: {
          case_id: id,
          tipo,
          asunto,
          encabezado: { tribunal: "Tribunal Supremo, Sala de lo Civil", numero_recurso: `${9000 + caso}/${anio}`, procurador: "[COMPROBAR: procurador de la parte]", letrado: "[COMPROBAR: letrado de la parte]" },
          cuerpo: bloques,
          pedidos: plantilla.escrito.pedidos,
          comprobar_antes: plantilla.escrito.comprobar,
          avisos: ["Borrador generado con datos sintéticos de demostración."],
        },
      });
      // Texto plano: es el que se descarga como .docx
      fs.writeFileSync(
        path.join(structured, `${prefijo}.txt`),
        [
          "BORRADOR DE ESCRITO (pendiente de revisión por un letrado)",
          "======================================================================",
          `Tipo: ${tipo}`,
          `Asunto: ${asunto}`,
          `Caso: ${id}`,
          `Tribunal: Tribunal Supremo, Sala de lo Civil`,
          `Recurso: Recurso de casación núm. ${9000 + caso}/${anio}`,
          "",
          ...bloques.flatMap((bloque) => [bloque.titulo, "-".repeat(bloque.titulo.length), bloque.texto, ""]),
          "PEDIDOS",
          "-------",
          ...plantilla.escrito.pedidos.map((pedido) => `- ${pedido}`),
        ].join("\n"),
        "utf8",
      );
    }

    // Vías de actuación (para la sección de huecos y riesgos)
    escribir(path.join(structured, "vias.json"), {
      case_id: id,
      analysis: { provider: "demo", model: "corpus sintético", prompt_version: "vias-v1", generated_at: ahora, cost: 0, validation: "OK" },
      report: {
        vias: [
          {
            id: "VIA-1",
            titulo: `Vía principal: ${plantilla.topic}`,
            estrategia: "Acreditar el presupuesto de hecho con la prueba documental ya practicada en la instancia.",
            fuerza: caso % 3 === 0 ? "ALTA" : "MEDIA",
            argumentos: [
              { argumento: plantilla.argumentos[0].description, apoyo_case_id: `case_${String(900000 + ((caso + 3) % total) + 1).padStart(6, "0")}`, apoyo_frase: plantilla.frase, ley: plantilla.leyes[0].raw },
            ],
            evidencia_a_solicitar: ["Copia íntegra del acta de la junta o del contrato", "Acuse de recibo de la comunicación"],
            riesgos: ["Que la instancia haya enervado la acción con pago parcial"],
          },
        ],
        huecos: [
          { descripcion: "No consta la fecha exacta de la última comunicación previa", como_cubrirlo: "Solicitar el acuse de recibo en el registro" },
        ],
        consultas_al_cliente: ["Confirme si hubo pagos parciales después del requerimiento", "Adjunte la factura original de la reparación"],
        leyes_relevantes: plantilla.leyes.filter((l) => l.boe_id).map((l) => ({ boe_id: l.boe_id, article: l.article || "1", por_que: `Se aplica al supuesto: ${l.raw}` })),
        avisos: ["Análisis sintético de demostración: no sustituye la revisión de un letrado."],
      },
    });

    manifest.push({ caseDir: id, pdf: { ecli, roj } });
  }

  escribir(path.join(casosDir, "manifest.json"), { generated_at: new Date().toISOString(), entries: manifest });
  // Sin golden ni patterns: los genera `pnpm patterns` sobre el corpus demo.
  fs.writeFileSync(path.join(raizAbs, "laws", "index.json"), `${JSON.stringify({ norms: [] }, null, 2)}\n`, "utf8");

  const bytes = fs
    .readdirSync(casosDir, { withFileTypes: true })
    .filter((entrada) => entrada.isDirectory())
    .reduce((total2, entrada) => total2 + statDir(path.join(casosDir, entrada.name)), 0);
  console.log(`Corpus demo creado en ${raizAbs}`);
  console.log(`  · ${total} casos sintéticos (${(bytes / 1024 / 1024).toFixed(1)} MB)`);
  console.log("  · sin datos de CENDOJ ni del despacho");
  console.log("  · siguiente: scripts/demo.ps1 (arranca la web apuntando aquí)");
}

function statDir(dir) {
  let bytes = 0;
  const pila = [dir];
  while (pila.length) {
    const actual = pila.pop();
    for (const entrada of fs.readdirSync(actual, { withFileTypes: true })) {
      const ruta = path.join(actual, entrada.name);
      if (entrada.isDirectory()) pila.push(ruta);
      else bytes += fs.statSync(ruta).size;
    }
  }
  return bytes;
}

main();
