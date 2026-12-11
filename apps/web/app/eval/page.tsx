import { canViewCase, contextoVisibilidad } from "@/lib/auth";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PrintButton } from "@/components/print-button";
import { getCalidadCorpus, getCostesIA, getEvalReport, getSistemaInfo } from "@/lib/dataset";
import { medicionesDisponibles, resumenPorRuta, ultimasMediciones } from "@/lib/timings";
import { SortTh } from "@/lib/sort-th";
import { LAW_STATUS, QUOTE, label } from "@/lib/labels";

export const dynamic = "force-dynamic";

function pct(value: number, total: number): string {
  return total > 0 ? `${((value / total) * 100).toFixed(1)} %` : "—";
}

type Dict = Record<string, unknown>;

function asDict(value: unknown): Dict {
  return value && typeof value === "object" ? (value as Dict) : {};
}

export default async function EvalPage({
  searchParams,
}: {
  searchParams: Promise<{ sort?: string; dir?: string }>;
}) {
  const sp = await searchParams;
  const sortKey = sp.sort ?? "";
  const dir = sp.dir === "desc" ? "desc" : "asc";
  const factor = dir === "desc" ? -1 : 1;
  const cmpTexto = (a: string, b: string) => a.localeCompare(b, "es") * factor;
  const cmpNumero = (a: number, b: number) => (a - b) * factor;
  const { actor, orgId, grants } = await contextoVisibilidad();
  // Métricas globales (coste total de IA, calidad y sistema de todo el
  // corpus): solo administración, como /users.
  if (actor.role !== "ORG_ADMIN") redirect("/");
  const ve = (id: string) => canViewCase(actor, id.split("#")[0], orgId, grants);
  const [report, costes, calidadBruta, sistema] = await Promise.all([
    getEvalReport(),
    getCostesIA(),
    getCalidadCorpus(),
    getSistemaInfo(),
  ]);
  const calidad = {
    ...calidadBruta,
    escaneados: calidadBruta.escaneados.filter(ve),
    stale: calidadBruta.stale.filter(ve),
    sinEnriquecer: calidadBruta.sinEnriquecer.filter(ve),
    sinRevisar: calidadBruta.sinRevisar.filter(ve),
  };
  const mediciones = ultimasMediciones();
  if (!report) {
    return (
      <>
        <h1>Evaluación</h1>
        <p className="small no-print">
          <a href="/api/export/eval">descargar CSV con todas las métricas</a>
        </p>
        <p className="muted">
          Todavía no hay informe de evaluación: se genera al analizar el corpus.
        </p>
      </>
    );
  }

  const corpus = asDict(report.corpus);
  const ia = asDict(report.ia);
  const cross = asDict(report.cross_check_outcome);
  const citations = asDict(report.citations);
  const pdf = asDict(citations.pdf_cross_check);
  const golden = asDict(report.golden);

  const crossDetails = ((cross.details as Array<Dict>) ?? []).filter((item) =>
    ve(String(item.caseId)),
  );
  const missing = ((pdf.missing_in_pdf as Array<Dict>) ?? []).filter((item) =>
    ve(String(item.caseId)),
  );
  const failures = ((golden.failures as Array<Dict>) ?? []).filter((item) =>
    ve(String(item.caseId)),
  );
  const byField = asDict(golden.by_field);
  const byStatus = asDict(citations.by_status);
  const byQuote = asDict(citations.by_quote_check);
  const costPerCase = asDict(ia.cost_per_case);
  // Campos validados ordenados por ?sort=…&dir=… (por defecto, el orden del
  // informe): sirve para ver de un vistazo qué campo tiene más fallos.
  const camposOrden = Object.entries(byField)
    .map(([key, value]) => {
      const row = value as { total: number; passed: number };
      return { campo: key, total: row.total, passed: row.passed };
    })
    .sort((a, b) => {
      if (sortKey === "cam-campo") return cmpTexto(a.campo, b.campo);
      if (sortKey === "cam-ok") return cmpNumero(a.passed, b.passed);
      if (sortKey === "cam-total") return cmpNumero(a.total, b.total);
      return 0;
    });
  // Tiempo por página (histórico + sesión); sin clave se respeta el orden por
  // defecto del agregado (las páginas más visitadas primero).
  const fuenteTiempos = medicionesDisponibles();
  const desdeTiempos = fuenteTiempos[0]?.at ?? "";
  const tiemposOrden = [...resumenPorRuta(15, fuenteTiempos)].sort((a, b) => {
    if (sortKey === "t-ruta") return cmpTexto(a.ruta, b.ruta);
    if (sortKey === "t-n") return cmpNumero(a.n, b.n);
    if (sortKey === "t-media") return cmpNumero(a.media, b.media);
    if (sortKey === "t-p95") return cmpNumero(a.p95, b.p95);
    if (sortKey === "t-max") return cmpNumero(a.max, b.max);
    return 0;
  });

  return (
    <article className="print-sheet">
      <p className="small muted no-print">
        <Link href="/">← Resumen</Link> · <Link href="/informes">Informes</Link>
      </p>
      <PrintButton text="Imprimir la evaluación" />

      <h1>Evaluación del corpus</h1>
      <p className="lead">
        Informe generado el <span className="mono">{String(report.generated_at ?? "")}</span>. Se
        actualiza cada vez que se analiza o reanaliza el corpus.
      </p>

      <div className="grid">
        <div className="card">
          <div className="value">{String(corpus.cases ?? 0)}</div>
          <div className="label">casos en el corpus</div>
        </div>
        <div className="card">
          <div className="value">{String(corpus.enriched ?? 0)}</div>
          <div className="label">enriquecidos con IA</div>
        </div>
        <div className="card">
          <div className="value">{String(corpus.reviewed ?? 0)}</div>
          <div className="label">revisados a mano</div>
        </div>
        <div className="card">
          <div className="value">${String(ia.total_cost ?? 0)}</div>
          <div className="label">coste de IA registrado</div>
        </div>
      </div>

      <h2>Salida (casación) frente a la parte dispositiva del PDF</h2>
      <table>
        <tbody>
          <tr>
            <td>Casos comparables</td>
            <td>{String(cross.total ?? 0)}</td>
          </tr>
          <tr>
            <td>Acuerdo</td>
            <td>
              <strong>
                {String(cross.agreement ?? 0)}/{String(cross.total ?? 0)} (
                {pct(Number(cross.agreement ?? 0), Number(cross.total ?? 0))})
              </strong>
            </td>
          </tr>
          <tr>
            <td>Sin pronunciamiento claro en el PDF</td>
            <td>{String(cross.unknown ?? 0)}</td>
          </tr>
          <tr>
            <td>Desacuerdos</td>
            <td>{String(cross.disagreement ?? 0)}</td>
          </tr>
        </tbody>
      </table>
      {crossDetails.length > 0 && (
        <table style={{ marginTop: 12 }}>
          <thead>
            <tr>
              <th>Caso</th>
              <th>Dice la IA</th>
              <th>Dicen las reglas del PDF</th>
            </tr>
          </thead>
          <tbody>
            {crossDetails.map((item) => (
              <tr key={String(item.caseId)}>
                <td className="mono small">{String(item.caseId)}</td>
                <td className="small">{String(item.ia)}</td>
                <td className="small">{String(item.reglas)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <h2>Citas de leyes</h2>
      <table>
        <tbody>
          <tr>
            <td>Citas totales</td>
            <td>{String(citations.total ?? 0)}</td>
          </tr>
          <tr>
            <td>Verificadas contra el catálogo del BOE</td>
            <td>
              <strong>
                {String(citations.verified ?? 0)}/{String(citations.total ?? 0)} (
                {pct(Number(citations.verified ?? 0), Number(citations.total ?? 0))})
              </strong>
            </td>
          </tr>
          <tr>
            <td>Identificadores aportados por la IA</td>
            <td>{String(citations.ai_ids ?? 0)}</td>
          </tr>
          <tr>
            <td>…que no existen en el catálogo (inventados)</td>
            <td>{String(citations.ai_ids_invented ?? 0)}</td>
          </tr>
          <tr>
            <td>Siglas presentes en el propio PDF</td>
            <td>
              {String(pdf.matched ?? 0)}/{String(pdf.checkable ?? 0)} (
              {pct(Number(pdf.matched ?? 0), Number(pdf.checkable ?? 0))})
            </td>
          </tr>
        </tbody>
      </table>

      <div className="grid" style={{ marginTop: 14 }}>
        <div className="card">
          <div className="label">Por estado de la cita</div>
          <table style={{ marginTop: 8 }}>
            <tbody>
              {Object.entries(byStatus).map(([key, value]) => (
                <tr key={key}>
                  <td title={key}>{label(LAW_STATUS, key)}</td>
                  <td>{String(value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="card">
          <div className="label">Comprobación de citas textuales</div>
          <table style={{ marginTop: 8 }}>
            <tbody>
              {Object.entries(byQuote).map(([key, value]) => (
                <tr key={key}>
                  <td title={key}>{label(QUOTE, key)}</td>
                  <td>{String(value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {missing.length > 0 && (
        <>
          <h3>Citas que no aparecen literalmente en el PDF (para revisar)</h3>
          <table>
            <thead>
              <tr>
                <th>Caso</th>
                <th>Norma citada</th>
              </tr>
            </thead>
            <tbody>
              {missing.map((item, index) => (
                <tr key={`${String(item.caseId)}-${index}`}>
                  <td className="mono small">{String(item.caseId)}</td>
                  <td className="small">{String(item.norma)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      <div className="section">
        <h2>Calidad del corpus</h2>
        <p className="small muted">
          Qué falta arreglar o revisar en {calidad.total} casos, en un vistazo.
        </p>
        <div className="grid">
          <div className="card">
            <div className="value">{calidad.escaneados.length}</div>
            <div className="label">PDF sin texto extraíble</div>
          </div>
          <div className="card">
            <div className="value">{calidad.stale.length}</div>
            <div className="label">PDF más nuevo que el análisis</div>
          </div>
          <div className="card">
            <div className="value">{calidad.sinEnriquecer.length}</div>
            <div className="label">sin enriquecer</div>
          </div>
          <div className="card">
            <div className="value">{calidad.sinRevisar.length}</div>
            <div className="label">enriquecidos sin revisar</div>
          </div>
        </div>
        {(calidad.escaneados.length > 0 || calidad.stale.length > 0) && (
          <ul className="small" style={{ marginTop: 12 }}>
            {calidad.escaneados.slice(0, 6).map((id) => (
              <li key={`e-${id}`}>
                Sin texto: <Link href={`/cases/${id}`}>{id.replace("case_", "")}</Link>
              </li>
            ))}
            {calidad.stale.slice(0, 6).map((id) => (
              <li key={`s-${id}`}>
                Reanalizar: <Link href={`/cases/${id}`}>{id.replace("case_", "")}</Link>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="section">
        <h2>Sistema</h2>
        <table>
          <tbody>
            <tr>
              <td className="small">Versión de la app</td>
              <td className="mono small">{sistema.version}</td>
            </tr>
            <tr>
              <td className="small">Corpus</td>
              <td className="small">
                {sistema.casos} casos ({Math.round(sistema.bytesCases / 1024 / 1024)} MB) ·{" "}
                {sistema.normas} normas ({Math.round(sistema.bytesLaws / 1024 / 1024)} MB)
              </td>
            </tr>
            <tr>
              <td className="small">Última sentencia del corpus</td>
              <td className="mono small">{sistema.ultimaSentencia ?? "—"}</td>
            </tr>
            <tr>
              <td className="small">Última copia de seguridad</td>
              <td className="mono small">
                {sistema.ultimaCopia ?? "ninguna (scripts/backup.ps1)"}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="section">
        <h2>Tiempo de página</h2>
        <p className="small muted">
          Medido en el servidor al cerrar cada petición: datos + render de la página completa
          (antes solo se medía el preámbulo del layout). Los ids se agrupan por patrón
          (<span className="mono">/cases/case_XXXXXX</span>). La sesión vive en memoria y el
          histórico se guarda en <span className="mono">data/rendimiento.json</span>:{" "}
          {fuenteTiempos.length} mediciones
          {desdeTiempos ? ` desde el ${new Date(desdeTiempos).toLocaleString("es-ES")}` : ""}.
        </p>
        {tiemposOrden.length === 0 ? (
          <p className="small">Sin mediciones todavía: recarga un par de páginas.</p>
        ) : (
          <>
            <table>
              <thead>
                <tr>
                  <SortTh path="/eval" sortKey="t-ruta" current={sortKey} dir={dir} label="Página" />
                  <SortTh path="/eval" sortKey="t-n" current={sortKey} dir={dir} label="Peticiones" />
                  <SortTh
                    path="/eval"
                    sortKey="t-media"
                    current={sortKey}
                    dir={dir}
                    label="Media"
                    style={{ textAlign: "right" }}
                  />
                  <SortTh
                    path="/eval"
                    sortKey="t-p95"
                    current={sortKey}
                    dir={dir}
                    label="p95"
                    style={{ textAlign: "right" }}
                  />
                  <SortTh
                    path="/eval"
                    sortKey="t-max"
                    current={sortKey}
                    dir={dir}
                    label="Máx"
                    style={{ textAlign: "right" }}
                  />
                </tr>
              </thead>
              <tbody>
                {tiemposOrden.map((item) => (
                  <tr key={item.ruta}>
                    <td className="mono small">{item.ruta}</td>
                    <td>{item.n}</td>
                    <td style={{ textAlign: "right" }}>{item.media} ms</td>
                    <td style={{ textAlign: "right" }}>{item.p95} ms</td>
                    <td style={{ textAlign: "right" }}>{item.max} ms</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <h3>Últimas mediciones (esta sesión)</h3>
            <table>
              <thead>
                <tr>
                  <th>Cuándo</th>
                  <th>Página</th>
                  <th style={{ textAlign: "right" }}>ms</th>
                </tr>
              </thead>
              <tbody>
                {mediciones.map((medicion) => (
                  <tr key={`${medicion.at}-${medicion.ms}-${medicion.ruta}`}>
                    <td className="mono small">{new Date(medicion.at).toLocaleTimeString("es-ES")}</td>
                    <td className="mono small">{medicion.ruta}</td>
                    <td style={{ textAlign: "right" }}>{medicion.ms} ms</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </div>

      <div className="section">
        <h2>Coste en vivo (todos los análisis con IA)</h2>
        <p className="small muted">
          Leído de los JSON de cada caso, no del informe guardado: incluye comparaciones y
          borradores de escrito. Orientativo; el importe real lo factura el proveedor de IA.
        </p>
        <div className="grid">
          <div className="card">
            <div className="value">${costes.total.toFixed(4)}</div>
            <div className="label">total registrado</div>
          </div>
          <div className="card">
            <div className="value">${costes.enriquecerCoste.toFixed(4)}</div>
            <div className="label">{costes.enriquecerCasos} casos enriquecidos</div>
          </div>
          <div className="card">
            <div className="value">${(costes.viasCoste + costes.comparacionCoste + costes.escritoCoste).toFixed(4)}</div>
            <div className="label">
              {costes.viasInformes} vías · {costes.comparaciones} comparaciones · {costes.escritos} borradores
            </div>
          </div>
        </div>
      </div>

      <h2>Coste de IA</h2>
      <table>
        <tbody>
          <tr>
            <td>Enriquecimiento</td>
            <td>
              {String(ia.enrich_cases ?? 0)} casos · {String(ia.enrich_tokens ?? 0)} tokens · $
              {String(ia.enrich_cost ?? 0)}
            </td>
          </tr>
          <tr>
            <td>Por caso</td>
            <td>
              media ${String(costPerCase.avg ?? 0)} · mín ${String(costPerCase.min ?? 0)} · máx $
              {String(costPerCase.max ?? 0)}
            </td>
          </tr>
          <tr>
            <td>Análisis de vías</td>
            <td>
              {String(ia.vias_reports ?? 0)} informes · {String(ia.vias_tokens ?? 0)} tokens · $
              {String(ia.vias_cost ?? 0)}
            </td>
          </tr>
          <tr>
            <td>Resto de pasos (legislación, cruce, patrones, búsqueda…)</td>
            <td>$0</td>
          </tr>
        </tbody>
      </table>

      <h2>Campos validados</h2>
      <p className="small muted">
        {String(golden.entries ?? 0)} entradas ·{" "}
        <strong>{String(golden.confirmed_entries ?? 0)} confirmadas por una persona</strong> ·{" "}
        {String(golden.auto_entries ?? 0)} automáticas (derivadas del PDF). Campos correctos:{" "}
        {String(golden.passed ?? 0)}/{String(golden.fields ?? 0)}.
      </p>
      <table>
        <thead>
          <tr>
            <SortTh path="/eval" sortKey="cam-campo" current={sortKey} dir={dir} label="Campo" />
            <SortTh path="/eval" sortKey="cam-ok" current={sortKey} dir={dir} label="Correctos" />
            <SortTh path="/eval" sortKey="cam-total" current={sortKey} dir={dir} label="Total" />
          </tr>
        </thead>
        <tbody>
          {camposOrden.map((row) => (
            <tr key={row.campo}>
              <td className="small">{row.campo}</td>
              <td>{row.passed}</td>
              <td>{row.total}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {failures.length > 0 && (
        <>
          <h3>Fallos pendientes</h3>
          <table>
            <thead>
              <tr>
                <th>Caso</th>
                <th>Campo</th>
                <th>Esperado</th>
                <th>Obtenido</th>
                <th>Confirmado</th>
              </tr>
            </thead>
            <tbody>
              {failures.map((item, index) => (
                <tr key={`${String(item.caseId)}-${index}`}>
                  <td className="mono small">{String(item.caseId)}</td>
                  <td className="small">{String(item.field)}</td>
                  <td className="small">{String(item.expected)}</td>
                  <td className="small">{String(item.actual)}</td>
                  <td className="small">{item.confirmed ? "sí" : "no"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      <div className="notice">
        Las entradas automáticas derivan del propio PDF y no sustituyen la revisión humana: un
        revisor debe confirmar cada entrada antes de darla por buena. Para confirmarlas, el
        administrador lo hace desde el proyecto.
      </div>
    </article>
  );
}
