# Removes AI Walks (Windows): the plugin, the marketplace, and the downloaded browser and panel app.
# Your projects' settings files and demo notes are left alone.
#
#   powershell -NoProfile -ExecutionPolicy Bypass -Command "irm https://raw.githubusercontent.com/eydamson-dev/ai-walks/main/uninstall.ps1 -UseBasicParsing | iex"

& {
  function Log($m) { Write-Host "==> $m" }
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
  $local = if ($env:LOCALAPPDATA) { $env:LOCALAPPDATA } else { Join-Path $HOME "AppData\Local" }
  $runtime = if ($env:AI_WALKS_HOME) { $env:AI_WALKS_HOME } else { Join-Path $local "ai-walks" }
  $pkg = Join-Path $runtime "package.json"
  if ((Test-Path $pkg) -and ((Get-Content $pkg -Raw) -match '"ai-walks-runtime"')) {
    Remove-Item -Recurse -Force $runtime
    Log "deleted $runtime"
  } elseif (Test-Path $runtime) {
    Log "left $runtime alone: it does not look like AI Walks's runtime"
  }
  Log "AI Walks is removed. Restart Claude Code."
}
