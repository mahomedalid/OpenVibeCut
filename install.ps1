# Installs the latest OpenVibeCut release on Windows. Run it again to update.
# Written for "irm <url> | iex", so it never calls exit: that would close the person's terminal.
& {
  $ErrorActionPreference = 'Stop'
  $ProgressPreference = 'SilentlyContinue'
  [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

  $repo = 'https://github.com/manoswe/OpenVibeCut'
  $root = Join-Path $HOME '.openvibecut'
  $app = Join-Path $root 'app'
  $bin = Join-Path $HOME '.local\bin'
  # Windows' own tar. The one Git installs reads "C:" as the name of another computer.
  $tar = Join-Path $env:SystemRoot 'System32\tar.exe'

  function Fail($message) { throw "OpenVibeCut: $message" }

  if (-not (Get-Command node -ErrorAction SilentlyContinue)) { Fail 'install Node 22.18 or newer from https://nodejs.org, then run this again.' }
  $version = [version]((& node -p 'process.versions.node').Trim())
  if ($version -lt [version]'22.18.0') { Fail "Node $version is too old. 22.18 or newer is needed." }
  if (-not (Get-Command npm.cmd -ErrorAction SilentlyContinue)) { Fail 'npm is missing.' }
  if (-not (Test-Path $tar)) { Fail 'tar is missing. Windows 10 version 1803 or newer is needed.' }

  New-Item -ItemType Directory -Force $root | Out-Null
  $new = Join-Path $root ('new.' + [IO.Path]::GetRandomFileName())
  New-Item -ItemType Directory -Force $new | Out-Null
  try {
    $source = $env:OPENVIBECUT_SOURCE
    if (-not $source) {
      $release = Invoke-RestMethod 'https://api.github.com/repos/manoswe/OpenVibeCut/releases/latest' -Headers @{ 'User-Agent' = 'openvibecut-installer' }
      $source = "$repo/archive/refs/tags/$($release.tag_name).tar.gz"
      Write-Host "Downloading OpenVibeCut $($release.tag_name)..."
    } else { Write-Host 'Downloading OpenVibeCut...' }

    $archive = $source
    if ($source -match '^https?://') {
      $archive = Join-Path $new 'source.tar.gz'
      Invoke-WebRequest $source -OutFile $archive -UseBasicParsing
    }
    & $tar -xzf $archive -C $new --strip-components=1
    if ($LASTEXITCODE -ne 0) { Fail 'could not unpack the download.' }
    Remove-Item (Join-Path $new 'source.tar.gz') -ErrorAction SilentlyContinue

    Write-Host 'Installing (a few minutes the first time)...'
    Push-Location $new
    try {
      & npm.cmd ci --no-audit --no-fund --loglevel=error
      if ($LASTEXITCODE -ne 0) { Fail 'npm could not install what the app needs.' }
      & npm.cmd run --silent build
      if ($LASTEXITCODE -ne 0) { Fail 'the app did not build.' }
    } finally { Pop-Location }

    # Styles you cloned live inside the app folder: carry them into the new one.
    $styles = Join-Path $app 'styles'
    if (Test-Path $styles) {
      foreach ($style in Get-ChildItem $styles -Directory) {
        $kept = Join-Path $new "styles\$($style.Name)"
        if (-not (Test-Path $kept)) { Copy-Item $style.FullName $kept -Recurse }
      }
    }

    $previous = Join-Path $root 'previous'
    if (Test-Path $previous) { Remove-Item $previous -Recurse -Force }
    if (Test-Path $app) {
      # One rename, so it either moves whole or not at all. Windows refuses while the app is running.
      try { [IO.Directory]::Move($app, $previous) }
      catch { Fail 'the app is in use. Stop OpenVibeCut (close its window, or run "openvibecut stop"), end any "node" process left over, then run this again.' }
    }
    [IO.Directory]::Move($new, $app)
  } finally {
    if (Test-Path $new) { Remove-Item $new -Recurse -Force -ErrorAction SilentlyContinue }
  }

  New-Item -ItemType Directory -Force $bin | Out-Null
  $launcher = @'
@echo off
rem "openvibecut" opens your videos; "openvibecut update" gets the newest version.
if /i "%~1"=="update" (powershell -NoProfile -ExecutionPolicy Bypass -Command "irm https://raw.githubusercontent.com/manoswe/OpenVibeCut/main/install.ps1 | iex" & exit /b)
if "%~1"=="" goto home
node "%USERPROFILE%\.openvibecut\app\src\cli.ts" %*
exit /b
:home
echo OpenVibeCut: open http://127.0.0.1:4500 (Ctrl+C to stop)
node "%USERPROFILE%\.openvibecut\app\src\cli.ts" home "%USERPROFILE%\OpenVibeCut"
'@
  Set-Content (Join-Path $bin 'openvibecut.cmd') $launcher -Encoding Ascii

  # Puts the command on your PATH. Read and written unexpanded, so entries like %USERPROFILE% stay as they are.
  $key = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey('Environment', $true)
  $path = [string]$key.GetValue('Path', '', 'DoNotExpandEnvironmentNames')
  if (($path -split ';') -notcontains $bin) {
    $key.SetValue('Path', (($path.TrimEnd(';'), $bin | Where-Object { $_ }) -join ';'), 'ExpandString')
    # Setting any variable this way tells Windows to reread them, so new terminals see the PATH.
    [Environment]::SetEnvironmentVariable('OPENVIBECUT_PATH_SET', $null, 'User')
  }
  $key.Close()
  if (($env:Path -split ';') -notcontains $bin) { $env:Path = "$env:Path;$bin" }

  # Adds the /openvibecut command to Claude Code and Codex, whichever are on this computer.
  Write-Host ''
  & node (Join-Path $app 'src\cli.ts') install
  if ($LASTEXITCODE -ne 0) { Write-Host 'Could not add the agent command. Run later: openvibecut install' }

  Write-Host ''
  Write-Host "Installed. Your videos are kept in $(Join-Path $HOME 'OpenVibeCut')."
  Write-Host 'Start it with:  openvibecut'
}
