param([Parameter(Mandatory)][string]$Backup)
$ErrorActionPreference='Stop'
Set-Location (Split-Path $PSScriptRoot)
if(-not (Test-Path -LiteralPath $Backup -PathType Leaf)){throw "Backup file was not found"}
$database='restore_verify_'+(Get-Date -Format yyyyMMddHHmmss)
docker compose exec -T db createdb -U routesphere $database
if($LASTEXITCODE -ne 0){throw "Verification database creation failed"}
Get-Content -Raw -LiteralPath $Backup | docker compose exec -T db psql -v ON_ERROR_STOP=1 -U routesphere -d $database | Out-Null
if($LASTEXITCODE -ne 0){throw "Restore verification failed"}
docker compose exec -T db psql -U routesphere -d $database -c 'SELECT count(*) AS restored_shipments FROM shipments'
if($LASTEXITCODE -ne 0){throw "Restore query failed"}
