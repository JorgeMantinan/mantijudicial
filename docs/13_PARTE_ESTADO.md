# Parte de estado — 2026-09-30

Para **arrancar una sesión nueva barata**: léete esto + `AGENTS.md` y sigue con
la lista de pendientes. No hace falta releer el historial.

## Sprint de frases candidatas — CERRADO (2026-11-21) · ampliado (2026-12-10)

- **Frases**: 80/80 casos con `structured/frases_candidatas.json` → **607
  frases** verbatim (474 ALTA, 133 MEDIA; 324 CRITERIO, 158 DOCTRINA, 111
  RAZONAMIENTO, 14 DECISION), rubric `frases-v1`, proveedor `opencode`,
  **coste 0** (ventana autorizada: 2026-11-20/21; ampliación del dueño
  2026-12-10).
- **Ampliación 2026-12-10 (L17)**: re-análisis de los 4 casos con menos
  candidatas (`case_000021`, `case_000022`, `case_000024`, `case_000054`)
  → **+15 frases (592 → 607)**; normalizados los cortes de línea del PDF
  que quedaron incrustados en el campo `texto` de `case_000022` (8 frases);
  validador 0 errores y 0 avisos verbatim.
- **Entregable para letrados**: `docs/sprint/INFORME_FRASES.md` —
  regenerado el 2026-12-10 desde los JSON y agrupado por **outcome real**
  (antes todo salía como `SIN_OUTCOME`): DISMISSED 314 · ESTIMED 254 ·
  PARTIALLY_ESTIMATED 39, con rama y `fuente` por frase.
- **Evaluación (2026-12-10, commit `7d0e90f`)**: la denominación larga de
  la LGDCU y `TRLGDCU` cuentan ya como cita comprobable → siglas
  **973/974 → 987/987 (100 %)**, sin ausentes y sin «solo en el PDF»;
  procedencia por proveedor+modelo+prompt+fecha **80/80** (con tokens
  reportados 1/80: el proveedor `opencode` no los publica). Golden 355/355
  y cruce 79/79 intactos.
- **Golden set**: **79/79 confirmadas** (20 verificadas en profundidad el
  2026-11-20 con cita del dispositivo; `case_000032` el 2026-12-16: sus
  únicos expect son citas, verificadas 4/4 — el outcome de casación sigue
  indeterminado y por eso no se le añadió). `docs/sprint/GOLDEN_SET.md`.
- **Validación**: script propio (`scripts/sprint/validar-frases.mjs`) →
  0 errores de esquema, 0 avisos de verbatim sobre **607 frases** (19 falsos
  positivos por andamiaje del extractor resueltos; 3 correcciones reales:
  000003, 000010, 000061). `pnpm patterns` refrescado (`cases/patterns.json`,
  79 casos).
- **Política de coste vigente**: la ventana de sprint terminó → raza la
  regla del 2026-09-30: **NO gastar IA de pago (con `AI_API_KEY`) salvo que
  el dueño la lance**. Con `AI_API_KEY` vacía todo va por el proveedor
  `opencode` (suscripción, coste  0), que es lo que usó el re-análisis del
  2026-12-10. `case_000056` **archivado** el 2026-12-09 (duplicado de
  `case_000007`): NO reintentar.
- Trazas: `docs/sprint/DIARIO.md`, `docs/sprint/PROGRESO.md`, backups
  `cases/golden.json.bak-2026-11-20` + 20 `review.json.bak-*`, tag
  `sprint-frases-20261121`.

## Enriquecimiento v2 — CERRADO (2026-11-22)

- **79/79 casos re-enriquecidos con `enrich-v2`** (76 en tandas normales +
  3 recuperados; `000032` y `000072` acabados con `mimo-v2.6-pro` tras
  cortes repetidos del backend). `case_000056` sigue excluido.
- Cambios del prompt v2: quotes **literales del documento**, `boe_id` solo
  de una lista blanca del catálogo, y solo preceptos citados en el texto.
- Resultados (antes → después): ids inventados **377 → 0**, contradichos
  **374 → 0**, quotes MATCH **481 → 1161 (95%)** y MISMATCH **44 → 29**,
  `ARTICLE_NOT_FOUND` 23 → 10, `TEXT_MISSING` 45 → 17.
