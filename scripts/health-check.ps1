$ErrorActionPreference='Stop'
Set-Location (Split-Path $PSScriptRoot)
docker compose ps
Invoke-RestMethod http://localhost:4300/api/ready | ConvertTo-Json
docker compose exec -T redis redis-cli ping
exit $LASTEXITCODE
