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

Write-Host '--- smoke test (disposable runner only)'
$smokeOk = $false
$target = 'C:\kz-smoke'
try {
  if (Test-Path $target) { Remove-Item $target -Recurse -Force }
  $i = Start-Process -FilePath $main -ArgumentList @('/S', '/currentuser', '/DESKTOP=0', '/STARTMENU=0', '/ASSOC=0', "/D=$target") -Wait -PassThru
  Write-Host "silent install exit code: $($i.ExitCode)"
  if ($i.ExitCode -ne 0) { throw "silent install exit code $($i.ExitCode)" }
  $exe = Get-ChildItem $target -Filter 'Kanvaz.exe' -ErrorAction SilentlyContinue | Select-Object -First 1
  if (-not $exe) { throw 'Kanvaz.exe is not in the install folder' }
  $desk = Join-Path ([Environment]::GetFolderPath('Desktop')) 'Kanvaz.lnk'
  $public = Join-Path $env:PUBLIC 'Desktop\Kanvaz.lnk'
  Write-Host ("diagnostics: desktop link here={0}, public desktop link here={1}" -f (Test-Path $desk), (Test-Path $public))
  Get-ChildItem ([Environment]::GetFolderPath('Desktop')) -ErrorAction SilentlyContinue | ForEach-Object { Write-Host ("  desktop item: " + $_.FullName) }
  Get-ChildItem 'HKCU:\Software' -ErrorAction SilentlyContinue | ForEach-Object { $k = Get-ItemProperty $_.PSPath -ErrorAction SilentlyContinue; if ($k -and $k.PSObject.Properties.Name -contains 'OptDESKTOP') { Write-Host ("  install key " + $_.Name + ": OptDESKTOP=" + $k.OptDESKTOP + " OptSTARTMENU=" + $k.OptSTARTMENU + " OptASSOC=" + $k.OptASSOC) } }
  if (Test-Path $desk) { throw 'a desktop shortcut was made although DESKTOP=0' }
  $uninst = Get-ChildItem $target -Filter 'Uninstall*.exe' | Select-Object -First 1
  if (-not $uninst) { throw 'no uninstaller was written' }
  $u = Start-Process -FilePath $uninst.FullName -ArgumentList @('/S', '/currentuser') -Wait -PassThru
  Write-Host "uninstall exit code: $($u.ExitCode)"
  # The NSIS uninstaller copies itself away and returns early, so wait for the folder to go.
  for ($n = 0; $n -lt 60 -and (Test-Path (Join-Path $target 'Kanvaz.exe')); $n++) { Start-Sleep -Seconds 1 }
  if (Test-Path (Join-Path $target 'Kanvaz.exe')) { throw 'Kanvaz.exe is still there after uninstall' }
  $smokeOk = $true
  Write-Host 'SMOKE TEST PASSED: silent install, no shortcuts, uninstall'
} catch {
  Write-Host "SMOKE TEST FAILED: $($_.Exception.Message)"
} finally {
  if (Test-Path $target) { Remove-Item $target -Recurse -Force -ErrorAction SilentlyContinue }
}
if (-not $smokeOk -and $SmokeFatal) { exit 1 }
exit 0
