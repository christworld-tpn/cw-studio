param([string]$stage)
$src = $stage
if (-not (Test-Path (Join-Path $src "bin"))) { $src = (Get-ChildItem $stage -Directory | Select-Object -First 1).FullName }
$check = Join-Path $env:GITHUB_WORKSPACE "check-out"
New-Item -ItemType Directory -Force -Path $check | Out-Null
$cfg = Join-Path $src "config\cw-studio"
New-Item -ItemType Directory -Force -Path $cfg | Out-Null
Set-Content -Path (Join-Path $cfg "user.ini") -Value "[General]`r`nFirstRun=true`r`n[Basic]`r`nSceneCollection=CW Check`r`nSceneCollectionFile=cw_check`r`nProfile=CW Check`r`nProfileDir=cw_check`r`n[CWLive]`r`nWorker=https://tpn-reminders.thepriestnation-inc.workers.dev`r`nKey=cw-check-wrong-key`r`n"
# a test scene collection: two "cameras" (a looping test video with sound) in three scenes
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$scenes = Join-Path $cfg "basic\scenes"
New-Item -ItemType Directory -Force -Path $scenes | Out-Null
$video = (Join-Path $here "test.mp4").Replace("\", "/")
# the built-in link, with a known password for the tests
$wsdir = Join-Path $cfg "plugin_config\obs-websocket"
New-Item -ItemType Directory -Force -Path $wsdir | Out-Null
[IO.File]::WriteAllText((Join-Path $wsdir "config.json"), '{"alerts_enabled":false,"auth_required":true,"first_load":false,"server_enabled":true,"server_password":"cwcheck1234","server_port":4466}', (New-Object System.Text.UTF8Encoding $false))
[IO.File]::WriteAllText((Join-Path $scenes "cw_check.json"), ([IO.File]::ReadAllText((Join-Path $here "collection.json")).Replace("__FILE__", $video)), (New-Object System.Text.UTF8Encoding $false))
Add-Type -ReferencedAssemblies System.Drawing,System.Windows.Forms -Language CSharp -TypeDefinition @"
using System; using System.Runtime.InteropServices; using System.Drawing; using System.Windows.Forms;
public static class CWShot {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Ansi)]
  public struct DEVMODE { [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string dmDeviceName; public short dmSpecVersion, dmDriverVersion, dmSize, dmDriverExtra; public int dmFields, dmPositionX, dmPositionY, dmDisplayOrientation, dmDisplayFixedOutput; public short dmColor, dmDuplex, dmYResolution, dmTTOption, dmCollate; [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string dmFormName; public short dmLogPixels; public int dmBitsPerPel, dmPelsWidth, dmPelsHeight, dmDisplayFlags, dmDisplayFrequency, dmICMMethod, dmICMIntent, dmMediaType, dmDitherType, dmReserved1, dmReserved2, dmPanningWidth, dmPanningHeight; }
  [DllImport("user32.dll")] public static extern int EnumDisplaySettings(string d, int m, ref DEVMODE dm);
  [DllImport("user32.dll")] public static extern int ChangeDisplaySettings(ref DEVMODE dm, int f);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int c);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  public static int Res(int w, int h) { var dm = new DEVMODE(); dm.dmSize = (short)Marshal.SizeOf(dm); EnumDisplaySettings(null, -1, ref dm); dm.dmPelsWidth = w; dm.dmPelsHeight = h; dm.dmFields = 0x80000 | 0x100000; return ChangeDisplaySettings(ref dm, 0); }
  public static void Shot(string path) { var b = Screen.PrimaryScreen.Bounds; using (var bmp = new Bitmap(b.Width, b.Height)) { using (var g = Graphics.FromImage(bmp)) g.CopyFromScreen(b.Location, Point.Empty, b.Size); bmp.Save(path, System.Drawing.Imaging.ImageFormat.Png); } }
}
"@
Write-Host "Screen size change: $([CWShot]::Res(1920, 1080))"
$exe = Join-Path $src "bin\64bit\obs64.exe"
$p = Start-Process -FilePath $exe -ArgumentList "--portable","--multi","--disable-updater","--disable-shutdown-check" -WorkingDirectory (Split-Path $exe) -PassThru
Start-Sleep -Seconds 30
$p.Refresh()
if ($p.MainWindowHandle -ne [IntPtr]::Zero) { [CWShot]::ShowWindow($p.MainWindowHandle, 3) | Out-Null; [CWShot]::SetForegroundWindow($p.MainWindowHandle) | Out-Null }
Start-Sleep -Seconds 12
[CWShot]::Shot((Join-Path $check "cw-studio-1.png"))
# the tests of everything a service uses
python -m pip install --quiet websocket-client 2>&1 | Out-Null
python (Join-Path $here "tests.py") $check 2>&1 | ForEach-Object { Write-Host $_ }
Start-Sleep -Seconds 3
$p.Refresh()
if ($p.HasExited) { Write-Host "CW Studio closed during the tests (exit $($p.ExitCode))"; Add-Content (Join-Path $check "results.txt") "FAIL  CW Studio closed during the tests" }
[CWShot]::Shot((Join-Path $check "cw-studio-2.png"))
$crashes = Join-Path $src "config\cw-studio\crashes"
if (Test-Path $crashes) { Copy-Item "$crashes\*" $check -ErrorAction SilentlyContinue }
if (-not $p.HasExited) { Stop-Process -Id $p.Id -Force }
Start-Sleep -Seconds 2
Copy-Item -Path (Join-Path $src "config\cw-studio\logs\*") -Destination $check -ErrorAction SilentlyContinue
Get-ChildItem $check | ForEach-Object { Write-Host "  $($_.Name) $($_.Length)" }
