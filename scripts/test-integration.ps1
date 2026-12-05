$ErrorActionPreference='Stop'
Set-Location (Split-Path $PSScriptRoot)
foreach($line in Get-Content .env){
 if($line -match '^([A-Z_]+)=(.*)$'){[Environment]::SetEnvironmentVariable($Matches[1],$Matches[2],'Process')}
}
$env:DATABASE_URL="postgresql://routesphere:$($env:POSTGRES_PASSWORD)@127.0.0.1:5439/routesphere"
$env:CAPSTONE_EVIDENCE='evidence/capstone/actual.json'
New-Item -ItemType Directory -Force evidence/12_testing | Out-Null
npm.cmd --prefix backend test | Tee-Object evidence/12_testing/backend-integration.log
if($LASTEXITCODE -ne 0){throw "Backend tests failed"}
.venv/Scripts/python -m pytest tracking -s --cov=tracking --cov-report=term-missing | Tee-Object evidence/12_testing/python-integration.log
if($LASTEXITCODE -ne 0){throw "Python tests failed"}
npm.cmd test | Tee-Object evidence/12_testing/browser.log
if($LASTEXITCODE -ne 0){throw "Browser tests failed"}