- **Golden 355/355 (100%)** tras corregir4 expect CE falsas
  (`000035/000042/000045/000065`: sufijos europeos «(CE)», «ce contrat»,
  «ceñirse» — backup `golden.json.bak-2026-11-22`) y **endurecer el
  detector CE** de `siglas.ts` (mayúsculas, guarda «(CE)» y salto de
  línea). Cruce reglas↔IA **78/78**; frases **592 intactas** (0 avisos).
- Incidencias resueltas en el camino: cortes del backend (4 rondas de
  reintentos; ~45 min por timeout), 2 reinicios de servidor sin daños,
  `moveLegacyStructured` archivaba productos de otros pasos y
  `notes.json` (corregido + restaurado), binario opencode movido a
  `@opencode/cli`, flags `review.golden` restaurados (78).
- Nota de coste: los `review.json` de v2 no reportan tokens (opencode
  suscripción) → el histórico de enrich ($0,92 / 6,86 M tokens) queda en
  este documento y en el historial git de `data`; el resto de costes
  (`vias` $0,51) sigue en `/eval`. Sin `AI_API_KEY`.
- Conocido: la IA v2 sobrecita «Constitución» en ~26 casos (flagados en
  el cross-check, 97,1%) — candidato a prompt v2.1 si interesa.
- **Ampliación v2.1 (2026-11-22)**: reglas añadidas (solo citar CE con
  cita formal; «article» con número si consta en el documento) y
  re-enriquecimiento **80/80 en3 rondas** con auto-reintentos. Resultado:
  siglas en PDF **97,1% → 100% (948/948)** — ruido CE eliminado —,
  golden **355/355**, cruce **79/79** (`case_000056` por fin enriquecido
  OK y concordante), inventados/contradichos **0**, frases **592
  intactas**, flags **78/78**.
- **Fase A — artefactos derivados (2026-11-23)**: `vias`, `compare` y
  `escrito` regenerados **80/80** sobre v2.1 con `tanda-force.mjs`
  (pool6, retries=1, rondas de auto-sanación; supervivió a un reinicio
  de servidor y a ventanas malas del backend). El corpus queda íntegro y
  coherente en una sola versión de prompt: enrich-v2.1 + frases + golden
  + vias/compare/escrito.
- **Fase X — escritos en3 tipos (2026-11-24)**: `15_escrito.ts` escribe
  `escrito_<tipo>.json/.txt` para tipos no-default (RECURSO sigue en
  `escrito.json`). Generados **ALEGACIONES 80/80 y OPOSICION 80/80**
  (160 borradores ≈6-7 M tokens). Pendiente futuro: selector de tipos en
  la web.

## Estado del proyecto

- Todo verde: `pnpm typecheck` (solo `pipeline/`), `pnpm --dir apps/web exec
  tsc --noEmit` (ya con `noUnusedLocals`), `pnpm test` (368 tests),
  `pnpm --dir apps/web exec next build` y `powershell -File scripts\smoke.ps1`
  (32 comprobaciones: rutas, CSV y aislamiento con carlos).
- `main` al día en GitHub. Ramas: `main` = solo código · `data` = corpus +
  identidad sin sesiones (se refresca con `scripts/push-data.ps1`).
- **CI**: `.github/workflows/ci.yml` (push/PR a `main`): `pnpm typecheck` +
  `tsc` de `apps/web` + `pnpm test` + **`next build` con corpus de juguete**
  (`scripts/crear-corpus-juguete.mjs` en un temporal y `MANTIJUDICIAL_ROOT`
  apuntando allí: el runner limpio no tiene `cases/`).
- **Sin despliegue**: Render preparado (`render.yaml` + bootstrap) sin contratar;
  proyecto de Vercel borrado. Todo corre en local (`pnpm web`).
- Copias: `scripts/backup.ps1` (retención) y `restore.ps1` (verificado).

## Política de coste (importante)

- **Regla del dueño (2026-09-30, hasta nuevo aviso): NO se gasta IA de pago
  salvo que él la lance desde la aplicación web.** Es decir:
  - Prohibido para el agente: `pnpm enrich|vias|compare|escrito` ni nada que
    llame a `opencode run`; ningún análisis de documentos por iniciativa propia.
  - Permitido: lo que **el usuario pulsa en la web** (subir caso, reanalizar,
    comparar…), que es su dinero y su decisión.
  - La conversación del agente se mantiene barata: respuestas cortas, comandos
    agrupados, sin releer ficheros sin necesidad.
