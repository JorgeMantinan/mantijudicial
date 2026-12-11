import Link from "next/link";
import { redirect } from "next/navigation";
import { canViewCase, contextoVisibilidad } from "@/lib/auth";
import { filtrarFrasesDelTema, getGruposFrases, listCases } from "@/lib/dataset";
import { BRANCH, INSTANCE, OUTCOME, label } from "@/lib/labels";
import { OutcomeBadge } from "@/lib/ui";
import { SortTh } from "@/lib/sort-th";

export const dynamic = "force-dynamic";

/** Ficha completa de un grupo de frases: todos sus casos y cómo se resolvieron. */
export default async function FrasePage({
  searchParams,
}: {
  searchParams: Promise<{ e?: string; sort?: string; dir?: string }>;
}) {
  const { actor, orgId, grants } = await contextoVisibilidad();
  const sp = await searchParams;
  const sortBruto = sp.sort ?? "";
  const claves = ["ins-instancia", "ins-dmdte", "ins-dmddo", "ins-parcial", "cas-caso", "cas-asunto", "cas-resultado"];
  const sort = claves.includes(sortBruto) ? sortBruto : "";
  const dir = sp.dir === "desc" ? "desc" : "asc";
  const factor = dir === "desc" ? -1 : 1;
  const cmpTexto = (a: string, b: string) => a.localeCompare(b, "es") * factor;
  const cmpNumero = (a: number, b: number) => (a - b) * factor;
  const ejemplo = (sp.e ?? "").trim();
  if (!ejemplo) redirect("/patterns");

  // Los enlaces traen el ejemplo ya recortado a los casos visibles: se
  // localiza el grupo por ese texto o, si acaso, por la frase de alguno de
  // sus casos (el parámetro recibido no se pinta nunca).
  const grupos = await getGruposFrases();
  const bruto = grupos.find(
    (item) => item.ejemplo === ejemplo || item.casos.some((caso) => caso.frase === ejemplo),
  );
  if (!bruto) redirect("/patterns");

  const visibles = new Set(
    (await listCases())
      .filter((item) => canViewCase(actor, item.id, orgId, grants))
      .map((item) => item.id),
  );
  // Todo lo que se pinta (ejemplo, totales, ramas, instancias) sale recalcu-
  // lado sobre los casos visibles: los totales globales del grupo se colaban.
  const [grupo] = filtrarFrasesDelTema([bruto], visibles, 1);
  if (!grupo) redirect("/patterns");
  const casos = grupo.casos;
  // Los enlaces de orden conservan el ejemplo (es el único filtro de la
  // ficha): sin él, ordenar devolvería a /patterns.
  const baseFrase = { e: ejemplo };
  const instanciasOrden = [...grupo.instancias].sort((a, b) => {
    if (sort === "ins-instancia") return cmpTexto(a.instancia, b.instancia);
    if (sort === "ins-dmdte") return cmpNumero(a.demandante, b.demandante);
    if (sort === "ins-dmddo") return cmpNumero(a.demandado, b.demandado);
    if (sort === "ins-parcial") return cmpNumero(a.parcial, b.parcial);
    return 0;
  });
  const casosOrden = [...casos].sort((a, b) => {
    if (sort === "cas-caso") return cmpTexto(a.caseId, b.caseId);
    if (sort === "cas-asunto") return cmpTexto(a.headline, b.headline);
    if (sort === "cas-resultado") return cmpTexto(a.outcome, b.outcome);
    return 0;
  });

  return (
    <>
      <p className="small muted no-print">
        <Link href="/patterns">← Patrones</Link> · <Link href="/alertas">Alertas</Link>
      </p>

      <h1>Frase repetida entre casos</h1>
      <p className="lead">«{grupo.ejemplo}»</p>

      <p>
        <span className="badge">{grupo.origen}</span>{" "}
        <span className={`badge ${grupo.homogenea >= 90 ? "ok" : "warn"}`}>
          {grupo.homogenea}% igual
        </span>{" "}
        <span className="badge">{grupo.total} casos</span>{" "}
        {Object.entries(grupo.distribucion).map(([outcome, cantidad]) => (
          <span
            key={outcome}
            className={`badge ${outcome === "ESTIMED" ? "ok" : outcome === "DISMISSED" ? "ko" : "warn"}`}
            style={{ marginRight: 4 }}
          >
            {label(OUTCOME, outcome)} {cantidad}
          </span>
        ))}
      </p>

      <p className="small muted">
        Ramas:{" "}
        {Object.entries(grupo.ramas)
          .sort((a, b) => b[1] - a[1])
          .map(([rama, cantidad]) => `${label(BRANCH, rama)} (${cantidad})`)
          .join(" · ")}
      </p>

      {grupo.instancias.length > 0 && (
        <div className="section">
          <h2>Cómo se resolvió por instancia</h2>
          <table>
            <thead>
              <tr>
                <SortTh
                  path="/patrones/frase"
                  sortKey="ins-instancia"
                  current={sort}
                  dir={dir}
                  label="Instancia"
                  base={baseFrase}
                />
                <SortTh
                  path="/patrones/frase"
                  sortKey="ins-dmdte"
                  current={sort}
                  dir={dir}
                  label="Favor demandante"
                  base={baseFrase}
                />
                <SortTh
                  path="/patrones/frase"
                  sortKey="ins-dmddo"
                  current={sort}
                  dir={dir}
                  label="Favor demandado"
                  base={baseFrase}
                />
                <SortTh
                  path="/patrones/frase"
                  sortKey="ins-parcial"
                  current={sort}
                  dir={dir}
                  label="Parcial"
                  base={baseFrase}
                />
              </tr>
            </thead>
            <tbody>
              {instanciasOrden.map((instancia) => (
                <tr key={instancia.instancia}>
                  <td className="small">{label(INSTANCE, instancia.instancia)}</td>
                  <td>{instancia.demandante}</td>
                  <td>{instancia.demandado}</td>
                  <td>{instancia.parcial}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="section">
        <h2>Los {casos.length} casos con esta frase</h2>
        <table>
          <thead>
            <tr>
              <SortTh
                path="/patrones/frase"
                sortKey="cas-caso"
                current={sort}
                dir={dir}
                label="Caso"
                base={baseFrase}
                style={{ width: 90 }}
              />
              <SortTh
                path="/patrones/frase"
                sortKey="cas-asunto"
                current={sort}
                dir={dir}
                label="Asunto"
                base={baseFrase}
              />
              <SortTh
                path="/patrones/frase"
                sortKey="cas-resultado"
                current={sort}
                dir={dir}
                label="Resultado"
                base={baseFrase}
                style={{ width: 150 }}
              />
            </tr>
          </thead>
          <tbody>
            {casosOrden.map((caso) => (
              <tr key={caso.caseId}>
                <td className="mono small">
                  <Link href={`/cases/${caso.caseId}`}>{caso.caseId.replace("case_", "")}</Link>
                </td>
                <td className="small">{caso.headline}</td>
                <td>
                  <OutcomeBadge outcome={caso.outcome} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="small muted">
        Cada caso muestra su resultado en casación; el desglose por instancia es el conjunto de los
        {grupo.total} casos. Asociación observada, no predicción.
      </p>
    </>
  );
}
