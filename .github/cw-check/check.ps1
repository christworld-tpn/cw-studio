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
$exe = Join-Path $src "bin\64bit\obs64.exe"
$userIni = "[General]`r`nFirstRun=true`r`n[Basic]`r`nSceneCollection=CW Check`r`nSceneCollectionFile=cw_check`r`nProfile=CW Check`r`nProfileDir=cw_check`r`n[CWLive]`r`nWorker=https://tpn-reminders.thepriestnation-inc.workers.dev`r`nKey=cw-check-wrong-key`r`n"
function Run-CW([string]$name, [switch]$tests) {
  $p = Start-Process -FilePath $exe -ArgumentList "--portable","--multi","--disable-updater","--disable-shutdown-check" -WorkingDirectory (Split-Path $exe) -PassThru
  Start-Sleep -Seconds 30
  $p.Refresh()
  if ($p.MainWindowHandle -ne [IntPtr]::Zero) { [CWShot]::ShowWindow($p.MainWindowHandle, 3) | Out-Null; [CWShot]::SetForegroundWindow($p.MainWindowHandle) | Out-Null }
  Start-Sleep -Seconds 14
  [CWShot]::Shot((Join-Path $check "$name.png"))
  if ($tests) {
    $out = Join-Path $check "tests-$name"; New-Item -ItemType Directory -Force -Path $out | Out-Null
    python (Join-Path $here "tests.py") $out 2>&1 | ForEach-Object { Write-Host $_ }
    Start-Sleep -Seconds 3
    $p.Refresh()
    if ($p.HasExited) { Add-Content (Join-Path $out "results.txt") "FAIL  CW Studio closed during the tests" }
    [CWShot]::Shot((Join-Path $check "$name-after-tests.png"))
  }
  $p.Refresh()
  if (-not $p.HasExited) { $p.CloseMainWindow() | Out-Null; if (-not $p.WaitForExit(25000)) { Add-Content (Join-Path $check "screens.txt") "$name did not close by itself"; Stop-Process -Id $p.Id -Force } }
  Get-Process obs64,obs-browser-page -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
  Start-Sleep -Seconds 5
}
function Set-Res([int]$w, [int]$h) { $r = [CWShot]::Res($w, $h); $b = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds; Write-Host "Screen ${w}x${h}: result $r, now $($b.Width)x$($b.Height)"; Add-Content (Join-Path $check "screens.txt") "${w}x${h}: result $r, now $($b.Width)x$($b.Height)"; return $r }
python -m pip install --quiet websocket-client 2>&1 | Out-Null

# 1. full-HD screen, like the test PC (must look exactly as before)
Set-Res 1920 1080 | Out-Null
Run-CW "1-fullhd" -tests
# 2. the laptop's screen, with the settings made on the full-HD screen (like the copied test-PC settings)
$r = Set-Res 1366 768
if ($r -ne 0) { $r = Set-Res 1360 768 }
Run-CW "2-laptop-copied-settings"
# 3. the laptop's screen with brand-new settings, and all the service tests
Set-Content -Path (Join-Path $cfg "user.ini") -Value $userIni
# who still holds the first link port (a test-machine leftover); use another port for this run
netstat -ano | Select-String ":4466" | ForEach-Object { Add-Content (Join-Path $check "screens.txt") "port 4466: $_" }
[IO.File]::WriteAllText((Join-Path $wsdir "config.json"), '{"alerts_enabled":false,"auth_required":true,"first_load":false,"server_enabled":true,"server_password":"cwcheck1234","server_port":4477}', (New-Object System.Text.UTF8Encoding $false))
$env:CW_PORT = "4477"
Run-CW "3-laptop-new-settings" -tests
# 4. back on full-HD with the laptop's settings: nothing should be stuck small
Set-Res 1920 1080 | Out-Null
Run-CW "4-fullhd-again"

$crashes = Join-Path $src "config\cw-studio\crashes"
if (Test-Path $crashes) { Copy-Item "$crashes\*" $check -ErrorAction SilentlyContinue }
Copy-Item -Path (Join-Path $src "config\cw-studio\logs\*") -Destination $check -ErrorAction SilentlyContinue
Get-ChildItem $check -Recurse | ForEach-Object { Write-Host "  $($_.FullName.Substring($check.Length)) $($_.Length)" }
