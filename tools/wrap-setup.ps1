# Builds the Kanvaz setup window and attaches the NSIS installer to it.
# Run on a Windows runner after electron-builder, from the repo root:
#   pwsh tools/wrap-setup.ps1 -Version 9.8.9 [-SmokeFatal]
#
# Result in dist/:
#   Kanvaz-Setup-<v>.exe          the setup window with the installer attached (main download)
#   Kanvaz-Setup-<v>-classic.exe  the plain NSIS installer, kept as a fallback
#   latest.yml                    rewritten so the updater's hash and size match the main file
# The space-named file electron-builder wrote ("Kanvaz Setup <v>.exe") is removed so a later
# rename to dashes can never overwrite the main file with the classic one.
#
# The smoke test installs into a throwaway folder on the runner and removes it again. It is
# for disposable CI machines only. Never run it on a real PC.

param(
  [Parameter(Mandatory = $true)][string]$Version,
  [string]$Dist = 'dist',
  [switch]$SmokeFatal
)

$ErrorActionPreference = 'Stop'
function Fail($m) { Write-Host "ERROR: $m"; exit 1 }

Write-Host '--- build the setup window'
# The setup window shows the real version, so the build is told which one it is for.
$env:KZ_APP_VERSION = $Version
cargo build --release --manifest-path setup/stub/Cargo.toml
if ($LASTEXITCODE -ne 0) { Fail 'cargo build failed' }
$stub = (Resolve-Path 'setup/stub/target/release/kanvaz-setup.exe').Path

$nsis = Join-Path $Dist "Kanvaz Setup $Version.exe"
if (-not (Test-Path $nsis)) { Fail "missing $nsis" }
$unpacked = Join-Path $Dist 'win-unpacked'
if (-not (Test-Path $unpacked)) { Fail "missing $unpacked (needed for the installed size)" }

$installed = (Get-ChildItem $unpacked -Recurse -File | Measure-Object -Property Length -Sum).Sum
Write-Host "installed size: $installed bytes"

$classic = Join-Path $Dist "Kanvaz-Setup-$Version-classic.exe"
$main = Join-Path $Dist "Kanvaz-Setup-$Version.exe"
Copy-Item $nsis $classic -Force

Write-Host '--- attach the installer'
# The setup program is a windowed program, so the call operator would not wait for it.
$pk = Start-Process -FilePath $stub -ArgumentList @('--pack', "`"$stub`"", "`"$((Resolve-Path $classic).Path)`"", "`"$((Join-Path (Resolve-Path $Dist).Path (Split-Path $main -Leaf)))`"", "$installed") -Wait -PassThru
if ($pk.ExitCode -ne 0) { Fail "pack failed with exit code $($pk.ExitCode)" }
if (-not (Test-Path $main)) { Fail 'pack made no file' }
Write-Host ('packed: {0:N0} bytes' -f (Get-Item $main).Length)
Remove-Item $nsis -Force
$nsisMap = "$nsis.blockmap"
if (Test-Path $nsisMap) { Remove-Item $nsisMap -Force }

Write-Host '--- verify the attached installer'
$p = Start-Process -FilePath $main -ArgumentList '--verify' -Wait -PassThru
if ($p.ExitCode -ne 0) { Fail "--verify exit code $($p.ExitCode)" }
$v = Start-Process -FilePath $main -ArgumentList '--version' -Wait -PassThru
if ($v.ExitCode -ne 0) { Fail "--version exit code $($v.ExitCode)" }
Write-Host 'attached installer is intact'

Write-Host '--- rewrite latest.yml for the main file'
$yml = Join-Path $Dist 'latest.yml'
if (Test-Path $yml) {
  node tools/rewrite-latest.js $yml "Kanvaz-Setup-$Version.exe" $main
  if ($LASTEXITCODE -ne 0) { Fail 'could not rewrite latest.yml' }
} else {
  Write-Host 'no latest.yml in this build, skipped'
}

