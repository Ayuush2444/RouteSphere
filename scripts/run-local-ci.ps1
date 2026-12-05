param([switch]$BuildImages)
$ErrorActionPreference='Stop'
Set-Location (Split-Path $PSScriptRoot)
New-Item -ItemType Directory -Force evidence/11_cicd | Out-Null
npm.cmd --prefix backend run check | Tee-Object evidence/11_cicd/backend-typecheck.log
if($LASTEXITCODE -ne 0){throw "Backend typecheck failed"}
npm.cmd --prefix frontend run check | Tee-Object evidence/11_cicd/frontend-typecheck.log
if($LASTEXITCODE -ne 0){throw "Frontend typecheck failed"}
.venv/Scripts/python -m ruff check tracking | Tee-Object evidence/11_cicd/python-lint.log
if($LASTEXITCODE -ne 0){throw "Python lint failed"}
& "$PSScriptRoot/test.ps1"


npm.cmd --prefix frontend test | Tee-Object evidence/11_cicd/frontend-components.log
if($LASTEXITCODE -ne 0){throw "Frontend component tests failed"}
node tools/scan-secrets.mjs | Tee-Object evidence/11_cicd/secret-scan.log
if($LASTEXITCODE -ne 0){throw "Source scan reported matches"}
if($BuildImages){
 docker compose build | Tee-Object evidence/11_cicd/compose-build.log
 if($LASTEXITCODE -ne 0){throw "Docker build failed"}
}