$ErrorActionPreference='Stop'
Set-Location (Split-Path $PSScriptRoot)
$compose=@('-f','compose.yml','-f','compose.dev.yml','-f','compose.https.yml')
$cfg=@{}
foreach($line in Get-Content .env){if($line -match '^([A-Z_]+)=(.*)$'){$cfg[$Matches[1]]=$Matches[2]}}
$session=Invoke-RestMethod http://localhost:4300/api/v1/auth/login -Method Post -ContentType application/json -Body (@{email='dispatcher1@demo.invalid';password=$cfg.DEMO_PASSWORD} | ConvertTo-Json -Compress)
$headers=@{Authorization='Bearer '+$session.data.access}
$log='evidence/12_testing/dependency-failures.log'
function Assert-Http([string]$Path,[int]$Expected){
 $response=Invoke-WebRequest "http://localhost:4300$Path" -Headers $headers -SkipHttpErrorCheck
 "$($response.StatusCode) $Path $($response.Headers['x-request-id'])" | Tee-Object $log -Append
 if($response.StatusCode -ne $Expected){throw "Unexpected response for $Path"}
}
function Start-Recovered([string]$Service){
 docker compose @compose start --wait $Service | Out-Null
 if($LASTEXITCODE -ne 0){throw "Could not recover $Service"}
}
foreach($case in @(@{Name='tracking';Path='/api/v1/fleet/positions';Expected=503},@{Name='db';Path='/api/ready';Expected=503},@{Name='redis';Path='/api/ready';Expected=200})){
 try {
  docker compose @compose stop $case.Name | Out-Null
  if($LASTEXITCODE -ne 0){throw "Could not pause $($case.Name)"}
  "$(Get-Date -Format o) stopped $($case.Name)" | Tee-Object $log -Append
  Assert-Http $case.Path $case.Expected
 } finally { Start-Recovered $case.Name }
 Assert-Http $case.Path 200
}
docker compose @compose exec -T redis redis-cli ping | Tee-Object $log -Append
if($LASTEXITCODE -ne 0){throw 'Redis recovery check failed'}
