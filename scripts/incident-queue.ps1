$ErrorActionPreference='Stop'
Set-Location (Split-Path $PSScriptRoot)
New-Item -ItemType Directory -Force evidence/15_incident_simulation | Out-Null
$compose=@('-f','compose.yml','-f','compose.dev.yml','-f','compose.https.yml')
$marker='DEMO-INCIDENT-'+[Guid]::NewGuid().ToString('N')
$log='evidence/15_incident_simulation/queue-recovery.log'
function Stmt([string]$Sql){
 $result=docker compose @compose exec -T db psql -U routesphere -Atq -v ON_ERROR_STOP=1 -c $Sql
 if($LASTEXITCODE -ne 0){throw 'Database check failed'}
 return $result
}
function Worker([string]$Mode){
 $env:MOCK_NOTIFICATION_MODE=$Mode
 docker compose @compose up -d --no-deps --force-recreate worker | Out-Null
 if($LASTEXITCODE -ne 0){throw 'Worker start failed'}
}
function Await([string]$State){
 for($n=0;$n -lt 25;$n++){
  $row=Stmt "SELECT id,delivery_state,attempts FROM notifications WHERE message='$marker'"
  "$(Get-Date -Format o) $row" | Tee-Object $log -Append
  if($row -like "*|$State|*"){return}
  Start-Sleep -Seconds 1
 }
 throw "Notification did not reach $State"
}
try {
 docker compose @compose stop worker | Out-Null
 if($LASTEXITCODE -ne 0){throw 'Worker stop failed'}
 $null=Stmt "INSERT INTO notifications(user_id,message) SELECT id,'$marker' FROM users WHERE email='admin1@demo.invalid'"
 Await 'pending'
 Worker 'outage'
 Await 'failed'
 docker compose @compose logs --no-color --tail 25 worker | Add-Content $log
 Worker 'normal'
 $cfg=@{}
 foreach($line in Get-Content .env){if($line -match '^([A-Z_]+)=(.*)$'){$cfg[$Matches[1]]=$Matches[2]}}
 $session=Invoke-RestMethod http://localhost:4300/api/v1/auth/login -Method Post -ContentType application/json -Body (@{email='admin1@demo.invalid';password=$cfg.DEMO_PASSWORD} | ConvertTo-Json -Compress)
 $headers=@{Authorization='Bearer '+$session.data.access}
 $id=Stmt "SELECT id FROM notifications WHERE message='$marker'"
 $recovery=Invoke-WebRequest "http://localhost:4300/api/v1/jobs/$id/retry" -Method Post -Headers $headers
 "Recovery request $($recovery.StatusCode) $($recovery.Headers['x-request-id'])" | Tee-Object $log -Append
 Await 'delivered'
 docker compose @compose logs --no-color --tail 25 worker | Add-Content $log
} finally {
 Remove-Item Env:MOCK_NOTIFICATION_MODE -ErrorAction SilentlyContinue
 docker compose @compose up -d --no-deps worker | Out-Null
}
