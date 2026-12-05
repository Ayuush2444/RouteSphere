Set-Location (Split-Path $PSScriptRoot)
docker compose up -d --wait
exit $LASTEXITCODE
