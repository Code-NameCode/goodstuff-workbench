$ErrorActionPreference = 'Stop'
Write-Host 'This displays the Android signing password in this terminal. Use a private terminal and save it in your password manager.'
if ((Read-Host 'Type EXPORT to continue') -cne 'EXPORT') { return }
Add-Type -AssemblyName System.Security
$protected = Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'Goodstuff-Work-release-signing\android-password.dpapi'
$password = [Text.Encoding]::UTF8.GetString([Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($protected), $null, [Security.Cryptography.DataProtectionScope]::CurrentUser))
try { Write-Host $password } finally { $password = $null }
