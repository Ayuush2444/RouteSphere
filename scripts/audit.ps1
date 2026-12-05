$ErrorActionPreference='Stop'
Set-Location (Split-Path $PSScriptRoot)
New-Item -ItemType Directory -Force evidence/11_cicd | Out-Null
$env:npm_config_cache=Join-Path $PWD '.cache/npm'
foreach($project in '.', 'backend','frontend'){
 $label=if($project -eq '.'){'root'}else{$project}
 npm.cmd --prefix $project audit --json | Set-Content "evidence/11_cicd/npm-audit-$label.json" -Encoding utf8NoBOM
 "$label npm audit exit $LASTEXITCODE"
}
node tools/scan-secrets.mjs | Tee-Object evidence/11_cicd/secret-scan.log
exit $LASTEXITCODE