- **Render y Supabase: no tocar hasta su aviso explícito.** Olvidado por ahora.
- Coste histórico ≈ **$0,90** (76 casos enriquecidos); a la vista en
  `/eval → Coste en vivo`.

## Cómo trabajamos

Lotes de 3 ideas → código → `tsc` web + `test` + `next build` → `smoke.ps1` →
`git commit` + `push` (solo GitHub) → resumen en castellano y "sigue".

## Calidad y deuda técnica (2026-10-07, local, sin despliegue)

- **Tests**: +28 en las 7 libs de `pipeline/lib` que no tenían (`boe_api`,
  `schema`, `signals`, `siglas`, `prompt`, `paths`, `enrich_schema`) → **368**
  en total (2026-12-10). Ninguna se omitió: `boe_api` se prueba con `fetch`
  falso (sin red) y `paths`/`signals` con un corpus temporal vía
  `MANTIJUDICIAL_ROOT`.
- **Locales sin uso borrados**: 23 marcados por `tsc --noUnusedLocals` (13
  `orgId` de `defaultOrgId()` en rutas de `app/api/*`, comprobados uno a uno:
  la llamada no se usaba en ninguna), más `ArgRow`/`rows` de `/patterns` que
  quedaron huérfanos. `apps/web/tsconfig.json` activa ya `noUnusedLocals`.
- **`docs/11` §1.4**: ya no es "8 casos 100 % CONTRACTUAL"; distribución real
  recalculada (script tsx temporal sobre `cases/*/structured/classification.json`):
  de 79 enriquecidos, CONTRACTUAL 22 (27,8 %), CIVIL_LIABILITY 18,
  CONSUMER_ABUSIVE_CLAUSES 17, LEASE_PROPERTY 9, PROPERTY_COMMUNITY 6,
  COMMERCIAL 5, OTHER 1, PROCEDURAL 1 (FAMILY y SUCCESSIONS, 0).
- **`docs/12` checklist**: marcados los 5 ímites verificables en local (repo
  privado vía `gh`, `data/` fuera de `main` y sin sesiones en la rama `data`,
  cookie `secure` en producción, aviso de IA en el pie de `layout.tsx` y BOE
  "meramente informativo"). Siguen abiertos: HTTPS/backup de Render (sin
  desplegar) y RGPD. MFA: **activado y verificado** el 2026-12-09 (los
  usuarios demo aún no lo tienen).

## Tanda 2026-12-11 — UI, métricas y CI

- **Tablas ordenables**: `SortTh` (ahora con `style` opcional) en la portada,
  `/patterns` (4), `/plazos`, `/eval` (2), `/informes` (5), `/temas/[topic]`
  (3), `/temas/comparar`, `/clientes/[nombre]`, `/patrones/frase` (2) y 9
  tablas de la ficha del caso. Los enlaces conservan el filtro activo:
  `tipo` del escrito, `e` de la frase, `a`/`b` de los temas, el rango de
  fechas del informe y el formulario de plazos.
- **Bug de parámetros percent-encoded**: Next entrega los segmentos de ruta sin
  descifrar, así que `/temas/<tema con espacios>` y `/clientes/<nombre con
  espacios>` redirigían (10 de los 34 temas del corpus tienen espacios).
  Solución en `apps/web/lib/ruta.ts` (`candidatosParam`/`descifrarParam`, con
  guarda para `%` literal) + 5 tests.
- **Frases candidatas en la búsqueda**: nuevo tipo `frase` en el índice BM25
  (607 frases) con su filtro en `/search` y en el CLI `pnpm search`.
- **Métricas de tiempo por página** en `/eval`: `after()` en el layout raíz +
  cabecera `x-ruta` que pone el proxy; agregado por ruta (peticiones, media,
  p95, máx) con los ids agrupados por patrón (`lib/timings.ts` + 5 tests).
  **Histórico persistido** en `data/rendimiento.json` (fuera de git): se carga
  en el layout *antes* de renderizar los hijos (si no, la primera petición
  tras un reinicio enseñaba la tabla vacía) y se escribe diferido cada 30 s
  con tope de 10.000 mediciones (ampliado el 2026-12-12). Ojo: `instrumentation.ts` corre en otra
  instancia de módulo que el bundle de las páginas, allí no sirve.
