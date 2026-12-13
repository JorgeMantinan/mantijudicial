# MantiJudicial en modo DEMO: corpus sintético + servidor + túnel opcional.
#
#   powershell -ExecutionPolicy Bypass -File scripts\demo.ps1 [-Port 3240] [-SinTunel] [-Forzar]
#
# Para qué sirve: enseñar la plataforma sin exponer nada real.
#   - Los casos son FALSOS (scripts/crear-corpus-demo.mjs): ni sentencias de
#     CENDOJ ni datos del despacho.
#   - La identidad es nueva (admin y letrado de demo, sin MFA): no toca
#     data/identity.json del corpus real.
#   - El corpus real (cases/, laws/, data/) NO se lee: MANTIJUDICIAL_ROOT
#     apunta a la carpeta de demo.
#
# Requisitos: pnpm web:build (usa el mismo .next) y cloudflared si no usas -SinTunel.
param(
  [int]$Port = 3240,
  [string]$Raiz = "C:\web2026\mantijudicial-demo",
  [switch]$SinTunel,
  [switch]$Forzar
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$raizAnterior = $env:MANTIJUDICIAL_ROOT
$web = $null

try {
  # 1) Corpus sintético (se regenera con -Forzar)
  if ($Forzar -or -not (Test-Path (Join-Path $Raiz "cases\case_000001"))) {
    Write-Output "Generando corpus demo en $Raiz ..."
    node (Join-Path $root "scripts\crear-corpus-demo.mjs") $Raiz 12
    if ($LASTEXITCODE -ne 0) { exit 1 }
  }

  # 2) Normas del BOE: enlace (junction) al corpus real. El BOE es de
  #    reutilización libre (docs/11 §3.2), así que no hay problema legal ni
  #    hace falta copiar 95 MB.
  $normasDemo = Join-Path $Raiz "laws\norms"
  $normasReal = Join-Path $root "laws\norms"
  if (-not (Test-Path $normasDemo)) {
    if (-not (Test-Path $normasReal)) {
      Write-Output "No encuentro laws/norms en el repo (¿falta clonar la rama data?)."
      exit 1
    }
    New-Item -ItemType Junction -Path $normasDemo -Target $normasReal | Out-Null
    Write-Output "Enlace creado: $normasDemo -> $normasReal"
  }

  $env:MANTIJUDICIAL_ROOT = $Raiz
  Push-Location $root
  try {
    # 3) Patrones del corpus demo (si faltan)
    if ($Forzar -or -not (Test-Path (Join-Path $Raiz "cases\patterns.json"))) {
      Write-Output "Calculando patrones del corpus demo ..."
      pnpm patterns | Out-Null
    }

    # 4) Identidad de demo (nueva: no toca la real)
    if ($Forzar -or -not (Test-Path (Join-Path $Raiz "data\identity.json"))) {
      Write-Output "Creando usuarios de demo ..."
      pnpm seed --email=admin@demo.test --password=demo-admin-2026 --name="Administrador demo" --firm="Despacho Demo" | Out-Null
      pnpm seed --add-email=letrado@demo.test --add-password=demo-letrado-2026 --add-name="Letrado demo" --add-role=LAWYER | Out-Null
    }
  }
  finally {
    Pop-Location
  }

  if (-not (Test-Path (Join-Path $root "apps\web\.next"))) {
    Write-Output "No hay build de la web: ejecuta antes  pnpm web:build"
    exit 1
  }

  # 5) Servidor apuntando al corpus demo
  Write-Output "Arrancando la web demo en http://localhost:$Port ..."
  $web = Start-Process -FilePath "pnpm.cmd" -ArgumentList "exec", "next", "start", "-p", "$Port" `
    -WorkingDirectory (Join-Path $root "apps\web") -PassThru -WindowStyle Hidden
  Start-Sleep -Seconds 5

  Write-Output ""
  Write-Output "Entrada:  http://localhost:$Port"
  Write-Output "  admin@demo.test    / demo-admin-2026   (ORG_ADMIN)"
  Write-Output "  letrado@demo.test  / demo-letrado-2026 (LAWYER)"
  Write-Output "Todo es ficticio: casos, nombres y cifras inventados."

  # 6) Túnel público opcional (para enseñar desde fuera)
  if (-not $SinTunel) {
    $cloudflared = "C:\Program Files (x86)\cloudflared\cloudflared.exe"
    if (Test-Path $cloudflared) {
      Write-Output ""
      Write-Output "Abriendo túnel (URL pública nueva cada vez):"
      Write-Output "----------------------------------------------------------------"
      & $cloudflared tunnel --url "http://localhost:$Port"
    }
    else {
      Write-Output "No hay cloudflared: la demo queda solo en local (-SinTunel lo deja claro)."
    }
  }
  else {
    Write-Output "Sin túnel (-SinTunel): solo accesible desde esta máquina."
    Write-Output "Pulsa Ctrl+C para parar."
    # Se espera a que muera el servidor: Ctrl+C corta ambos (finally incluido).
    Wait-Process -Id $web.Id -ErrorAction SilentlyContinue
  }
}
finally {
  $env:MANTIJUDICIAL_ROOT = $raizAnterior
  if ($web -and -not $web.HasExited) {
    Stop-Process -Id $web.Id -Force -ErrorAction SilentlyContinue
    Write-Output "Web demo detenida."
  }
}
