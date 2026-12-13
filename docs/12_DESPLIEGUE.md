# DESPLIEGUE — poner MantiJudicial fuera de tu equipo

Estado: **preparado para Render**. La web, los trabajos largos (ingesta, IA) y el
corpus viven en Render con disco persistente. Vercel no se usa (más abajo) y
Supabase queda pendiente hasta que tengas cupo: la identidad corre hoy en
`data/identity.json` sobre el disco.

## Dónde va cada cosa

| Pieza | Dónde | Por qué |
|---|---|---|
| Web + API + trabajos de IA | **Render** (Web Service, plan Starter con disco) | necesita disco, procesos vivos y subidas |
| Corpus `cases/` (26 MB) + `laws/` (59 MB) + `data/` | **rama `data`** del mismo repo privado → disco de Render | fuera de `main` por ser datos; `scripts/render-bootstrap.sh` los baja y los actualiza |
| Vercel | **no usar** | serverless: sin disco, ficheros de solo escritura y sin procesos largos |
| Supabase (identidad SQL + RLS) | pendiente (sin cupo) | hoy la identidad va en JSON sobre el disco, que funciona igual |

## Opción A0 — probar desde fuera sin desplegar nada (túnel)

Para ver la web desde otro equipo o el móvil sin sacar nada de tu máquina:

```powershell
pnpm web:build                        # una vez, y cada vez que cambie código
powershell -File scripts\tunel.ps1    # web en :3230 + túnel público
```

El script arranca la web (build de producción) y la publica con un **túnel
temporal de Cloudflare** (sin cuenta ni registro): la URL sale por pantalla
(`https://….trycloudflare.com`). **Solo vive mientras el script esté abierto**
y cada ejecución da una URL distinta. Detrás está el login normal (admin con
MFA, límite de intentos, permiso por caso), pero recuerda que es una **URL
pública**: si la vas a compartir, cambia antes las contraseñas de demo
(`ana`/`carlos`) y, si puedes, cierra el túnel cuando no lo uses.

Variante privada (solo tus dispositivos, nada expuesto a internet):
Tailscale — `winget install tailscale.tailscale`, `tailscale up` y entras por
la IP `100.x.y.z:3230` de la máquina.

## Pasos en Render (proyecto "MantiJudicial")

1. https://dashboard.render.com → proyecto **MantiJudicial** → **New + → Blueprint**
   → conecta el repo **JorgeMantinan/mantijudicial** → Render detecta `render.yaml`
   de la raíz → **Apply**.
   (Si prefieres a mano: **New + → Web Service** → conecta el repo y usa los
   comandos y variables de abajo.)
2. Plan **Starter** (el disco persistente no existe en el gratuito).
3. El blueprint crea el servicio `mantijudicial`, disco de **5 GB** montado en
   `/var/data/mantijudicial` y health check en `/login`.
4. En **Environment** pega la clave de IA: `AI_API_KEY` → tipo **Secret**.
5. Espera al build (2-4 min). La primera vez baja el corpus desde la rama `data`.
6. Abre la URL (`https://mantijudicial-xxxx.onrender.com`) y entra con las
   credenciales creadas por `pnpm seed` (**no las publiques**: si este doc las
   contuviera, rotarlas con `pnpm seed -- --reset-password=…` antes de dar
   acceso a nadie).

Comprobación: `/cases` debe listar 80 casos y `/search?q=clausula suelo` dar hits.

## Variables de entorno — Render (Web Service)

| Variable | Valor | Origen |
|---|---|---|
| `NODE_VERSION` | `22` | en `render.yaml` |
| `NODE_ENV` | `production` | en `render.yaml` |
| `MANTIJUDICIAL_ROOT` | `/var/data/mantijudicial/repo` | en `render.yaml` |
| `AI_PROVIDER` | `http` | en `render.yaml` |
| `AI_API_KEY` | tu clave | **la pegas tú en el panel (Secret)** |
| `AI_BASE_URL` | `https://api.openai.com/v1` (o la de OpenRouter, DeepSeek…) | opcional |
| `AI_MODEL` | p. ej. `gpt-4o-mini`, `deepseek-chat`… | opcional |