Write-Host '--- installer audit (disposable runner only)'
$failures = New-Object System.Collections.ArrayList
function Check($name, $ok, $detail) {
  if ($ok) { Write-Host "  PASS  $name" } else { Write-Host "  FAIL  $name  $detail"; [void]$failures.Add($name) }
}
$desktop = Join-Path ([Environment]::GetFolderPath('Desktop')) 'Kanvaz.lnk'
$startMenu = Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs\Kanvaz.lnk'
$doctorLink = Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs\Kanvaz Doctor.lnk'
function ProgIds { @(Get-ChildItem 'HKCU:\Software\Classes' -ErrorAction SilentlyContinue | Where-Object { $_.PSChildName -like 'Kanvaz.*' }) }
function UninstallEntry { @(Get-ChildItem 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall' -ErrorAction SilentlyContinue | Where-Object { (Get-ItemProperty $_.PSPath -ErrorAction SilentlyContinue).DisplayName -like 'Kanvaz*' }) }
function PngDefault { (Get-ItemProperty 'HKCU:\Software\Classes\.png' -ErrorAction SilentlyContinue).'(default)' }
function RunSetup($exe, $argList) { (Start-Process -FilePath $exe -ArgumentList $argList -Wait -PassThru).ExitCode }
function Uninstall($dir) {
  $u = Get-ChildItem $dir -Filter 'Uninstall*.exe' -ErrorAction SilentlyContinue | Select-Object -First 1
  if (-not $u) { return $false }
  [void](Start-Process -FilePath $u.FullName -ArgumentList @('/S', '/currentuser') -Wait -PassThru)
  for ($n = 0; $n -lt 60 -and (Test-Path (Join-Path $dir 'Kanvaz.exe')); $n++) { Start-Sleep -Seconds 1 }
  return -not (Test-Path (Join-Path $dir 'Kanvaz.exe'))
}
$dirs = @('C:\kz-audit-a', 'C:\kz-audit-b', 'C:\kz audit é')
try {
  foreach ($d in $dirs) { if (Test-Path $d) { Remove-Item $d -Recurse -Force } }
  $pngBefore = PngDefault

  # A. a default silent install does what the window promises
  $a = $dirs[0]
  $code = RunSetup $main @('/S', '/currentuser', "/D=$a")
  Check 'default install exits 0' ($code -eq 0) "exit $code"
  Check 'default install: the app is there' (Test-Path (Join-Path $a 'Kanvaz.exe')) ''
  Check 'default install: Desktop shortcut' (Test-Path $desktop) ''
  Check 'default install: Start Menu shortcut' (Test-Path $startMenu) ''
  Check 'default install: Kanvaz Doctor Start Menu entry' (Test-Path $doctorLink) ''
  Check 'default install: Open with entries written' ((ProgIds).Count -ge 5) "found $((ProgIds).Count)"
  Check 'default install: .png default handler untouched' ((PngDefault) -eq $pngBefore) 'Kanvaz became the default for .png'
  Check 'default install: one uninstall entry' ((UninstallEntry).Count -eq 1) "found $((UninstallEntry).Count)"

  # B. an update over it never undoes a choice made earlier
  $code = RunSetup $main @('/S', '/currentuser', '/DESKTOP=0', '/STARTMENU=0', '/ASSOC=0', "/D=$a")
  Check 'unticking on a reinstall exits 0' ($code -eq 0) "exit $code"
  Check 'reinstall with Desktop off removes that shortcut' (-not (Test-Path $desktop)) ''
  Check 'reinstall with Start Menu off removes that shortcut' (-not (Test-Path $startMenu)) ''
  Check 'reinstall with Start Menu off removes the Doctor entry too' (-not (Test-Path $doctorLink)) ''
  $code = RunSetup $main @('/S', '/currentuser', "/D=$a")
  Check 'a later update with no flags exits 0' ($code -eq 0) "exit $code"
  Check 'a later update does not bring the Desktop shortcut back' (-not (Test-Path $desktop)) ''
  Check 'a later update does not bring the Start Menu shortcut back' (-not (Test-Path $startMenu)) ''
  Check 'a later update does not bring the Doctor entry back' (-not (Test-Path $doctorLink)) ''
  Check 'still one uninstall entry after updates' ((UninstallEntry).Count -eq 1) "found $((UninstallEntry).Count)"

  # C. uninstall leaves nothing of ours behind
  $gone = Uninstall $a
  Check 'uninstall removes the app' $gone ''
  Check 'uninstall removes the uninstall entry' ((UninstallEntry).Count -eq 0) "found $((UninstallEntry).Count)"
  Check 'uninstall removes the Open with entries' ((ProgIds).Count -eq 0) "found $((ProgIds).Count)"
  Check 'uninstall leaves .png default as it was' ((PngDefault) -eq $pngBefore) ''

  # D. a folder with a space and a non-English letter
  $c = $dirs[2]
  $code = RunSetup $main @('/S', '/currentuser', '/DESKTOP=0', '/STARTMENU=0', '/ASSOC=0', "/D=$c")
  Check 'folder with a space and a non-English letter installs' (($code -eq 0) -and (Test-Path (Join-Path $c 'Kanvaz.exe'))) "exit $code"
  [void](Uninstall $c)

  # E. a damaged setup file is refused and installs nothing
  $bad = Join-Path $Dist 'damaged-setup.exe'
  Copy-Item $main $bad -Force
  $fs = [IO.File]::Open($bad, 'Open', 'ReadWrite')
  $fs.Seek(-1000000, 'End') | Out-Null
  $byte = $fs.ReadByte(); $fs.Seek(-1, 'Current') | Out-Null; $fs.WriteByte([byte](($byte + 1) % 256)); $fs.Close()
  $vc = (Start-Process -FilePath $bad -ArgumentList '--verify' -Wait -PassThru).ExitCode
  Check 'a damaged file fails --verify' ($vc -ne 0) "exit $vc"
  $b = $dirs[1]
  $code = RunSetup $bad @('/S', '/currentuser', "/D=$b")
  Check 'a damaged file installs nothing' (($code -ne 0) -and -not (Test-Path (Join-Path $b 'Kanvaz.exe'))) "exit $code"
  for ($i = 0; $i -lt 10 -and (Test-Path $bad); $i++) { Remove-Item $bad -Force -ErrorAction SilentlyContinue; if (Test-Path $bad) { Start-Sleep -Milliseconds 500 } }

  # F. nothing is left in the temp folder by the setup program
  $stale = @(Get-ChildItem $env:TEMP -Directory -Filter 'kanvaz-setup-*' -ErrorAction SilentlyContinue)
  Check 'no setup work folders left in temp' ($stale.Count -eq 0) "found $($stale.Count)"
} catch {
  Write-Host "AUDIT ERROR: $($_.Exception.Message)"
  [void]$failures.Add('audit crashed')
} finally {
  foreach ($d in $dirs) { if (Test-Path $d) { Remove-Item $d -Recurse -Force -ErrorAction SilentlyContinue } }
}
if ($failures.Count -eq 0) { Write-Host 'INSTALLER AUDIT PASSED' } else { Write-Host "INSTALLER AUDIT FAILED: $($failures -join '; ')" }
if ($failures.Count -gt 0 -and $SmokeFatal) { exit 1 }
exit 0
