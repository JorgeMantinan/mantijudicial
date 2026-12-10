import { canViewCase, contextoVisibilidad } from "@/lib/auth";
import { PrintButton } from "@/components/print-button";
import { computePatterns, filtrarFrasesDelTema, getContradicciones, getExitoArgumentos, getGruposFrases, getLawUsage, listCases } from "@/lib/dataset";
import { ARG_TYPE, BRANCH, INSTANCE, OUTCOME, SIDE, label } from "@/lib/labels";
import { OutcomeBadge } from "@/lib/ui";
import { SortTh } from "@/lib/sort-th";
import Link from "next/link";

export const dynamic = "force-dynamic";

const DISCLAIMER =
  "Asociaciones observadas en el corpus disponible. No son predicciones ni establecen " +
  "causalidad: solo indican con qué frecuencia aparece un elemento junto a cada resultado. " +
  "La revisión de un abogado es imprescindible.";

type Group = {
  key: string;
  cases: number;
  distribution: { total: number; counts: Record<string, number> };
  share_estimated: number | null;
};

type LawRow = { boe_id: string; siglas: string[]; cases: number; outcomes: Record<string, number> };

function dist(counts: Record<string, number> | undefined, map: Record<string, string> = OUTCOME) {
  if (!counts) return "—";
  const parts = Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .map(([name, value]) => `${map[name] ?? name} ${value}`);
  return parts.length > 0 ? parts.join(" · ") : "—";
}