Sin `AI_API_KEY`, la web funciona igual pero los trabajos de IA (ingesta,
reanálisis, comparaciones, vias, borrador de escrito) fallan con el aviso
"no hay clave de IA". Si prefieres el binario local de opencode en el servidor,
pon `AI_PROVIDER=opencode` e instálalo (`npm i -g opencode-ai` + `OPENCODE_BIN`).

Render rellena `PORT` solo; Next.js lo respeta.

## Variables de entorno — Vercel

**Ninguna: no despliegues esta app en Vercel.**

- El error "no es Next.js" viene de que el proyecto es un monorepo: el Next.js
  está en `apps/web`, no en la raíz. Se arregla en **Settings → General →
  Root Directory = `apps/web`** (y el preset Next.js ya es el correcto).
- Aun así no sirve: en Vercel no hay disco persistente (no leería `cases/` ni
  `laws/`, que además no están en `main`), el sistema de ficheros es de solo
  escritura (no se guardarían sesiones ni subidas) y los trabajos largos
  (ingesta, enriquecimiento, comparaciones) se cortan al llegar al timeout.
- Recomendación: borra el proyecto de Vercel y deja la web entera en Render.

## Variables de entorno — Supabase

**Todavía ninguna.** Mientras no tengas cupo, la identidad (usuarios, permisos,
sesiones, MFA) vive en `data/identity.json` + `data/grants.json` sobre el disco
de Render, que es el mismo mecanismo que en local. Cuando crees el proyecto:

1. Ejecuta `supabase/schema.sql` en el SQL editor.
2. Pon `DATABASE_URL` en Render (tipo Secret).
3. Sustituye la capa `IdentityStore` (JSON) por una capa SQL con las mismas
   operaciones (`registerUser`, `authenticate`, `createSession`, `actorFor`…).
   El servicio de autorización (`lib/authorization.ts`) **no cambia**.

## Actualizar los datos en el servidor

Cuando ingieras más sentencias o cambie algo en local:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/push-data.ps1
```

Sube `cases/`, `laws/`, `data/identity.json` y `data/grants.json` a la rama
`data`. Render los recoge en el siguiente deploy o reinicio (el arranque compara
el sha de la rama remota con el disco: si coinciden, no descarga nada).

## Opción B — VPS (contenedor propio)

Mismo esquema, con más control: Docker + volumen para `cases/`, `laws/` y `data/`.
Cualquier máquina Linux con Node 20+ sirve; el pipeline es solo Node.

## Demo para enseñar (sin exponer nada)

Para que un posible comprador vea la plataforma **sin** ver el corpus real ni
los datos del despacho:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\demo.ps1            # web + túnel público
powershell -ExecutionPolicy Bypass -File scripts\demo.ps1 -SinTunel  # solo en esta máquina
powershell -ExecutionPolicy Bypass -File scripts\demo.ps1 -Forzar    # regenera todo
```

- **Corpus sintético** en `C:\web2026\mantijudicial-demo` (lo genera
  `scripts/crear-corpus-demo.mjs`): 12 casos inventados numerados
  **`case_900001`…`case_900012`** (rango que no colisiona con el corpus real,
  así una fuga se ve de un vistazo) con hechos, fundamentos, argumentos,
  partes, pretensiones, cronología, citas, **frases candidatas**, **borradores
  de los tres tipos** (con su `.docx`) y vías de actuación.
- **Identidad propia**: `admin@demo.test` / `demo-admin-2026` (ORG_ADMIN) y
  `letrado@demo.test` / `demo-letrado-2026` (LAWYER), **sin MFA**. No toca
  `data/identity.json` real: todo pasa por `MANTIJUDICIAL_ROOT`.
- **Normas**: *junction* a `laws/norms` del repo (el BOE es de reutilización
  libre, `docs/11` §3.2): sin copiar95 MB y sin duplicar datos.
- **Antes de enseñarlo**: comprueba que no aparezca ningún `case_0000xx` real
  ni ningún usuario real (`/users` solo debe listar los de demo).

## Checklist antes de darlo a un cliente

