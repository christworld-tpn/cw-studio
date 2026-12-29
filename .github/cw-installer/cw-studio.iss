; CW Studio installer (Inno Setup). Built by GitHub Actions — see .github/workflows/cw-studio-windows.yaml
#ifndef SourceDir
  #define SourceDir "..\stage"
#endif
#ifndef AppVersion
  #define AppVersion "1.0"
#endif

[Setup]
AppId={{A2AE4503-2DEB-4369-8392-D54F2283C61D}
AppName=CW Studio
AppVersion={#AppVersion}
AppVerName=CW Studio {#AppVersion}
AppPublisher=The PriestNation
DefaultDirName={autopf}\CW Studio
DefaultGroupName=CW Studio
DisableProgramGroupPage=yes
OutputBaseFilename=CW-Studio-Setup
SetupIconFile=cw-studio.ico
UninstallDisplayIcon={app}\bin\64bit\obs64.exe
UninstallDisplayName=CW Studio
Compression=lzma2/max
SolidCompression=yes
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
WizardStyle=modern
PrivilegesRequired=admin
LicenseFile={#SourcePath}..\..\COPYING
CloseApplications=yes

[Tasks]
Name: "desktopicon"; Description: "Put a CW Studio shortcut on the desktop"; GroupDescription: "Shortcuts:"

[Files]
Source: "{#SourceDir}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "cw-studio.ico"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
Name: "{group}\CW Studio"; Filename: "{app}\bin\64bit\obs64.exe"; WorkingDir: "{app}\bin\64bit"; IconFilename: "{app}\cw-studio.ico"
Name: "{group}\Uninstall CW Studio"; Filename: "{uninstallexe}"
Name: "{autodesktop}\CW Studio"; Filename: "{app}\bin\64bit\obs64.exe"; WorkingDir: "{app}\bin\64bit"; IconFilename: "{app}\cw-studio.ico"; Tasks: desktopicon

[Run]
; phone control of CW Scripture: let phones on the same Wi-Fi reach CW Studio (this network only)
Filename: "{sys}\netsh.exe"; Parameters: "advfirewall firewall delete rule name=""CW Studio phone control"""; Flags: runhidden
Filename: "{sys}\netsh.exe"; Parameters: "advfirewall firewall add rule name=""CW Studio phone control"" dir=in action=allow protocol=TCP localport=4480-4485 remoteip=localsubnet profile=any"; Flags: runhidden

Filename: "{app}\bin\64bit\obs64.exe"; WorkingDir: "{app}\bin\64bit"; Description: "Open CW Studio now"; Flags: nowait postinstall skipifsilent
; after an update from inside CW Studio (silent), open it again by itself
Filename: "{app}\bin\64bit\obs64.exe"; WorkingDir: "{app}\bin\64bit"; Flags: nowait runasoriginaluser; Check: WizardSilent

[Code]
// Installed on another drive (for example D:): keep CW Studio's settings, scenes, CW Scripture and working files
// on that drive too ("portable mode"), so CW Studio does not lean on drive C.
procedure CurStepChanged(CurStep: TSetupStep);
var
  App: String;
begin
  if CurStep = ssPostInstall then
  begin
    App := ExpandConstant('{app}');
    if (UpperCase(Copy(App, 1, 1)) <> UpperCase(Copy(ExpandConstant('{win}'), 1, 1))) and not FileExists(App + '\portable_mode.txt') then
      SaveStringToFile(App + '\portable_mode.txt', 'CW Studio keeps its settings and working files in this folder.', False);
  end;
end;
