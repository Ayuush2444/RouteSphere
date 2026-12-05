Set-Location (Split-Path $PSScriptRoot)
docker compose run --rm migrate ./node_modules/.bin/tsx src/seed.ts
exit $LASTEXITCODE
