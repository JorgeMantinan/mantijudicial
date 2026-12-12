# Túnel público temporal para probar MantiJudicial desde fuera de la red local.
#
#   powershell -ExecutionPolicy Bypass -File scripts\tunel.ps1 [-Port 3230]
#
# Arranca la web (build de producción) y la publica con un túnel de Cloudflare
# sin cuenta: la URL sale por pantalla en unos segundos y SOLO vive mientras
# este script esté abierto (Ctrl+C lo para todo). Cada ejecución da una URL
# nueva.
#
# Requisitos: cloudflared instalado (winget install cloudflare.cloudflared) y
# el build hecho (pnpm web:build).
#
# Ojo: es una URL PÚBLICA. Delante está el login de la aplicación (con MFA en
# admin y límite de intentos), pero si vas a compartirla con alguien, cambia
# antes las contraseñas de demo (ana/carlos) en data/identity.json.
param([int]$Port = 3230)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$cloudflared = "C:\Program Files (x86)\cloudflared\cloudflared.exe"

if (-not (Test-Path $cloudflared)) {
  Write-Output "No encuentro cloudflared. Instálalo con:  winget install cloudflare.cloudflared"
  exit 1
}
if (-not (Test-Path (Join-Path $root "apps\web\.next"))) {
  Write-Output "No hay build de la web. Hazlo antes con:  pnpm web:build"
  exit 1
}

$web = $null
try {
  Write-Output "Arrancando la web en http://localhost:$Port ..."
  $web = Start-Process -FilePath "pnpm.cmd" -ArgumentList "exec", "next", "start", "-p", "$Port" `
    -WorkingDirectory (Join-Path $root "apps\web") -PassThru -WindowStyle Hidden
  Start-Sleep -Seconds 5

  Write-Output "Abriendo el túnel (la URL pública sale abajo, en unos segundos):"
  Write-Output "----------------------------------------------------------------"
  # primer plano: mientras esté abierto, todo sigue vivo; Ctrl+C lo para.
  & $cloudflared tunnel --url "http://localhost:$Port"
}
finally {
  if ($web -and -not $web.HasExited) {
    Stop-Process -Id $web.Id -Force -ErrorAction SilentlyContinue
    Write-Output "Web detenida."
  }
}