Comprobado en local el 7/10/2026 (sin despliegue): los `[x]` están verificados;
los `[ ]` son acciones o dependen de Render.

- [ ] **Licencia CENDOJ para demostraciones comerciales**: `docs/11` §3.1
      prohíbe el uso comercial de las sentencias sin licencia. Para enseñar la
      plataforma a un prospecto usa **`scripts/demo.ps1`** (corpus sintético):
      así no hay uso comercial del corpus ni datos de terceros en pantalla.
- [ ] **Nada de datos internos en una demo**: `data/` (usuarios, clientes,
      notas, búsquedas, auditoría) y los casos subidos por el despacho no se
      muestran nunca fuera del equipo (el corpus demo va aparte, en su propia
      raíz).

- [x] Repo **privado** (verificado con `gh repo view` → `visibility: PRIVATE`):
      la rama `data` contiene el corpus y los hashes de contraseñas. No la hagas
      pública nunca.
- [x] `data/` fuera de `main` (`git ls-files data cases laws` → vacío) y sin
      `sessions` en la rama `data` (ningún fichero con "session" en
      `origin/data`).
- [x] Cookie de sesión `secure` en producción (ya:
      `app/api/auth/login/route.ts` → `secure: process.env.NODE_ENV ===
      "production"`, más `httpOnly` y `sameSite: lax`).
- [ ] HTTPS obligatorio: lo termina Render en cuanto se despliegue (el servicio
      **aún no está desplegado**; en local no aplica).
- [x] MFA activado para los usuarios con acceso (`/users` → Doble factor).
      La función existe y está probada (`pipeline/lib/totp.ts`,
      `identity.test.ts`). **Activado para `admin@local.test` el 2026-12-08**
      (alta vía API con código TOTP verificado de extremo a extremo: con código
      entra, sin código → 401). Falta que `ana` y `carlos` lo activen con sus
      propias apps desde `/users`. Secreto de admin entregado al dueño; si se
      pierde, se desactiva editando `data/identity.json` (borrar el bloque mfa
      del usuario) — ver `docs/11` §3.3.
- [ ] Copia de seguridad de `cases/`, `laws/` y `data/`: en local hay zips
      recientes en `backups/`; la del disco de Render queda pendiente de
      desplegar.
- [x] Revisión de RGPD (2026-12-08): **hecha y documentada**.
      - *Qué sale hacia el modelo*: `judgment.txt` + ficheros estructurados de
        cada caso. El corpus actual son **sentencias públicas del CENDOJ**
        (disociadas; nombres solo cuando la resolución es pública). Las
        **subidas desde el despacho** sí son datos de clientes con posibles
        categorías especiales → RGPD a pleno rendimiento (`docs/11` §3.3).
      - *Mitigaciones activas*: sesión/auth en todas las rutas, aislamiento por
        despacho (`canViewCase`), aviso de IA en el pie de la UI, despliegue
        solo local (sin Render), sin casos en repositorio público, MFA activado
        en admin, backups locales en `backups/`. Nuevo: **aviso de datos
        personales en el formulario de subida** (`ingest-form.tsx`).
      - *Condiciones ANTES de subir casos de clientes o desplegar*: DPIA,
        cifrado y retención, **base legal o encargo con el proveedor de IA**
        (hoy: suscripción local de opencode — revisar sus condiciones antes de
        producción) y anonimización previa si procede. El punto de
        "contrato con proveedor" sigue **abierto** hasta que elijas proveedor
        de producción.
- [x] Aviso en la UI: análisis asistido por IA pendiente de validación
      profesional. Está en el pie de `app/layout.tsx` ("La IA asiste al
      abogado; no sustituye su revisión") y también en `/cases/[id]/print`,
      `/cases/[id]/dossier`, `/informes` y `/ayuda`.
- [x] Los textos del BOE se citan como *meramente informativos* (ya está en la
      UI): pie de `app/layout.tsx`, `/laws` y `/ayuda`.

## Qué NO hacer

- No subir `main` con `data/`, `cases/` ni `laws/`.
- No exponer la web sin autenticación: el `proxy` ya exige sesión en todas las rutas.
- No meter sentencias de clientes en un repo público.
