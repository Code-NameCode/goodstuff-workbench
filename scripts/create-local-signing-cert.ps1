$ErrorActionPreference = 'Stop'
$subject = 'CN=Goodstuff-Work Local Code Signing'
$existing = @(Get-ChildItem Cert:\CurrentUser\My -CodeSigningCert | Where-Object { $_.Subject -eq $subject -and $_.NotAfter -gt (Get-Date) -and $_.HasPrivateKey })
if ($existing.Count -gt 1) { throw 'Multiple matching certificates exist. Select a thumbprint explicitly.' }
if ($existing.Count -eq 1) { $certificate = $existing[0] }
else {
    $certificate = New-SelfSignedCertificate -Type CodeSigningCert -Subject $subject -CertStoreLocation Cert:\CurrentUser\My -KeyAlgorithm RSA -KeyLength 3072 -HashAlgorithm SHA256 -KeyExportPolicy NonExportable -NotAfter (Get-Date).AddYears(2)
}
Write-Output $certificate.Thumbprint
