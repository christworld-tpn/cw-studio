; Before installing, quietly remove copies installed under the app's earlier names,
; so a member who installs the new app never ends up with two of them.
!macro NSIS_HOOK_PREINSTALL
  IfFileExists "$LOCALAPPDATA\CW Studios\uninstall.exe" 0 +2
    ExecWait '"$LOCALAPPDATA\CW Studios\uninstall.exe" /S _?=$LOCALAPPDATA\CW Studios'
  RMDir /r "$LOCALAPPDATA\CW Studios"
  Delete "$SMPROGRAMS\CW Studios.lnk"
  Delete "$DESKTOP\CW Studios.lnk"
  IfFileExists "$LOCALAPPDATA\CC Studios\uninstall.exe" 0 +2
    ExecWait '"$LOCALAPPDATA\CC Studios\uninstall.exe" /S _?=$LOCALAPPDATA\CC Studios'
  RMDir /r "$LOCALAPPDATA\CC Studios"
  Delete "$SMPROGRAMS\CC Studios.lnk"
  Delete "$DESKTOP\CC Studios.lnk"
  IfFileExists "$LOCALAPPDATA\TPN Studios\uninstall.exe" 0 +2
    ExecWait '"$LOCALAPPDATA\TPN Studios\uninstall.exe" /S _?=$LOCALAPPDATA\TPN Studios'
  RMDir /r "$LOCALAPPDATA\TPN Studios"
  Delete "$SMPROGRAMS\TPN Studios.lnk"
  Delete "$DESKTOP\TPN Studios.lnk"
!macroend
