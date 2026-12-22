# Removes AI Walks (Windows): the plugin, the marketplace, and the downloaded browser and panel app.
# Your projects' settings files and demo notes are left alone.
#
#   powershell -NoProfile -ExecutionPolicy Bypass -Command "irm https://raw.githubusercontent.com/eydamson-dev/ai-walks/main/uninstall.ps1 -UseBasicParsing | iex"

& {
  function Log($m) { Write-Host "==> $m" }
  # Claude Code's installer puts it here without always adding the folder to PATH.
  if (-not (Get-Command claude -ErrorAction SilentlyContinue) -and (Test-Path (Join-Path $HOME ".local\bin\claude.exe"))) { $env:PATH += ";" + (Join-Path $HOME ".local\bin") }
  if (Get-Command claude -ErrorAction SilentlyContinue) {
    claude plugin uninstall ai-walks@eydamson 2>$null | Out-Null
    if ($LASTEXITCODE -eq 0) { Log "removed the plugin" } else { Log "the plugin was not installed" }
    if ((claude plugin list --json 2>$null | Out-String) -match '@eydamson"') {
      Log "kept the eydamson marketplace: other plugins use it"
    } else {
      claude plugin marketplace remove eydamson 2>$null | Out-Null
      if ($LASTEXITCODE -eq 0) { Log "removed the eydamson marketplace" }
    }
  }
  # Claude Code keeps a copy of a removed plugin for a while: delete ours.
  $claudeDir = if ($env:CLAUDE_CONFIG_DIR) { $env:CLAUDE_CONFIG_DIR } else { Join-Path $HOME ".claude" }
  $cache = Join-Path $claudeDir "plugins\cache\eydamson"
  if (Test-Path (Join-Path $cache "ai-walks")) { Remove-Item -Recurse -Force (Join-Path $cache "ai-walks") -ErrorAction SilentlyContinue }
  if ((Test-Path $cache) -and -not (Get-ChildItem -Force $cache)) { Remove-Item -Force $cache }
  $local = if ($env:LOCALAPPDATA) { $env:LOCALAPPDATA } else { Join-Path $HOME "AppData\Local" }
  $runtime = if ($env:AI_WALKS_HOME) { $env:AI_WALKS_HOME } else { Join-Path $local "ai-walks" }
  $pkg = Join-Path $runtime "package.json"
  if ((Test-Path $pkg) -and ((Get-Content $pkg -Raw) -match '"ai-walks-runtime"')) {
    # A demo that is still open keeps its files locked: close our own browser and panels (nothing else runs from there).
    $inside = (Resolve-Path $runtime).Path.TrimEnd("\") + "\"
    $open = @(Get-Process | Where-Object { $_.Path -and $_.Path.StartsWith($inside, [StringComparison]::OrdinalIgnoreCase) })
    if ($open) { Log "closing the open demo"; $open | Stop-Process -Force -ErrorAction SilentlyContinue; Start-Sleep 2 }
    # package.json goes last: it is how a second run recognises the folder.
    Get-ChildItem -Force $runtime | Where-Object { $_.Name -ne "package.json" } | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
    if (Get-ChildItem -Force $runtime | Where-Object { $_.Name -ne "package.json" }) {
      Log "could not delete everything in ${runtime}: a file is in use. Close Claude Code and run this again."
    } else {
      Remove-Item -Recurse -Force $runtime
      Log "deleted $runtime"
    }
  } elseif (Test-Path $runtime) {
    Log "left $runtime alone: it does not look like AI Walks's runtime"
  }
  Log "AI Walks is removed. Restart Claude Code."
}
