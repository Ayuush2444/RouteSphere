$ErrorActionPreference='Stop'
Set-Location (Split-Path $PSScriptRoot)
New-Item -ItemType Directory -Force data/backups | Out-Null
$name="routesphere-$(Get-Date -Format yyyyMMdd-HHmmss).sql"
docker compose exec -T db pg_dump -U routesphere -d routesphere --no-owner | Set-Content (Join-Path data/backups $name) -Encoding utf8NoBOM
if($LASTEXITCODE -ne 0){throw "Backup failed"}
Get-FileHash (Join-Path data/backups $name)