export default async function PatternsPage({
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
  const { actor, orgId, grants, permitido } = await contextoVisibilidad();
  const cases = (await listCases()).filter((item) => canViewCase(actor, item.id, orgId, grants));
  const visibles = new Set(cases.map((item) => item.id));
  const computed = await computePatterns(cases.map((item) => item.id));
  const usage = await getLawUsage(cases.map((item) => item.id));
  const casosPorNorma = new Map(usage.byNorm.map((row) => [row.boe_id, row.cases]));
  const exito = await getExitoArgumentos(cases.map((item) => item.id));
  // Grupos recuentados sobre los casos visibles: ejemplos, ramas e instancias
  // del corpus entero se colaban en la tabla.
  const gruposFrases = filtrarFrasesDelTema(await getGruposFrases(), visibles, 50);
  const contradictorio = await getContradicciones(3, permitido);
  const patterns = computed
    ? { generated_at: new Date().toISOString(), disclaimer: DISCLAIMER, ...computed }
    : null;
  if (!patterns) {
    return (
      <>
        <h1>Patrones</h1>
        <p className="muted">Todavía no hay datos de patrones. Ejecuta pnpm patterns.</p>
      </>
    );
  }

  const groups = (value: unknown): Group[] =>
    Array.isArray(value) ? (value as Group[]) : [];
  const laws = (value: unknown): LawRow[] => (Array.isArray(value) ? (value as LawRow[]) : []);

  const outcomes = (patterns.outcomes as { counts?: Record<string, number>; total?: number }) ?? {};
  const doctrines = groups(patterns.by_doctrine);
  const verifiedLaws = laws(patterns.by_verified_law);

  // Orden de cada tabla según ?sort=…&dir=…. Sin clave, se respeta el orden
  // natural del cómputo (el sort de JS es estable, así que no se mueve nada).
  const exitoOrden = [...exito].sort((a, b) => {
    if (sortKey === "arg-tipo") return cmpTexto(label(ARG_TYPE, a.tipo), label(ARG_TYPE, b.tipo));
    if (sortKey === "arg-lado") return cmpTexto(label(SIDE, a.lado), label(SIDE, b.lado));
    if (sortKey === "arg-acept") return cmpNumero(a.aceptados, b.aceptados);
    if (sortKey === "arg-rech") return cmpNumero(a.rechazados, b.rechazados);
    if (sortKey === "arg-parc") return cmpNumero(a.parciales, b.parciales);
    if (sortKey === "arg-exito") return cmpNumero(a.exito, b.exito);
    return 0;
  });
  const doctrinesOrden = [...doctrines].sort((a, b) => {
    if (sortKey === "doc-doctrina") return cmpTexto(a.key, b.key);
    if (sortKey === "doc-casos") return cmpNumero(a.cases, b.cases);
    return 0;
  });
  const leyesOrden = [...verifiedLaws].sort((a, b) => {
    if (sortKey === "norm-norma") return cmpTexto(a.boe_id, b.boe_id);
    if (sortKey === "norm-siglas") return cmpTexto(a.siglas.join(", "), b.siglas.join(", "));
    if (sortKey === "norm-casos") return cmpNumero(a.cases, b.cases);
    return 0;
  });
  const ordenFrases = <T extends { ejemplo: string; total: number; homogenea: number }>(
    filas: T[],
  ): T[] =>
    [...filas].sort((a, b) => {
      if (sortKey === "fra-caso") return cmpTexto(a.ejemplo, b.ejemplo);
      if (sortKey === "fra-casos") return cmpNumero(a.total, b.total);
      if (sortKey === "fra-hom") return cmpNumero(a.homogenea, b.homogenea);
      return 0;
    });

  return (
    <article className="print-sheet">
      <p className="small muted no-print">
        <Link href="/">← Resumen</Link> · <Link href="/alertas">Alertas</Link> ·{" "}
        <Link href="/temas/comparar">Comparar temas</Link>
      </p>
      <PrintButton text="Imprimir los patrones" />

      <h1>Patrones del corpus</h1>
      <p className="small no-print">
        <a href="/api/export/patrones">descargar CSV (éxito, frases y criterio dividido)</a>
      </p>
      <p className="lead">
        {Number(patterns.cases_analyzed ?? 0)} casos analizados · soporte mínimo{" "}
        {Number(patterns.min_support ?? 0)} casos · generado{" "}
        <span className="mono">{String(patterns.generated_at ?? "")}</span>
      </p>

      <div className="notice">{String(patterns.disclaimer ?? "")}</div>

      <div className="grid">
        {Object.entries(outcomes.counts ?? {})
          .sort((a, b) => b[1] - a[1])
          .map(([name, count]) => (
            <div className="card" key={name}>
              <div className="value">{count}</div>
              <div className="label">{name}</div>
            </div>
          ))}
      </div>

      <div className="section">
        <h2>Frases que se repiten (y cómo se resolvió)</h2>
        <p className="small muted">
          Agrupamos frases parecidas de los <strong>hechos</strong>, de los{" "}
          <strong>fundamentos</strong> y de las <strong>alegaciones de las partes</strong> y vemos
          cómo acabó cada uno. Solo salen grupos <strong>homogéneos</strong> (≥70% de los casos con
          el mismo resultado) y sin frases de cajón como «desestimó el recurso», que están en casi
          todos los juicios. Sirve para ver qué relatos o qué tipo de alegación acompañan a estimar
          o desestimar: es una <strong>asociación</strong>, no una predicción.
        </p>
        {gruposFrases.length === 0 ? (
          <p className="small muted">
            Todavía no hay frases repetidas en al menos 3 casos (hace falta más corpus o enunciados
            más largos).
          </p>
        ) : (
          (["Hechos", "Fundamentos", "Alegaciones", "Pretensiones", "Cronología"] as const).map(
            (origen) => {
            const delOrigen = ordenFrases(gruposFrases.filter((grupo) => grupo.origen === origen));
            if (delOrigen.length === 0) return null;
            return (
              <div key={origen} style={{ marginTop: 14 }}>
                <h3>Frases de: {origen}</h3>
                <table>
                  <thead>
                    <tr>
                      <SortTh
                        path="/patterns"
                        sortKey="fra-caso"
                        current={sortKey}
                        dir={dir}
                        label="Frase (ejemplo)"
                      />
                      <SortTh
                        path="/patterns"
                        sortKey="fra-casos"
                        current={sortKey}
                        dir={dir}
                        label="Casos"
                      />
                      <SortTh
                        path="/patterns"
                        sortKey="fra-hom"
                        current={sortKey}
                        dir={dir}
                        label="Se repite el resultado"
                      />
                      <th>Cómo acabaron</th>
                      <th>Por instancia</th>
                      <th>Ramas</th>
                      <th>Fichas</th>
                    </tr>
                  </thead>
                  <tbody>
                    {delOrigen.map((grupo) => (
                      <tr key={`${origen}-${grupo.ejemplo}`}>
                        <td className="small">
                          <Link href={`/patrones/frase?e=${encodeURIComponent(grupo.ejemplo)}`}>
                            «{grupo.ejemplo}»
                          </Link>
                        </td>
                        <td>
                          <span className="badge">{grupo.total}</span>
                        </td>
                        <td>
                          <span className={`badge ${grupo.homogenea >= 90 ? "ok" : "warn"}`}>
                            {grupo.homogenea}% igual
                          </span>
                        </td>
                        <td className="small">
                          {Object.entries(grupo.distribucion).map(([outcome, cantidad]) => (
                            <span
                              key={outcome}
                              className={`badge ${outcome === "ESTIMED" ? "ok" : outcome === "DISMISSED" ? "ko" : "warn"}`}
                              style={{ marginRight: 4 }}
                            >
                              {label(OUTCOME, outcome)} {cantidad}
                            </span>
                          ))}
                        </td>
                        <td className="small">
                          {grupo.instancias.length === 0 ? (
                            <span className="muted">—</span>
                          ) : (
                            grupo.instancias.map((instancia) => (
                              <div key={instancia.instancia}>
                                {label(INSTANCE, instancia.instancia)}: Dmdte{" "}
                                {instancia.demandante} · Dmddo {instancia.demandado}
                                {instancia.parcial > 0 ? ` · parcial ${instancia.parcial}` : ""}
                              </div>
                            ))
                          )}
                        </td>
                        <td className="small">
                          {Object.entries(grupo.ramas)
                            .sort((a, b) => b[1] - a[1])
                            .slice(0, 3)
                            .map(([rama, cantidad]) => `${label(BRANCH, rama)} ${cantidad}`)
                            .join(" · ")}
                        </td>
                        <td className="small">
                          {grupo.casos.slice(0, 4).map((caso) => (
                            <Link
                              key={caso.caseId}
                              href={`/cases/${caso.caseId}`}
                              style={{ marginRight: 8 }}
                              title={caso.headline}
                            >
                              {caso.caseId.replace("case_", "")}
                            </Link>
                          ))}
                          {grupo.casos.length > 4 && (
                            <span className="muted">+{grupo.casos.length - 4}</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          })
        )}
      </div>

      <div className="section">
        <h2>Éxito por tipo de argumento y lado</h2>
        <p className="small muted">
          Agregado global de los argumentos registrados en todo el corpus. El porcentaje es
          aceptados sobre (aceptados + rechazados); lo que no está analizado no cuenta. Sirve para
          priorizar líneas de defensa: es una <strong>asociación</strong>, no una garantía.
        </p>
        <table>
          <thead>
            <tr>
              <SortTh
                path="/patterns"
                sortKey="arg-tipo"
                current={sortKey}
                dir={dir}
                label="Tipo de argumento"
              />
              <SortTh
                path="/patterns"
                sortKey="arg-lado"
                current={sortKey}
                dir={dir}
                label="Quién lo alega"
              />
              <SortTh
                path="/patterns"
                sortKey="arg-acept"
                current={sortKey}
                dir={dir}
                label="Aceptados"
              />
              <SortTh
                path="/patterns"
                sortKey="arg-rech"
                current={sortKey}
                dir={dir}
                label="Rechazados"
              />
              <SortTh
                path="/patterns"
                sortKey="arg-parc"
                current={sortKey}
                dir={dir}
                label="Parciales"
              />
              <SortTh path="/patterns" sortKey="arg-exito" current={sortKey} dir={dir} label="Éxito" />
            </tr>
          </thead>
          <tbody>
            {exitoOrden.map((fila) => (
              <tr key={`${fila.tipo}-${fila.lado}`}>
                <td className="small">{label(ARG_TYPE, fila.tipo)}</td>
                <td className="small">{label(SIDE, fila.lado)}</td>
                <td>
                  <span className="badge ok">{fila.aceptados}</span>
                </td>
                <td>
                  <span className="badge ko">{fila.rechazados}</span>
                </td>
                <td className="small">{fila.parciales}</td>
                <td>
                  <span
                    className={`badge ${fila.exito >= 60 ? "ok" : fila.exito >= 40 ? "warn" : "ko"}`}
                  >
                    {fila.exito}%
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {contradictorio.length > 0 && (
        <>
          <h2>Temas con criterio dividido</h2>
          <p className="small muted">
            Mismo tema, resultados opuestos: son los casos donde el tribunal ha resuelto en un
            sentido y en otro. Útil para saber qué argumento es arriesgado. Es una{" "}
            <strong>asociación</strong>, no una predicción.
          </p>
          <table>
            <thead>
              <tr>
                <th>Tema</th>
                <th>Casos</th>
                <th>Estimados</th>
                <th>Desestimados</th>
                <th>Ejemplos</th>
              </tr>
            </thead>
            <tbody>
              {contradictorio.map((item) => (
                <tr key={item.topic}>
                  <td>
                    <Link href={`/temas/${encodeURIComponent(item.topic)}`}>
                      {item.topic}
                    </Link>
                  </td>
                  <td>{item.cases}</td>
                  <td>
                    <span className="badge ok">{item.estimados}</span>
                  </td>
                  <td>
                    <span className="badge ko">{item.desestimados}</span>
                  </td>
                  <td className="small">
                    {item.ejemplos.slice(0, 3).map((ejemplo) => (
                      <div key={ejemplo.caseId}>
                        <span className="mono">{ejemplo.caseId.replace("case_", "")}</span>{" "}
                        <OutcomeBadge outcome={ejemplo.outcome} /> {ejemplo.headline}
                      </div>
                    ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      <h2>Doctrina y precedentes citados</h2>
      <table>
        <thead>
          <tr>
            <SortTh
              path="/patterns"
              sortKey="doc-doctrina"
              current={sortKey}
              dir={dir}
              label="Doctrina"
            />
            <SortTh path="/patterns" sortKey="doc-casos" current={sortKey} dir={dir} label="Casos" />
            <th>Distribución</th>
          </tr>
        </thead>
        <tbody>
          {doctrinesOrden.map((group) => (
            <tr key={group.key}>
              <td>{group.key}</td>
              <td>{group.cases}</td>
              <td className="small">{dist(group.distribution.counts)}</td>
            </tr>
          ))}
        </tbody>
        {doctrines.length === 0 && (
          <tr>
            <td colSpan={3} className="muted">
              Ninguna doctrina alcanza el soporte mínimo.
            </td>
          </tr>
        )}
      </table>

      <h2>Normas verificadas citadas</h2>
      <p className="small muted">
        Con enlace al texto consolidado de la norma y a los casos de tu corpus que la citan.
      </p>
      <table>
        <thead>
          <tr>
            <SortTh
              path="/patterns"
              sortKey="norm-norma"
              current={sortKey}
              dir={dir}
              label="Norma"
            />
            <SortTh
              path="/patterns"
              sortKey="norm-siglas"
              current={sortKey}
              dir={dir}
              label="Siglas"
            />
            <SortTh
              path="/patterns"
              sortKey="norm-casos"
              current={sortKey}
              dir={dir}
              label="Casos que la citan"
            />
            <th>Resultados</th>
          </tr>
        </thead>
        <tbody>
          {leyesOrden.map((row) => {
            const listado = casosPorNorma.get(row.boe_id) ?? [];
            return (
              <tr key={row.boe_id}>
                <td>
                  <Link href={`/laws/${row.boe_id}`} className="mono small">
                    {row.boe_id}
                  </Link>
                </td>
                <td className="small">{row.siglas.join(", ")}</td>
                <td className="small">
                  {listado.length === 0 ? (
                    <span className="muted">{row.cases}</span>
                  ) : (
                    <>
                      {listado.slice(0, 4).map((caseId) => (
                        <Link key={caseId} href={`/cases/${caseId}`} style={{ marginRight: 6 }}>
                          {caseId.replace("case_", "")}
                        </Link>
                      ))}
                      {listado.length > 4 && (
                        <span className="muted">+{listado.length - 4}</span>
                      )}
                    </>
                  )}
                </td>
                <td className="small">{dist(row.outcomes)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>

    </article>
  );
}
