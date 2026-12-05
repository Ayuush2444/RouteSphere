Set-Location (Split-Path $PSScriptRoot)
docker compose build
exit $LASTEXITCODE
