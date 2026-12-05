$ErrorActionPreference='Stop'
Set-Location (Split-Path $PSScriptRoot)
New-Item -ItemType Directory -Force evidence/09_docker,evidence/14_local_deployment | Out-Null
docker compose ps | Tee-Object evidence/09_docker/containers.log
if($LASTEXITCODE -ne 0){throw "Compose status failed"}
docker compose logs --no-color --tail 60 db redis migrate worker tracking api frontend > evidence/09_docker/service.log
docker compose exec -T redis redis-cli ping | Tee-Object evidence/09_docker/redis.log
if($LASTEXITCODE -ne 0){throw "Redis check failed"}
docker compose exec -T db psql -U routesphere -c "SELECT (SELECT count(*) FROM shipments) AS shipments,(SELECT count(*) FROM gps_events) AS gps_events,(SELECT count(*) FROM vehicles) AS vehicles" | Tee-Object evidence/09_docker/database-counts.log
if($LASTEXITCODE -ne 0){throw "Database count failed"}
& "$PSScriptRoot/backup.ps1" | Tee-Object evidence/14_local_deployment/backup.log
$backup=Get-ChildItem data/backups/*.sql | Sort-Object LastWriteTime -Descending | Select-Object -First 1
& "$PSScriptRoot/restore.ps1" -Backup $backup.FullName | Tee-Object evidence/14_local_deployment/restore.log
