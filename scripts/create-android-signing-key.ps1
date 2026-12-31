param([Parameter(Mandatory=$true)][string]$Keytool)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Security
$directory = Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'Goodstuff-Work-release-signing'
$store = Join-Path $directory 'android-release.p12'
$protected = Join-Path $directory 'android-password.dpapi'
if ((Test-Path -LiteralPath $store) -or (Test-Path -LiteralPath $protected)) { throw 'Android signing files already exist. Preserve them and use the existing key.' }
[IO.Directory]::CreateDirectory($directory) | Out-Null
$bytes = New-Object byte[] 48
$rng = [Security.Cryptography.RandomNumberGenerator]::Create()
try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
$password = [Convert]::ToBase64String($bytes)
$encrypted = [Security.Cryptography.ProtectedData]::Protect([Text.Encoding]::UTF8.GetBytes($password),$null,[Security.Cryptography.DataProtectionScope]::CurrentUser)
[IO.File]::WriteAllBytes($protected,$encrypted)
try {
    $env:GOODSTUFF_ANDROID_STORE_PASSWORD = $password
    & $Keytool -genkeypair -keystore $store -storetype PKCS12 -alias goodstuff-work -keyalg RSA -keysize 3072 -validity 10000 -dname 'CN=Goodstuff-Work, O=Goodstuff Designs' -storepass:env GOODSTUFF_ANDROID_STORE_PASSWORD -keypass:env GOODSTUFF_ANDROID_STORE_PASSWORD
    if ($LASTEXITCODE -ne 0) { throw 'Keytool could not create the Android release key.' }
} finally {
    Remove-Item Env:GOODSTUFF_ANDROID_STORE_PASSWORD -ErrorAction SilentlyContinue
    $password = $null
    [Array]::Clear($bytes,0,$bytes.Length)
}
Write-Output 'Android release key created in the local signing folder. Back up the keystore and its password securely.'