- **Dossier con el tipo de escrito activo**: `?tipo=` igual que la ficha, con
  selector que conserva la versión interna (`interno=1`) y el tipo pintado en
  el título de las comprobaciones.
- **CI reparado** (roto desde al menos el 2026-11-23): pnpm flotante `11`
  instalaba 11.29 (exige Node ≥ 22.13) sobre Node 20 → `node:sqlite`
  inexistente y el setup reventaba en 15 s. Fijado **pnpm 11.8 + Node 24**
  y acciones a `checkout@v7`, `setup-node@v7`, `pnpm/action-setup@v6` →
  primera run verde el 2026-12-11.
- Cifras: siglas **987/987 (100 %)**, procedencia **80/80**, golden
  **355/355**, cruce **79/79**, frases **607**, tests **354**.

## Tanda 2026-12-12 — export DOCX, MFA y rendimiento

- **Export DOCX sin dependencias** del borrador: enlace «Descargar el
  borrador en .docx» en la ficha → `/api/export/escrito?case=…&tipo=…`
  (RECURSO / ALEGACIONES / OPOSICION, con permiso por caso y 401 sin
  sesión). El empaquetado es un **ZIP propio** con entradas almacenadas y
  `zlib.crc32` (`pipeline/lib/docx.ts`): tres partes obligatorias, XML
  escapado, títulos de sección en negrita, A4 con márgenes de 2,54 cm.
  Validado con `Expand-Archive` de Windows y con **8 tests** (lector de ZIP,
  CRC de cada entrada, XML bien formado).
- **`pnpm mfa`**: código TOTP de admin en un comando (espera ventana fresca;
  caduca 30 s y solo sirve una vez). `scripts/totp-code.mjs` reescrito y
  ahora se calla si se le pasa el secreto explícito (salida limpia del smoke).
- **Rendimiento de la búsqueda**: el índice BM25 se construía de golpe sobre
  ~82 MB de artículos → **1,4 s de bloqueo** por reconstrucción (1 de cada
  60 peticiones se paraba). Ahora `buildIndexPorLotes()` (bloqueo máximo
  **105 ms**, medido con un watchdog de event loop), TTL **30 s → 10 min** y
  una línea de log por rebuild. Peor caso (arranque en frío): mediana 8 ms,
  p95 13 ms, máximo **679 ms** (era 1.439).
- **Higiene de sesiones**: 81 → 9 (poda de las de más de 24 h; copia previa
  `mantijudicial-20261212-145215.zip`). Smoke completo **32/32**.
- **Ampliación del 12-12**: el **.docx también se descarga desde el dossier**
  (con el tipo activo), el **histórico de rendimiento sube a 10.000
  mediciones** y los **3 pares de duplicados quedan confirmados** (mismo
  ECLI/ROJ/fecha; texto idéntico en `010/012` y `011/057`, y en `033/041`
  solo16 caracteres distintos por corte de línea → mismo documento).
- Cifras: **368 tests**, golden 355/355, cruce 79/79, frases 607.

## Pendientes / ideas no hechas

- [x] MFA del administrador: **activado y verificado** el 2026-12-09
  (login extremo a extremo con TOTP en el smoke; guía en `/users`).
- [ ] Supabase (identidad SQL) y embeddings: sin cupo/proveedor → ver `docs/11`.
- [ ] Despliegue en Render cuando decidas pagar el plan con disco (`docs/12`).
- [ ] Ideas descartadas por ahora: split más fino de `dataset.ts` (ya
  partido en `dataset-estado.ts`).
- [x] Hechos el 2026-12-11: **comparar dos temas**, **tablas ordenables**
  (portada, `/patterns`, `/plazos`, `/eval`, `/informes`, `/temas/[topic]`,
  `/temas/comparar`, `/clientes/[nombre]`, `/patrones/frase` y la ficha del
  caso) y **métricas de tiempo por página** en `/eval` (`after()` en el layout
  + cabecera `x-ruta` que pone el proxy, con los ids agrupados por patrón).
