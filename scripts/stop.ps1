Set-Location (Split-Path $PSScriptRoot)
docker compose -f compose.yml -f compose.https.yml stop
exit $LASTEXITCODE
