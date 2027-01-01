# Sube los datos (cases/ laws/ data/identity.json data/grants.json) a la rama
# 'data' del repositorio privado mantijudicial-data (fuera de este repo, que es
# solo cÃ³digo).
# No toca la rama main ni modifica tu working tree.
#
#   powershell -ExecutionPolicy Bypass -File scripts/push-data.ps1
#
# DespuÃ©s, Render recoge los cambios en el prÃ³ximo deploy (o reinicio) del servicio.
$ErrorActionPreference = "Stop"
$repo = Split-Path -Parent $PSScriptRoot
Set-Location $repo

$gitDir = (git rev-parse --git-dir).Trim()
if (-not [System.IO.Path]::IsPathRooted($gitDir)) { $gitDir = (Resolve-Path $gitDir).Path }
$idx = Join-Path $gitDir "data-index"
$identityTmp = Join-Path $gitDir "identity-sin-sesiones.json"

# La identidad viaja sin sesiones (cada instancia genera las suyas).
$identity = Get-Content (Join-Path $repo "data\identity.json") -Raw -Encoding UTF8 | ConvertFrom-Json
$identity.sessions = @()
$identity | ConvertTo-Json -Depth 20 | Set-Content $identityTmp -Encoding UTF8

$env:GIT_INDEX_FILE = $idx
try {
  git read-tree --empty
  if ($LASTEXITCODE -ne 0) { throw "read-tree fallÃ³" }

  git add -f cases laws data/grants.json
  if ($LASTEXITCODE -ne 0) { throw "git add fallÃ³" }
  if (Test-Path (Join-Path $repo "data\busquedas.json")) {
    git add -f data/busquedas.json
    if ($LASTEXITCODE -ne 0) { throw "git add (busquedas) fallÃ³" }
  }

  $sha = (git hash-object -w $identityTmp).Trim()
  git update-index --add --cacheinfo "100644,$sha,data/identity.json"
  if ($LASTEXITCODE -ne 0) { throw "update-index fallÃ³" }

  $tree = (git write-tree).Trim()
  $commit = (git commit-tree $tree -m "datos actualizados $(Get-Date -Format 'yyyy-MM-dd HH:mm')")
  if ($LASTEXITCODE -ne 0) { throw "commit-tree fallÃ³" }

  git update-ref refs/heads/data $commit
  if ($LASTEXITCODE -ne 0) { throw "update-ref fallÃ³" }
} finally {
  Remove-Item Env:GIT_INDEX_FILE -ErrorAction SilentlyContinue
  Remove-Item $idx, $identityTmp -ErrorAction SilentlyContinue
}

Write-Output "commit de datos: $commit ($((git ls-tree -r data --name-only | Measure-Object -Line).Lines) ficheros)"
# La rama 'data' se genera entera cada vez (es un volcado de datos), por eso
# se fuerza el push: solo este script la escribe. El destino es el repo
# privado mantijudicial-data (este repo es solo cÃ³digo).
git push --force https://github.com/JorgeMantinan/mantijudicial-data.git data:refs/heads/data
if ($LASTEXITCODE -ne 0) { throw "push fallÃ³" }
Write-Output "Rama 'data' actualizada en GitHub."

# ---------------------------------------------------------------------------
# AVISO DE SEGURIDAD (revision DevSecOps 2027-01-01)
# ---------------------------------------------------------------------------
# Este script sube data/identity.json tal cual (solo limpia `sessions`). Ese
# fichero contiene `mfa_secret`, la semilla TOTP del usuario: si esta, cualquiera
# con acceso al repo privado mantijudicial-data puede generar codigos validos de
# segundo factor.
#
# Estado: el 2027-01-01 se retiro el mfa_secret de admin@local.test y se
# re-escribio la rama 'data' con push --force (el commit anterior quedo
# huerfano). El fichero local ya no lo lleva.
#
# RIESGO: si alguien vuelve a activar MFA (identity.ts genera un secreto nuevo)
# y se ejecuta este script, el seed vuelve a entrar en git. Para evitarlo:
#   - ejecutar `node scripts/strip-mfa-secret.cjs` antes de este script, o
#   - mejor: sacar identity.json del versionado y servirlo desde el disco
#     persistente de Render / un secreto, no desde la rama 'data'.
# ---------------------------------------------------------------------------
