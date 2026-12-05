$ErrorActionPreference='Stop'
Set-Location (Split-Path $PSScriptRoot)
New-Item -ItemType Directory -Force evidence/12_testing,evidence/capstone | Out-Null
$env:JWT_SECRET='unit-test-only-'+('a'*32)
$env:WEBHOOK_SECRET='unit-test-only-'+('b'*32)
npm.cmd --prefix backend test | Tee-Object evidence/12_testing/backend.log
if($LASTEXITCODE -ne 0){throw "Backend tests failed"}
.venv/Scripts/python -m pytest tracking -s --cov=tracking --cov-report=term-missing | Tee-Object evidence/12_testing/python.log
if($LASTEXITCODE -ne 0){throw "Python tests failed"}
