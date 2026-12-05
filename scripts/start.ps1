param([switch]$Https)
Set-Location (Split-Path $PSScriptRoot)
$files=@('-f','compose.yml')
if($Https){
 if(-not ((Test-Path data/tls/cert.pem) -and (Test-Path data/tls/key.pem))){
  throw 'Generate the local TLS certificate with scripts/tls.ps1 first.'
 }
 $files+=@('-f','compose.https.yml')
}
docker compose @files up -d --wait
exit $LASTEXITCODE
