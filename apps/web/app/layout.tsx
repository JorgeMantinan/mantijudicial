import type { Metadata } from "next";
import Link from "next/link";
import { cookies, headers } from "next/headers";
import { after } from "next/server";
import { canViewCase, defaultOrgId, getActor } from "@/lib/auth";
import { getReviewStats, warmSearchIndex } from "@/lib/dataset";
import { cargarHistorial, registrarPagina } from "@/lib/timings";
import { NavLinks } from "@/components/nav-links";
import { Shortcuts } from "@/components/shortcuts";
import paquete from "../package.json";
import { BackToTop } from "@/components/back-to-top";
import { TituloRuta } from "@/components/titulo-ruta";
import { DensityToggle } from "@/components/density-toggle";
import { ThemeToggle } from "@/components/theme-toggle";
import { LogoutButton } from "./logout-button";
import "./globals.css";

export const metadata: Metadata = {
  title: "MantiJudicial",
  description: "Análisis de jurisprudencia, legislación BOE y patrones de resultado",
};

const NAV: Array<{ href: string; label: string }> = [
  { href: "/", label: "Resumen" },
  { href: "/cases", label: "Casos" },
  { href: "/clientes", label: "Clientes" },
  { href: "/review", label: "Revisión" },
  { href: "/alertas", label: "Alertas" },
  { href: "/evolucion", label: "Evolución" },
  { href: "/search", label: "Búsqueda" },
  { href: "/laws", label: "Legislación" },
  { href: "/patterns", label: "Patrones" },
  { href: "/informes", label: "Informes" },
  { href: "/plazos", label: "Plazos" },
  { href: "/eval", label: "Calidad" },
  { href: "/ayuda", label: "Ayuda" },
];

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const inicio = performance.now();
  // Antes de renderizar los hijos: /eval lee el histórico durante SU render y
  // la primera petición tras un reinicio tiene que verlo cargado (si no, esa
  // petición enseñaba la tabla vacía).
  await cargarHistorial();
  // Calentamiento del índice de búsqueda en la MISMA instancia de módulo que
  // las páginas: si se dejaba en instrumentation.ts (bundle aparte), el
  // calentamiento no servía y el índice se construía dos veces.
  warmSearchIndex();
  const cuerpo = await Promise.resolve(children);
  const store = await cookies();
  const cabeceras = await headers();
  const nonce = cabeceras.get("x-nonce") ?? undefined;
  const ruta = cabeceras.get("x-ruta") ?? "(desconocida)";
  const authenticated = Boolean(store.get("mj_session")?.value);
  const actor = authenticated ? await getActor() : null;
  const orgId = actor ? await defaultOrgId() : null;
  const pending = actor
    ? (await getReviewStats()).pending.filter((item) =>
        canViewCase(actor, item.id, orgId, []),
      ).length
    : 0;
  const items = NAV.filter(
    (item) => item.href !== "/eval" || actor?.role === "ORG_ADMIN",
  ).map((item) =>
    item.href === "/review" && pending > 0 ? { ...item, badge: pending } : item,
  );
  if (actor?.role === "ORG_ADMIN") items.push({ href: "/users", label: "Usuarios" });
  // Se cierra cuando la respuesta ya está enviada: el tiempo recoge la
  // página completa (datos + render), no solo este preámbulo del layout.
  // El histórico se carga arriba (y no en instrumentation.ts) porque ese
  // archivo corre en otra instancia de módulo: cargarlo en el bundle de las
  // páginas es lo que permite persistirlo en data/rendimiento.json.
  after(() => registrarPagina(performance.now() - inicio, ruta));

  return (
    <html lang="es">
      <body>
        <script
          nonce={nonce}
          dangerouslySetInnerHTML={{
            __html:
              "(function(){try{var t=localStorage.getItem('mj-tema');var claro=window.matchMedia&&window.matchMedia('(prefers-color-scheme: light)').matches;if(t==='light'||(!t&&claro)){document.documentElement.setAttribute('data-theme','light');}if(localStorage.getItem('mj-densidad')==='compacta'){document.documentElement.setAttribute('data-densidad','compacta');}}catch(e){}})();",
          }}
        />
        <a href="#contenido" className="skip-link no-print">
          Saltar al contenido
        </a>
        <header className="top">
          <div className="wrap">
            <div className="brand">
              Manti<span>Judicial</span>
            </div>
            <div className="acciones-cabecera">
              <form
                action="/search"
                method="get"
                style={{ display: "flex", gap: 6, alignItems: "center" }}
                role="search"
              >
                <input
                  name="q"
                  placeholder="Buscar…"
                  aria-label="Buscar en casos, frases y artículos"
                  style={{ width: 150, fontSize: 13, padding: "5px 8px" }}
                />
              </form>
              <DensityToggle />
              <ThemeToggle />
              {authenticated ? (
                <LogoutButton />
              ) : (
                <Link href="/login" className="small">
                  Entrar
                </Link>
              )}
            </div>
          </div>
          <div className="wrap">
            <NavLinks items={items} />
          </div>
        </header>
        <main className="wrap" id="contenido">
          {cuerpo}
        </main>
        <Shortcuts />
        <BackToTop />
        <TituloRuta />
        <footer>
          <div className="wrap">
            Corpus de sentencias del Tribunal Supremo + texto consolidado del BOE. Los textos
            consolidados tienen carácter meramente informativo: para decisiones jurídicas debe
            consultarse la publicación oficial. La IA asiste al abogado; no sustituye su revisión.
            Acceso denegado por defecto: sin sesión no hay acceso a casos ni agregados.
            <br />
            <span className="small">
              <Link href="/ayuda">Ayuda</Link> · <Link href="/novedades">Novedades</Link>
              {actor?.role === "ORG_ADMIN" && (
                <>
                  {" · "}
                  <Link href="/eval">Estado y coste</Link>
                </>
              )}{" "}
              · MantiJudicial v{paquete.version}
            </span>
          </div>
        </footer>
      </body>
    </html>
  );
}
