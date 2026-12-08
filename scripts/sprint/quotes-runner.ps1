# quotes-runner.ps1 — re-enriquece (v2.1) los casos con quotes MISMATCH y
# recalcula law_refs entre rondas para ver el progreso real. 3 rondas máx.
$raiz = "C:\web2026\MantiJudicial"
Set-Location $raiz

for ($r = 1; $r -le 3; $r++) {
  $pend = @()
  foreach ($d in Get-ChildItem -Path "cases" -Directory -Filter "case_*") {
    $lr = Join-Path $d.FullName "structured\law_refs.json"
    if (-not (Test-Path $lr)) { continue }
    $refs = (Get-Content -Raw $lr | ConvertFrom-Json).refs
    if ($refs | Where-Object { $_.quote_check -eq "MISMATCH" }) { $pend += $d.Name }
  }
  Write-Host "== quotes RONDA $r · casos con MISMATCH: $($pend.Count) =="
  if ($pend.Count -eq 0) { break }
  $arg = "--cases=" + ($pend -join ",")
  node node_modules/tsx/dist/cli.mjs pipeline/04_enrich.ts $arg --force --concurrency=6
  pnpm match | Out-Null
}

$final = @()
foreach ($d in Get-ChildItem -Path "cases" -Directory -Filter "case_*") {
  $lr = Join-Path $d.FullName "structured\law_refs.json"
  if (-not (Test-Path $lr)) { continue }
  $refs = (Get-Content -Raw $lr | ConvertFrom-Json).refs
  if ($refs | Where-Object { $_.quote_check -eq "MISMATCH" }) { $final += $d.Name }
}
Write-Host "FINAL quotes: siguen con MISMATCH: $($final.Count) -> $($final -join ',')"
if ($final.Count -gt 0) { exit 1 }
