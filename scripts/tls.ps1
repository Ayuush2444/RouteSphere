$ErrorActionPreference='Stop'
Set-Location (Split-Path $PSScriptRoot)
New-Item -ItemType Directory -Force data/tls | Out-Null
if((Test-Path data/tls/key.pem) -or (Test-Path data/tls/cert.pem)){throw "Existing local TLS files require manual review before regeneration"}
$rsa=[Security.Cryptography.RSA]::Create(2048)
try {
 $req=[Security.Cryptography.X509Certificates.CertificateRequest]::new('CN=localhost',$rsa,[Security.Cryptography.HashAlgorithmName]::SHA256,[Security.Cryptography.RSASignaturePadding]::Pkcs1)
 $names=[Security.Cryptography.X509Certificates.SubjectAlternativeNameBuilder]::new()
 $names.AddDnsName('localhost')
 $names.AddIpAddress([Net.IPAddress]::Loopback)
 $req.CertificateExtensions.Add($names.Build())
 $cert=$req.CreateSelfSigned([DateTimeOffset]::UtcNow.AddHours(-1),[DateTimeOffset]::UtcNow.AddDays(30))
 $cert.ExportCertificatePem() | Set-Content data/tls/cert.pem -Encoding ascii
 $rsa.ExportPkcs8PrivateKeyPem() | Set-Content data/tls/key.pem -Encoding ascii
} finally {$rsa.Dispose()}
