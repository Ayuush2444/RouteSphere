Set-Location (Split-Path $PSScriptRoot)
docker compose run --rm migrate ./node_modules/.bin/tsx src/migrate.ts
exit $LASTEXITCODE
