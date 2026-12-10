import Link from "next/link";
import { redirect } from "next/navigation";
import { PrintButton } from "@/components/print-button";
import { CopyButton } from "@/components/copy-button";
import { canViewCase, contextoVisibilidad } from "@/lib/auth";
import { filtrarFrasesDelTema, getGruposFrases, getTema } from "@/lib/dataset";
import { candidatosParam, descifrarParam } from "@/lib/ruta";
import { ARG_OUTCOME, ARG_TYPE, BRANCH, OUTCOME, label } from "@/lib/labels";
import { OutcomeBadge } from "@/lib/ui";
import { SortTh } from "@/lib/sort-th";

export const dynamic = "force-dynamic";

export default async function TemaPage({
  params,
  searchParams,
}: {
  params: Promise<{ topic: string }>;
  searchParams: Promise<{ sort?: string; dir?: string; branch?: string; outcome?: string }>;
}) {
  const { topic: topicParam } = await params;
  const sp = await searchParams;
  // El segmento de ruta llega percent-encoded («actos%20propios»): se prueban
  // las dos formas para que un tema con espacios o acentos abra su ficha.
  const candidatos = candidatosParam(topicParam);
  const topic = descifrarParam(topicParam);
  const { actor, orgId, grants } = await contextoVisibilidad();
  const permiso = (caseId: string) => canViewCase(actor, caseId, orgId, grants);
  const filtros = { branch: sp.branch, outcome: sp.outcome };
  let ficha: Awaited<ReturnType<typeof getTema>> = null;
  for (const candidato of candidatos) {
    ficha = await getTema(candidato, permiso, filtros);
    if (ficha) break;
  }
  if (!ficha) {
    if (sp.branch || sp.outcome) {
      return (
        <>
          <p className="small muted">
            <Link href={`/temas/${encodeURIComponent(topic)}`}>← Sin filtros</Link>
          </p>
          <h1>Tema: {topic}</h1>
          <p className="muted">
            Ningún caso de este tema coincide con ese filtro de rama o resultado.
          </p>
        </>
      );
    }
    redirect("/evolucion");
  }

  const sort = ["fecha", "caso", "resultado"].includes(sp.sort ?? "") ? (sp.sort as string) : "fecha";
  const dir = sp.dir === "desc" ? "desc" : "asc";
  // Claves de las otras dos tablas (argumentos y leyes): conviven con las de
  // la tabla de casos en el mismo `?sort=`, pero cada una se ordena con las
  // suyas y la de casos cae a «fecha» al no reconocer la clave.
  const sortKey = sp.sort ?? "";
  const factor = dir === "desc" ? -1 : 1;
  const cmpTexto = (a: string, b: string) => a.localeCompare(b, "es") * factor;
  const cmpNumero = (a: number, b: number) => (a - b) * factor;
  const baseOrden = { branch: sp.branch, outcome: sp.outcome };
  const entradas = [...ficha.tema.entries].sort((a, b) => {
    let cmp = 0;
    if (sort === "caso") cmp = a.caseId.localeCompare(b.caseId);
    else if (sort === "resultado") cmp = a.outcome.localeCompare(b.outcome);
    else cmp = a.fecha.localeCompare(b.fecha);
    return dir === "asc" ? cmp : -cmp;
  });
  const { tema, argumentos, leyes } = ficha;
  const pathTema = `/temas/${encodeURIComponent(tema.topic)}`;
  const argumentosOrden = [...argumentos].sort((a, b) => {
    if (sortKey === "arg-tipo") return cmpTexto(label(ARG_TYPE, a.tipo), label(ARG_TYPE, b.tipo));
    if (sortKey === "arg-acept") return cmpNumero(a.aceptados, b.aceptados);
    if (sortKey === "arg-rech") return cmpNumero(a.rechazados, b.rechazados);
    if (sortKey === "arg-parc") return cmpNumero(a.parciales, b.parciales);
    if (sortKey === "arg-sin") return cmpNumero(a.sinAnalizar, b.sinAnalizar);
    if (sortKey === "arg-total") return cmpNumero(a.total, b.total);
    return 0;
  });
  const leyesOrden = [...leyes].sort((a, b) => {
    if (sortKey === "ley-norma") return cmpTexto(a.norma, b.norma);
    if (sortKey === "ley-boe") return cmpTexto(a.boe_id ?? "", b.boe_id ?? "");
    if (sortKey === "ley-citas") return cmpNumero(a.veces, b.veces);
    return 0;
  });
  const frasesTema = filtrarFrasesDelTema(
    await getGruposFrases(),
    new Set(entradas.map((entrada) => entrada.caseId)),
  );
  const resumenTema = [
    `Tema: ${tema.topic}`,
    `${tema.cases} casos (${tema.first.slice(0, 10)} → ${tema.last.slice(0, 10)})`,
    Object.entries(tema.distribution)
      .map(([outcome, cantidad]) => `${label(OUTCOME, outcome)}: ${cantidad}`)
      .join(" · "),
  ].join("\n");

  return (
    <article className="print-sheet">
      <p className="small muted no-print">
        <Link href="/evolucion">← Evolución</Link> · <Link href="/patterns">Patrones</Link> ·{" "}
        <Link href="/alertas">Alertas</Link> ·{" "}
        <Link href={`/temas/comparar?a=${encodeURIComponent(tema.topic)}`}>comparar con otro tema</Link> ·{" "}
        <a
          href={`/api/export/tema?tema=${encodeURIComponent(tema.topic)}${
            sp.branch ? `&branch=${encodeURIComponent(sp.branch)}` : ""
          }${sp.outcome ? `&outcome=${encodeURIComponent(sp.outcome)}` : ""}`}
        >
          descargar CSV
        </a>{" "}
        · <CopyButton texto={resumenTema} etiqueta="Copiar resumen" />
      </p>

      <form className="filters no-print" action={`/temas/${encodeURIComponent(topic)}`} method="get">
        <select name="branch" defaultValue={sp.branch ?? ""} aria-label="Filtrar por rama">
          <option value="">Todas las ramas</option>
          {Object.entries(BRANCH).map(([value, texto]) => (
            <option key={value} value={value}>
              {texto}
            </option>
          ))}
        </select>
        <select name="outcome" defaultValue={sp.outcome ?? ""} aria-label="Filtrar por resultado">
          <option value="">Cualquier resultado</option>
          {Object.entries(OUTCOME).map(([value, texto]) => (
            <option key={value} value={value}>
              {texto}
            </option>
          ))}
        </select>
        <button type="submit">Filtrar</button>
        {(sp.branch || sp.outcome) && (
          <Link className="small" href={`/temas/${encodeURIComponent(topic)}`}>
            limpiar
          </Link>
        )}
      </form>
      <PrintButton text="Imprimir la ficha del tema" />

      <h1>Tema: {tema.topic}</h1>
      <p className="lead">
        {tema.cases} casos entre {tema.first.slice(0, 10)} y {tema.last.slice(0, 10)} ·{" "}
        {Object.entries(tema.distribution)
          .map(([key, value]) => `${label(OUTCOME, key)} ${value}`)
          .join(" · ")}
      </p>
      <p className="small">
        <Link href={`/evolucion?tema=${encodeURIComponent(tema.topic)}`}>Cronología →</Link> ·{" "}
        <Link href={`/search?q=${encodeURIComponent(tema.topic)}`}>Buscar el tema en el corpus →</Link>
      </p>

      <div className="section">
        <h2>Casos del tema</h2>
        <table>
          <thead>
            <tr>
              <SortTh
                path={pathTema}
                sortKey="fecha"
                current={sort}
                dir={dir}
                label="Fecha"
                base={baseOrden}
                style={{ width: 110 }}
              />
              <SortTh
                path={pathTema}
                sortKey="caso"
                current={sort}
                dir={dir}
                label="Caso"
                base={baseOrden}
              />
              <SortTh
                path={pathTema}
                sortKey="resultado"
                current={sort}
                dir={dir}
                label="Resultado"
                base={baseOrden}
                style={{ width: 150 }}
              />
              <th>Frase del tribunal</th>
            </tr>
          </thead>
          <tbody>
            {entradas.map((entry) => (
              <tr key={entry.caseId}>
                <td className="mono small">{entry.fecha || "—"}</td>
                <td className="small">
                  <Link href={`/cases/${entry.caseId}`}>{entry.caseId.replace("case_", "")}</Link>
                  <div className="muted" style={{ fontSize: 12 }}>
                    {entry.headline.slice(0, 90)}
                  </div>
                  <div className="muted" style={{ fontSize: 12 }}>
                    {label(BRANCH, entry.branch)}
                  </div>
                </td>
                <td>
                  <OutcomeBadge outcome={entry.outcome} />
                </td>
                <td className="small">
                  {entry.frase}
                  <div className="muted" style={{ fontSize: 12 }}>
                    {entry.doctrine}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="section">
        <h2>Qué argumentos se usaron y cómo les fue</h2>
        <p className="small muted">
          Agregado de los argumentos de estos casos. Sirve para priorizar líneas de defensa; es una
          asociación, no una garantía.
        </p>
        {argumentos.length === 0 ? (
          <p className="small muted">Sin argumentos registrados.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <SortTh
                  path={pathTema}
                  sortKey="arg-tipo"
                  current={sortKey}
                  dir={dir}
                  label="Tipo de argumento"
                  base={baseOrden}
                />
                <SortTh
                  path={pathTema}
                  sortKey="arg-acept"
                  current={sortKey}
                  dir={dir}
                  label="Aceptados"
                  base={baseOrden}
                />
                <SortTh
                  path={pathTema}
                  sortKey="arg-rech"
                  current={sortKey}
                  dir={dir}
                  label="Rechazados"
                  base={baseOrden}
                />
                <SortTh
                  path={pathTema}
                  sortKey="arg-parc"
                  current={sortKey}
                  dir={dir}
                  label="Parciales"
                  base={baseOrden}
                />
                <SortTh
                  path={pathTema}
                  sortKey="arg-sin"
                  current={sortKey}
                  dir={dir}
                  label="Sin analizar"
                  base={baseOrden}
                />
                <SortTh
                  path={pathTema}
                  sortKey="arg-total"
                  current={sortKey}
                  dir={dir}
                  label="Total"
                  base={baseOrden}
                />
              </tr>
            </thead>
            <tbody>
              {argumentosOrden.map((argumento) => (
                <tr key={argumento.tipo}>
                  <td className="small">{label(ARG_TYPE, argumento.tipo)}</td>
                  <td>
                    <span className="badge ok">{argumento.aceptados}</span>
                  </td>
                  <td>
                    <span className="badge ko">{argumento.rechazados}</span>
                  </td>
                  <td className="small">{argumento.parciales}</td>
                  <td className="small">{argumento.sinAnalizar}</td>
                  <td className="small">{argumento.total}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="small muted">
          Nota: el desglose por resultado usa el campo <code>outcome</code> de cada argumento (
          {label(ARG_OUTCOME, "ACEPTADO")} / {label(ARG_OUTCOME, "RECHAZADO")}).
        </p>
      </div>

      <div className="section">
        <h2>Leyes citadas en estos casos</h2>
        {leyes.length === 0 ? (
          <p className="small muted">Sin leyes verificadas.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <SortTh
                  path={pathTema}
                  sortKey="ley-norma"
                  current={sortKey}
                  dir={dir}
                  label="Norma"
                  base={baseOrden}
                />
                <SortTh
                  path={pathTema}
                  sortKey="ley-boe"
                  current={sortKey}
                  dir={dir}
                  label="BOE"
                  base={baseOrden}
                />
                <SortTh
                  path={pathTema}
                  sortKey="ley-citas"
                  current={sortKey}
                  dir={dir}
                  label="Citas"
                  base={baseOrden}
                />
              </tr>
            </thead>
            <tbody>
              {leyesOrden.map((ley) => (
                <tr key={`${ley.norma}-${ley.boe_id ?? ""}`}>
                  <td className="small">{ley.norma}</td>
                  <td className="mono small">
                    {ley.boe_id ? <Link href={`/laws/${ley.boe_id}`}>{ley.boe_id}</Link> : "—"}
                  </td>
                  <td>{ley.veces}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {frasesTema.length > 0 && (
        <div className="section">
          <h2>Frases del tema (y cómo acabaron)</h2>
          <p className="small muted">
            Frases parecidas dentro de <em>este tema</em> con ≥2 casos del tema y mayoría de
            resultado (≥70%). Misma lógica que en Patrones, pero solo con estos casos.
          </p>
          <ul className="small">
            {frasesTema.map((grupo) => (
              <li key={grupo.ejemplo} style={{ marginBottom: 6 }}>
                «{grupo.ejemplo}»{" "}
                <span className={`badge ${grupo.homogenea >= 90 ? "ok" : "warn"}`}>
                  {grupo.homogenea}% igual
                </span>{" "}
                {Object.entries(grupo.distribucion).map(([outcome, cantidad]) => (
                  <span
                    key={outcome}
                    className={`badge ${outcome === "ESTIMED" ? "ok" : outcome === "DISMISSED" ? "ko" : "warn"}`}
                    style={{ marginRight: 4 }}
                  >
                    {label(OUTCOME, outcome)} {cantidad}
                  </span>
                ))}
                {grupo.casos.slice(0, 4).map((caso) => (
                  <Link
                    key={caso.caseId}
                    href={`/cases/${caso.caseId}`}
                    style={{ marginRight: 6 }}
                    title={caso.headline}
                  >
                    {caso.caseId.replace("case_", "")}
                  </Link>
                ))}
              </li>
            ))}
          </ul>
        </div>
      )}

      <p className="small muted">
        Ficha generada automáticamente a partir de tu corpus. Los análisis de IA asociados están
        pendientes de validación profesional.
      </p>
    </article>
  );
}
