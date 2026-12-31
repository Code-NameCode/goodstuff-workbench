param([Parameter(Mandatory=$true)][string]$JavaHome, [Parameter(Mandatory=$true)][string]$AndroidSdk, [switch]$Offline)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Security
$directory = Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'Goodstuff-Work-release-signing'
$store = Join-Path $directory 'android-release.p12'
$protected = Join-Path $directory 'android-password.dpapi'
$password = [Text.Encoding]::UTF8.GetString([Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($protected),$null,[Security.Cryptography.DataProtectionScope]::CurrentUser))
try {
    $env:JAVA_HOME=$JavaHome; $env:ANDROID_HOME=$AndroidSdk; $env:ANDROID_SDK_ROOT=$AndroidSdk
    $env:GOODSTUFF_ANDROID_KEYSTORE=$store; $env:GOODSTUFF_ANDROID_STORE_PASSWORD=$password
    Push-Location android
    try {
        $gradleArguments = @('assembleRelease', '--no-daemon', '--max-workers=2')
        if ($Offline) { $gradleArguments += '--offline' }
        & .\gradlew.bat @gradleArguments
        if ($LASTEXITCODE -ne 0) { throw 'Android release build failed.' }
    }
    finally { Pop-Location }
} finally {
    Remove-Item Env:GOODSTUFF_ANDROID_STORE_PASSWORD,Env:GOODSTUFF_ANDROID_KEYSTORE -ErrorAction SilentlyContinue
    $password=$null
}