- [x] Hechos el 2026-12-12: **export DOCX sin dependencias** del borrador
  (`/api/export/escrito` → `pipeline/lib/docx.ts`, ZIP propio con
  `zlib.crc32`), **`pnpm mfa`** para el código TOTP local, índice de
  búsqueda construido **por lotes** (bloqueo del event loop 1,4 s → 105 ms)
  con TTL de 10 min, y **poda de sesiones** (81 → 9).
- [x] Hechos el 2026-12-12 (continuación): **.docx también desde el
  dossier**, **histórico a 10.000 mediciones** y **duplicados archivados**
  (`010/012`, `011/057`, `033/041` → se queda el de id menor; misma
  ECLI/ROJ/fecha, texto idéntico en dos y con 16 caracteres de diferencia
  por corte de línea en el tercero). De paso quedó arreglada una
  **incoherencia previa del archivado**: antes solo salía de `/cases` y del
  CSV y los agregados lo seguían contando; ahora `listCases()` los excluye
  **por defecto** (portada, informes, patrones, evolución, alertas y
  búsqueda), `getDuplicados` no los suma y el CLI de patrones los salta.
  Corpus: **80 directorios, 76 visibles** · umbral del smoke 80 → 77 ·
  `pnpm patterns` regenerado (`cases_analyzed: 76`) · **368 tests**.
- [x] `case_000032` en el golden set: **confirmado el 2026-12-16**. Su
  entrada solo exige citas BOE (`must_cite_boe_ids`, 4/4 verificadas en el
  texto); no lleva `cassation_outcome` porque el fallo no resolvió la
  casación («no entráramos a resolver los recursos de casación»,
  SÉPTIMO.1) y el protocolo lo prohibiría. Flag `review.golden`
  sincronizado; `pnpm eval` → 79/79 confirmadas y 355/355 campos.
- [x] **Plan de migración a la nube** (opción 2): `docs/14_MIGRACION_AWS.md`
  — por qué Amplify no puede ejecutar la app tal cual (4 bloqueos con los
  límites oficiales), comparativa Amplify/VM/local/Render, diseño por
  bloques (córpus→S3, identidad→Postgres, trabajos→cola, subidas→URL
  firmada), esfuerzo 9-12 días, hitos y criterios de aceptación.
- [x] **Demo para enseñar sin exponer nada** (2026-12-13):
  `scripts/crear-corpus-demo.mjs` + `scripts/demo.ps1` → corpus **sintético**
  de12 casos (`case_900001`…`case_900012`, rango que no colisiona con el real)
  con identidad propia (`admin@demo.test`/`demo-admin-2026`), normas por
  *junction* al BOE y túnel opcional. Verificado **12/12**, incluida la
  comprobación de fugas: ni un `case_0000xx` real ni un usuario real en
  pantalla. Documentado en `docs/12_DESPLIEGUE.md` («Demo para enseñar»).
- [x] **Documentación de usuario al día** (2026-12-14): `/ayuda` con las
  secciones «Buscar y analizar» (búsqueda con frases candidatas, tablas
  ordenables) y el borrador en `.docx` en «Exportar e imprimir» + acceso
  remoto en «Permisos y seguridad»; `README.md` con las características
  nuevas, los scripts locales (`pnpm mfa`, túnel, demo) y los requisitos
  reales (Node ≥22, pnpm fijado).
- [x] **Informe comparativo en `.docx`** (2026-12-14): nueva ruta
  `/api/export/comparacion?a=…&b=…` con el mismo empaquetado sin
  dependencias (`pipeline/lib/docx.ts`) y enlace en la pantalla de
  comparación. Permisos: sesión + **VISUALIZAR los DOS casos** (401 / 400 /
  403 comprobados), 13 comprobaciones en vivo y 4 tests (372 en total).
- [x] **Histórico de rendimiento por ruta** (2026-12-16, commit `1c427d1`):
  `apps/web/lib/timings.ts` agrega por ruta (`n`, suma, máx y últimas 300
  muestras → p95) en vez de guardar mediciones crudas, así el histórico ya
  no da la vuelta ni pierde lo antiguo; migración automática desde el
  formato antiguo (`mediciones: []`), 200 → 24 rutas y `data/rendimiento.json`
  de 3,7 KB. `/eval` muestra el total acumulado. Verificado en vivo
  (persiste tras reinicio), smoke TODO OK, 373 tests, CI verde.

