param([switch]$SkipInstall,[switch]$SkipStart)
$ErrorActionPreference='Stop'
Set-Location (Split-Path $PSScriptRoot)
function Assert-Native { if($LASTEXITCODE -ne 0){throw "Command failed ($LASTEXITCODE)"} }
foreach($runtime in 'python','node','npm.cmd','docker'){ if(-not (Get-Command $runtime -ErrorAction SilentlyContinue)){throw "Required runtime unavailable: $runtime"} }
New-Item -ItemType Directory -Force .cache,data,data/mailbox,data/docker/postgres,data/docker/redis,evidence/00_project_overview | Out-Null
if(-not (Test-Path .env)){
 $lines=foreach($key in 'POSTGRES_PASSWORD','JWT_SECRET','TRACKING_KEY','WEBHOOK_SECRET','DEMO_PASSWORD'){
  $bytes=[byte[]]::new(32)
  [Security.Cryptography.RandomNumberGenerator]::Fill($bytes)
  "$key=$([Convert]::ToHexString($bytes).ToLowerInvariant())"
 }
 $lines | Set-Content -LiteralPath .env -Encoding ascii
}
if(-not $SkipInstall){
 $env:npm_config_cache=Join-Path $PWD '.cache/npm'
 $env:SCARF_ANALYTICS='false'
 $env:NEXT_TELEMETRY_DISABLED='1'
 if(-not (Test-Path .venv/Scripts/python.exe)){python -m venv .venv; Assert-Native}
 .venv/Scripts/python -m pip --disable-pip-version-check --cache-dir .cache/pip install -r tracking/requirements.lock.txt
 Assert-Native
 foreach($project in '.', 'backend','frontend'){
  npm.cmd --prefix $project ci --no-fund --no-audit
  Assert-Native
 }
}
docker compose version
Assert-Native
if(-not $SkipStart){
 docker compose up --build -d --wait
 Assert-Native
}
"Setup command completed at $(Get-Date -Format o). SkipInstall=$SkipInstall SkipStart=$SkipStart" | Set-Content evidence/00_project_overview/setup.log
