; Before installing, quietly remove copies installed under the app's earlier names,
; so a member who installs the new app never ends up with two of them.
!macro NSIS_HOOK_PREINSTALL
  IfFileExists "$LOCALAPPDATA\CW Studios Host\uninstall.exe" 0 +2
    ExecWait '"$LOCALAPPDATA\CW Studios Host\uninstall.exe" /S _?=$LOCALAPPDATA\CW Studios Host'
  RMDir /r "$LOCALAPPDATA\CW Studios Host"
  Delete "$SMPROGRAMS\CW Studios Host.lnk"
  Delete "$DESKTOP\CW Studios Host.lnk"
  IfFileExists "$LOCALAPPDATA\CC Studios Host\uninstall.exe" 0 +2
    ExecWait '"$LOCALAPPDATA\CC Studios Host\uninstall.exe" /S _?=$LOCALAPPDATA\CC Studios Host'
  RMDir /r "$LOCALAPPDATA\CC Studios Host"
  Delete "$SMPROGRAMS\CC Studios Host.lnk"
  Delete "$DESKTOP\CC Studios Host.lnk"
  IfFileExists "$LOCALAPPDATA\TPN Studios Host\uninstall.exe" 0 +2
    ExecWait '"$LOCALAPPDATA\TPN Studios Host\uninstall.exe" /S _?=$LOCALAPPDATA\TPN Studios Host'
  RMDir /r "$LOCALAPPDATA\TPN Studios Host"
  Delete "$SMPROGRAMS\TPN Studios Host.lnk"
  Delete "$DESKTOP\TPN Studios Host.lnk"
!macroend