## Mapa rápido

- Navegación: Resumen · Casos · Revisión · Alertas · Informes | Evolución ·
  Búsqueda · Legislación · Patrones | Plazos · Evaluación · Ayuda · Usuarios.
- Extras enlazados desde la portada: `/temas/[tema]`, `/resumen`,
  `/novedades`, `/informes` (A vs B), dossier y comparación por ficha.
- Credenciales demo y trampas de Windows: en `AGENTS.md`.


## Ampliaciones posteriores (mismo día)

- Login con descripción de la plataforma; buscador permanente en la cabecera;
  tema claro/oscuro con persistencia; chips de filtros en `/cases`; base de
  accesibilidad (skip-link, foco visible, títulos de pestaña por ruta).
- CSV de prácticamente todo: casos, informe (con filtros), temas, alertas y
  `/eval` (99 métricas).
- `/temas/comparar` (dos temas lado a lado), `/resumen` imprimible,
  "PDFs con problemas" en `/alertas` (con explicación de cómo reanalizarlos),
  actividad del caso en su ficha, sumario del dossier y guía paso a paso del
  MFA en `/users`.
- `/evolucion` con filtros de rama/resultado y orden en sus dos tablas;
  `/review` con progreso por rama, tablas ordenables y **aislamiento corregido**
  (filtra con `canViewCase`); `/informes` con filtros de rama/resultado y
  orden en temas/matriz/normas; menú rediseñado en dos filas con píldoras.
- `dataset.ts` partido en `dataset.ts` + `dataset-estado.ts` (mismos imports).
- 404 en castellano, botones "copiar" (artículo, enlace de caso, conclusión),
  páginas imprimibles completas (ficha, dossier, comparación, alertas,
  informes, resumen, temas, evolución, revisión, patrones, calidad, norma).

## Patrones de frases (sección de /patterns)

- Fuente: hechos (`facts`), fundamentos (`holdings`) y **alegaciones de las
  partes** (`arguments`), separados en **tres tablas** (Frases de: Hechos /
  Fundamentos / Alegaciones).
- Filtros: mínimo 5 tokens significativos; vocabulario de cajón fuera por
  prefijo (`desestim*`, `cost*`, `deposit*`, `formul*`, `oposicion*`,
  `confirm*`, `revoc*`, `casacion*`, `condena*`, `apelacion*`); solape de
  tokens ≥ 0,5; mínimo 3 casos; **homogeneidad ≥ 70 %** con badge "% igual"
  (ordenados por homogeneidad).

## Uso de IA autorizado (2026-09-30)

- **Autorizado y ejecutado**: enriquecer los 4 casos que faltaban a 0,012 $
  el caso. Resultado: **79/80 enriquecidos** (PDFs stale = 0).
  - `case_000012` OK ($0,0070) · `case_000041` OK ($0,0084) ·
    `case_000057` OK ($0,0174, hubo 1 reintento).
  - `case_000056`: **dejado tal cual por decisión suya (2026-09-30)** — el
    modelo devuelve JSON inválido de forma repetida y se considera "corrupto".
    **NO reintentar nunca** sin permiso nuevo. Ya se gastaron ≈ $0,03 en
    intentos fallidos.
- Gasto total de esta tanda: ≈ **$0,06** (presupuesto teórico $0,048).

## A final de mes (instrucción suya, 2026-09-30)

Cuando **él lo pida expresamente**, gastar los tokens restantes del mes en lo
más útil, por este orden (y siempre avisando antes del coste estimado):

1. Comparaciones (`compare`) de los casos más citados/descargados ≈ $0,003 c/u.
2. Vías de actuación para los casos sin `vias.json` ≈ $0,003 c/u.
3. Nada de re-enriquecer lo ya OK salvo que cambie el PDF.
4. `case_000056` queda fuera (descartado como corrupto).

**Hasta su "ahora sí": no gastar nada.**

## Tandas de cierre (posteriores, sin IA de pago)

- **Patrones de frases**: 5 orígenes (hechos, fundamentos, alegaciones,
  pretensiones, cronología), columnas de instancia y ramas, umbral de
  homogeneidad ≥70%, vocabulario de cajón fuera por prefijo, ficha drill-down
  (`/patrones/frase`), CSV y "ya lo he visto" en alertas.
