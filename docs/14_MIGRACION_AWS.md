# Migración a la nube — plan para decidir con datos

> **Estado: 2026-12-13.** Documento de decisión (opción 2 pedida el
> 2026-12-12). **No toca AWS ni el código**: sirve para elegir entre
> Amplify / VM / seguir local. Precios y límites consultados en las páginas
> oficiales de AWS el 2026-12-13 — cámbianos, vuelve a comprobarlos antes de
> firmar nada.

## 0. Resumen ejecutivo

- **Amplify Gen3 (plan Basic, 0 $/mes) NO puede ejecutar MantiJudicial tal
  como está.** Hay **4 bloqueos** (disco, subidas, trabajos largos,
  identidad) y la migración cuesta **~9-12 días** de trabajo.
- Si el objetivo es *"acceder a la web desde fuera, gratis"*, ya está
  resuelto hoy con **`scripts/tunel.ps1`** (URL pública temporal) o
  **Tailscale** (privado): 0 $ y **0 días** de migración.
- Si el objetivo es *"que la web esté siempre arriba, en un dominio propio"*:
  **VM (EC2)** es lo que ejecuta la app tal cual; **Amplify** es lo más
  limpio pero exige la reescritura; **Render** ya está preparado en el repo
  (`render.yaml`) y es el camino de menor esfuerzo de los gestionados.

## 1. Qué exige hoy la aplicación (datos medidos en local)

| Necesidad | Dato medido | Dónde vive en el código |
|---|---|---|
| **Córpus en disco, lectura aleatoria** | `cases/` **55,7 MB / 3.001 ficheros** + `laws/` **95,3 MB / 90 ficheros** ≈ **151 MB y ~3.100 ficheros**; un PDF medio de 201 KB | `repoRoot()`, `readJson`, `section`, `getLaw` (`apps/web/lib/dataset-base.ts`) |
| **Escritura en disco** | `data/identity.json` en cada login/MFA/compartir, `audit.log` append-only, `data/*.json` (búsquedas, vistas, alertas, rendimiento), copias `backups/*.zip` (34 MB) | `IdentityStore.save`, `appendAudit`, `setCliente`, `guardarHistorial` |
| **Subidas de PDF** | hasta **30 MB** por petición (media 201 KB) | `POST /api/ingest` + límite en `proxy.ts` (`MAX_UPLOAD`) |
| **Procesos largos** | `ingest`, `enrich`, `vias`, `compare`, `escrito` duran **minutos** | `JobRegistry` (`pipeline/lib/jobs.ts`) lanzando `tsx pipeline/*.ts` |
| **IA** | proveedor `opencode` (local, suscripción) o HTTP con `AI_API_KEY` | `pipeline/lib/ai_provider.ts` |
| **Índice BM25 en memoria** | ~21.300 docs, ~100 MB de RAM, reconstrucción en lotes cada 10 min | `apps/web/lib/dataset-busqueda.ts` |
| **Sincronización del córpus** | git → repo privado `mantijudicial-data` (rama `data`) con `push-data.ps1` | `scripts/push-data.ps1` |

**Clave**: la app es un **servidor Node con disco y procesos de minutos**, no
una función que vive por petición. Cualquier plataforma serverless sin disco
persistente la rompe entera.

## 2. Los4 bloqueos en Amplify Gen3 (límites oficiales, dic 2026)

| # | Límite oficial | Impacto en MantiJudicial |
|---|---|---|
| 1 | **Disco efímero** (no hay volumen persistente; solo `/tmp` por invocación) | El córpus (151 MB) no puede vivir ahí: cada petición re-leería 1.120+ ficheros de S3 → el build del índice tardaría minutos en frío. `identity.json`, `audit.log` y las copias **se perderían** al reiniciar |
| 2 | **6 MB por petición SSR** | Las subidas de PDF (30 MB) fallan → hay que subirlas directo a S3 con URL firmada |
| 3 | **60 s de timeout por invocación** | Los trabajos de minutos (`enrich` ≈ 1 min, `vias`/`compare`/`escrito` más) no caben → servicio aparte (Lambda/ECS/worker) |
| 4 | **Paquete de cómputo 512 MB** | Meter el córpus en la imagen no cabe (151 MB + `.next` + `node_modules`) |

