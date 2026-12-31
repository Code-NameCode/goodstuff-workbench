param([Parameter(Mandatory=$true)][string]$InstallDir)
$ErrorActionPreference = 'Stop'
$programs = [Environment]::GetFolderPath('Programs')
$legacy = Join-Path $programs 'Electron.lnk'
$current = Join-Path $programs 'Goodstuff-Work.lnk'
if (-not (Test-Path -LiteralPath $legacy) -or -not (Test-Path -LiteralPath $current)) { exit 0 }
$expected = [IO.Path]::GetFullPath((Join-Path $InstallDir 'Goodstuff-Work.exe'))
$shell = New-Object -ComObject Shell.Application
$links = New-Object -ComObject WScript.Shell
$folder = $shell.Namespace($programs)
function Test-WorkShortcut([string]$file) {
    $item = $folder.ParseName([IO.Path]::GetFileName($file))
    if (-not $item -or $item.ExtendedProperty('System.AppUserModel.ID') -ne 'local.workbench.agent') { return $false }
    $target = $links.CreateShortcut($file).TargetPath
    if (-not $target) { return $false }
    return [string]::Equals([IO.Path]::GetFullPath($target), $expected, [StringComparison]::OrdinalIgnoreCase)
}
if (-not (Test-WorkShortcut $current) -or -not (Test-WorkShortcut $legacy)) { exit 0 }
$backup = Join-Path $env:LOCALAPPDATA 'Goodstuff-Work\shortcut-backups'
[IO.Directory]::CreateDirectory($backup) | Out-Null
$copy = Join-Path $backup ('Electron-' + [guid]::NewGuid().ToString('N') + '.lnk')
[IO.File]::Copy($legacy, $copy, $false)
Remove-Item -LiteralPath $legacy
Write-Output 'Removed verified legacy Goodstuff-Work shortcut after backing it up.'
