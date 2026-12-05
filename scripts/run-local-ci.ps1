$ErrorActionPreference='Stop'
Set-Location (Split-Path $PSScriptRoot)
New-Item -ItemType Directory -Force evidence/11_ci | Out-Null
npm.cmd --prefix backend run check | Tee-Object evidence/11_ci/backend-typecheck.log
if($LASTEXITCODE -ne 0){throw "Backend typecheck failed"}
npm.cmd --prefix frontend run check | Tee-Object evidence/11_ci/frontend-typecheck.log
if($LASTEXITCODE -ne 0){throw "Frontend typecheck failed"}
.venv/Scripts/python -m ruff check tracking | Tee-Object evidence/11_ci/python-lint.log
if($LASTEXITCODE -ne 0){throw "Python lint failed"}
& "$PSScriptRoot/test.ps1"