Extras a vigilar: **2.048 MB de RAM** por invocación (el índice BM25 son
~100 MB solo de texto indexado), **1 despliegue concurrente** en Basic, y
**Basic se pausa al agotar el cupo** (5 vCPU-h + 400 GB-h/mes, sin facturar
pero con la web caída hasta el mes siguiente).

## 3. Opciones comparadas

| | **A. Amplify Basic** | **B. VM EC2** | **C. Local + túnel/Tailscale** | **D. Render (ya preparado)** |
|---|---|---|---|---|
| Coste | **0 $/mes** (pausa al agotar) | Créditos AWS **6 meses**; luego ≈ **8-11 $/mes** (ojo: IPv4 pública 3,65 $/mes) | **0 $** | **0 $ en free tier**, luego ≈ 7 $/mes |
| Esfuerzo | **9-12 días** (reescritura) | **0-1 día** (la app corre tal cual) | **0** (hecho) | **1-2 días** (ya hay `render.yaml` + bootstrap) |
| Disco persistente | ❌ → S3 + caché | ✅ EBS | ✅ tu disco | ✅ disco5 GB |
| Trabajos largos | ❌ → servicio aparte | ✅ | ✅ | ✅ |
| Subidas 30 MB | ❌ → URL firmada | ✅ | ✅ | ✅ |
| Identidad propia | ❌ → Postgres | ✅ | ✅ | ✅ |
| Disponibilidad | ✅ gestionada | ⚠️ depende de ti | ❌ tu máquina encendida | ✅ gestionada |
| Dominio propio | ✅ | ✅ | ⚠️ (Tailscale: nombre `ts.net`) | ✅ |
| Riesgo principal | Regalar días en una plataforma que no encaja | Factura al agotarse los créditos | Un solo sitio, sin HA | Cambios de plan/free tier |

**Lectura**: C para usar hoy (hecho), D si quieres algo gestionado con
esfuerzo mínimo, B si quieres control total sin tocar código, A solo si
Amplify te convence por otras razones (ecosistema AWS) y aceptas la
reescritura.

## 4. Diseño de la migración a Amplify (si se elige A)

### 4.1 Córpus → S3 con caché local (el bloqueo gordo)

- Nueva capa `Almacenamiento` que sustituye a `repoRoot()` + `fs` en las
  lecturas: `leer(ruta)` → S3 `GetObject` con **caché LRU en `/tmp`**
  (p. ej. 512 MB) y cabecera `If-None-Match`/ETag para no re-bajar lo
  cambiado.
- `push-data.ps1` pasa a subir a **S3** (además de, o en lugar de, git).
- Por qué **no** vale meterlo en la imagen: 151 MB + `.next` + dependencias
  superan los512 MB de paquete y haría falta rebuild en cada cambio de
  córpus.
- Cálculo: el build del índice hace ~1.120 lecturas de casos +90 de normas;
  en frío con S3 ≈ 10-20 s (paralelas); en caliente, idéntico a hoy. Las
  normas (95 MB) se prefieren **cacheadas enteras** (87 ficheros) antes que
  por bloque.
- **Alternativa híbrida recomendada**: córpus **solo lectura** en S3 y
  **escrituras** (identity, auditoría, subidas, copias) en Postgres/S3 — el
  corpus de producción solo lo modifica el pipeline, que seguiría corriendo
  donde corra hoy.

### 4.2 Identidad → Postgres (el más limpio de los cuatro)

- `IdentityStore` ya está aislado tras una interfaz (`load/save`,
  `authenticate`, `checkMfa`, `setPassword`, `listFirms`, `revokeSessionsOf`,
  grants…) → nueva implementación `IdentityStorePg` con tablas
  `users`, `sessions`, `firms`, `memberships`, `grants` + `audit_log`.
- **MFA TOTP no cambia**: `pipeline/lib/totp.ts` es puro código; solo hay
  que persistir `mfa_secret` y `mfa_last_counter`.
- Migración: script de volcado desde `data/identity.json` (con copia previa
  y verificación de que `authenticate()` sigue abriendo sesión con las
  contraseñas nuevas — el hash es scrypt, se copia tal cual).
- Nota: `supabase/schema.sql` ya tenía este diseño pensado; Postgres de
  Amplify cumple el mismo papel.

### 4.3 Trabajos largos

