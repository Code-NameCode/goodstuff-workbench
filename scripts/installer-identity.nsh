!macro customInstall
  InitPluginsDir
  Push $0
  SetOutPath "$PLUGINSDIR"
  File /oname=repair-legacy-shortcut.ps1 "${PROJECT_DIR}\scripts\repair-legacy-shortcut.ps1"
  nsExec::ExecToLog '"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -File "$PLUGINSDIR\repair-legacy-shortcut.ps1" -InstallDir "$INSTDIR"'
  Pop $0
  DetailPrint "Legacy shortcut check returned $0"
  Pop $0
  SetOutPath "$INSTDIR"
!macroend