- **Clientes/encargos**: alta en la ficha, filtro y chips en `/cases`, columna
  en el CSV, panel `/clientes` (ordenable) con ficha de cliente
  (`/clientes/[nombre]`), CSV del panel y enlace desde portada/ayuda.
- **Informes**: frases del periodo (matriz con n estimados/desestimados por
  periodo), incorporadas al corpus por fecha de análisis, alertas del periodo.
- **Alertas**: histórico diario (`data/alertas_historial.json`, 180 días) y
  "casos nuevos que encajan con tus búsquedas guardadas".
- **Vistas guardadas** en `/cases` (`data/vistas_guardadas.json`).
- Navegación con píldoras y pestaña activa; 404 en castellano; todo lo
  imprimible con botón; `AGENTS.md` al día.

Verificación de esta etapa: `pnpm typecheck` (pipeline) + `tsc` de `apps/web` +
291 tests + `next build` + `scripts/smoke.ps1` (32 comprobaciones).

## Auditoría de ciberseguridad y calidad (2026-09-30/10-01)

Hecha con dos revisores en paralelo (seguridad y rendimiento/código) y
aplicada por tandas. Commits: `0f87ebb`, `2f95a16`, `d6b05fe`, `7136ffb`,
`e87bfa6`, `6c5d960`.

**Corregido (seguridad):**
- Rate limiting en login (5/15 min por IP+correo) y MFA (10/15 min); el 429
  solo corta si el intento falla → quien tiene la clave correcta nunca queda
  bloqueado.
- `/api/users`: `firmId` restringido a tus despachos (antes un admin podía
  crear usuarios en otro despacho) y listados filtrados.
- IDOR: `/api/archivar`, `/api/clientes` y `DELETE /api/notes` exigen permiso
  sobre el caso.
- Cross-tenant: `/temas/comparar`, `/clientes` (+CSV), `/eval` (+CSV),
  `/api/jobs` y `GET /api/ingest` filtran con `canViewCase`; `/users` solo
  muestra la auditoría de tus despachos; cabecera de revisión solo con actor
  real.
- CSV: neutralización de fórmulas (`=`, `+`, `-`, `@`) en las 8 exportaciones.
- Cabeceras: X-Frame-Options DENY, nosniff, Referrer-Policy, Permissions-
  Policy, HSTS y **CSP con nonce por petición** en `proxy.ts` (sin
  `unsafe-inline` en `script-src`).
- `docs/12` sin credenciales de demo (rotar al desplegar).

**Propiedad de despacho (tu regla):**
- `data/casos_org.json`: cada caso guarda la firma que lo subió;
  `canViewCase` resuelve el dueño real (síncrono, caché 5 s). Sin registro,
  comportamiento heredado (corpus antiguo = primer despacho).
- Estados por despacho en `data/org/<firmId>/`: busquedas, vistas guardadas y
  patrones vistos (probado: admin y carlos no se pisan).

**Rendimiento:** caché en `getLaw` (evita reparsear 3,5-6,5 MB por
referencia) y en `computePatterns` (evita 640 lecturas/render).

**Limpieza:** `CompareReport` importado de `@pipeline/compare`; miga de pan
real de `/laws` (antes O(n²) y nunca visible).

**Pendientes de la auditoría (no urgentes):**
1. ~~Centralizar `csv()`~~ ✅ hecho: `lib/csv.ts` y las 8 rutas lo importan.
2. ~~Avisos en `readJson`~~ ✅ hecho: `console.warn` salvo `ENOENT`.
3. ~~Cadena de hash en `audit.log`~~ ✅ hecho: `sha256(previo+contenido)` por
   entrada y badge "integridad OK (N)" en `/users`.
4. ~~Caché de `getInforme`~~ ✅ hecho: lecturas crudas con `memoClave`
   (60 s); /informes pasó de 1136 ms a 74 ms.
5. ~~Limpieza fina~~ ✅ hecho: `fechaEs`/`cortar` únicos en
   `lib/texto.ts` (migrados 3 + 5 usos con script) y `PAPELES` en
   `labels.ts`.

**Fuera de alcance decidido:** Supabase y Render (hasta su aviso), embeddings
(proveedor no los da).