- Cola en Postgres (`jobs` con estado `queued/running/done/failed`) + un
  **worker** aparte. Tres opciones de cómputo para el worker:
  1. **Amplify Backend (BCU)** si admite procesos largos (100 BCU-h/mes en
     Basic ≈ 200 GB-h de memoria) — verificar el límite real antes de
     comprometerse.
  2. **ECS Fargate/Lambda** por cuenta de uso (poco tráfico: unos céntimos).
  3. **Seguir en local**: el pipeline corre en tu máquina y solo se suben
     resultados (es exactamente lo que ya hace `push-data.ps1`).
- **Recomendación**: la3 para empezar (cero cambios) y la2 si algún día
  subes casos desde la web sin pasar por tu PC.

### 4.4 Subidas → URL firmada

- `POST /api/ingest` deja de recibir el binario: devuelve una **URL firmada
  de S3** (10 min) y el cliente sube directo; el pipeline descarga de S3.
- Mismo patrón ya documentado en la guía de Amplify para superar los6 MB.

### 4.5 Copias y auditoría

- `scripts/backup.ps1` → sube el zip a S3 con ciclo de vida (retención
  configurable; hoy retiene5).
- `audit.log` → tabla `audit_log` con la misma cadena de hash que hoy
  (`sha256(previo+contenido)`) para no perder la verificación de integridad.

## 5. Esfuerzo estimado (estimación propia, sin tocar nada)

| Hito | Contenido | Días |
|---|---|---|
| H0 | Cuenta AWS, CLI, usuario IAM con permisos mínimos, **límite de gasto**, `amplify.jsonc` | 0,5 |
| H1 | Capa de lectura S3 + caché + `push-data` a S3 | 2-3 |
| H2 | `IdentityStorePg` + volcado + auditoría | 2 |
| H3 | Subidas con URL firmada | 1 |
| H4 | Cola de trabajos + worker | 2-3 |
| H5 | Despliegue, dominio, verificación (`smoke.ps1` + `pnpm eval` contra la URL) | 1 |
| | **Total** | **9-12** |

Hito a hito se puede parar: H1+H2 ya dejan la web legible en la nube (con
trabajos y subidas todavía en local), que es un punto de uso válido.

## 6. Criterios de aceptación (los del propio repo)

Antes de dar nada por bueno, en el despliegue remoto:

1. `pnpm typecheck` · `pnpm test` (368) · `next build`.
2. `scripts/smoke.ps1` **apuntando a la URL remota** (32 comprobaciones,
   incluido el aislamiento de `carlos` y el CSV).
3. `pnpm eval`: golden **355/355**, cruce **79/79**, siglas **987/987**.
4. Descarga `.docx`, export CSV y MFA entrando con `pnpm mfa`.
5. Restauración de una copia (`scripts/restore.ps1`) sobre el entorno nuevo.
6. Presupuesto con alertas (AWS Budgets / límite del plan) **antes** de
   exponer nada.

## 7. Recomendación

1. **Hoy**: quedarse en C (túnel/Tailscale) — gratis, hecho y verificado.
2. **Si necesitas disponibilidad para la firma**: **D (Render)** antes que
   Amplify: el repo ya lo tiene preparado (`render.yaml`,
   `render-bootstrap.sh`, disco5 GB, corpus desde el repo privado) y no
   exige reescribir nada. Coste ≈ 7 $/mes.
3. **Amplify (A)** solo si quieres el ecosistema AWS y aceptas los 9-12
   días; en ese caso, ejecuta los hitos en orden y no saltes a H3 sin H1.
4. **EC2 (B)** como plan C si prefieres control sin tocar código y no te
   importa la factura a partir del mes7.

## Referencias (consultadas el 2026-12-13)

- Límites Amplify Gen3: `docs.aws.amazon.com/amplify/latest/userguide/quotas-chapter.html`
- Precios y planes: `aws.amazon.com/amplify/pricing` (Basic 0 $, Pro 20 $, Pro Plus 45 $)
- Soporte de Next.js: `docs.aws.amazon.com/amplify/latest/userguide/ssr-amplify-support.html` (≥15.5.15, recomienda ≥16.2; nosotros: 16.5.1)
- Free tier actual: `aws.amazon.com/free` — desde 2025-07-15 los créditos (100 $ + hasta 100 $) duran **6 meses**; no hay "12 meses de t2.micro"
- Guía de despliegue existente en el repo: `docs/12_DESPLIEGUE.md`
