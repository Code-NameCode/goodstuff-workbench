param([Parameter(Mandatory=$true)][string]$File, [Parameter(Mandatory=$true)][string]$Thumbprint)
$ErrorActionPreference = 'Stop'
if ($Thumbprint -notmatch '^[A-Fa-f0-9]{40}$') { throw 'Invalid certificate thumbprint' }
$store = [System.Security.Cryptography.X509Certificates.X509Store]::new('My', 'CurrentUser')
$store.Open([System.Security.Cryptography.X509Certificates.OpenFlags]::ReadOnly)
try { $certificate = $store.Certificates.Find('FindByThumbprint', $Thumbprint, $false) | Select-Object -First 1 }
finally { $store.Close() }
if (-not $certificate) { throw 'Signing certificate was not found' }
if (-not $certificate.HasPrivateKey -or $certificate.NotAfter -le (Get-Date)) { throw 'Signing certificate is unavailable or expired' }
$result = Set-AuthenticodeSignature -LiteralPath $File -Certificate $certificate -HashAlgorithm SHA256
if (-not $result.SignerCertificate -or $result.SignerCertificate.Thumbprint -ne $Thumbprint -or $result.Status -in @('NotSigned','HashMismatch','NotSupportedFileFormat')) {
    throw ("Signing failed: " + $result.StatusMessage)
}
