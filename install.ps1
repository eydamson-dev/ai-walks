# One-command installer and updater for AI Walks (Windows). Run it again to update.
#
#   powershell -NoProfile -ExecutionPolicy Bypass -Command "irm https://raw.githubusercontent.com/eydamson-dev/ai-walks/main/install.ps1 -UseBasicParsing | iex"
#
# It adds the marketplace to Claude Code, installs the plugin, and downloads the browser and the
# panel app (300 to 500 MB, kept outside your projects). From a clone, ".\install.ps1" installs
# that clone instead of GitHub.
#
# Environment: AI_WALKS_SOURCE, AI_WALKS_SKIP_SETUP=1, AI_WALKS_HOME, AI_WALKS_WITH_VOICE=1 (see install.sh).

& {
  $ErrorActionPreference = "Stop"
  function Log($m) { Write-Host "==> $m" }
  function Die($m) { Write-Host "error: $m" -ForegroundColor Red; exit 1 }

  $Market = "eydamson"
  $Plugin = "ai-walks@$Market"

  if (-not (Get-Command node -ErrorAction SilentlyContinue)) { Die "Node.js 22.12 or newer is needed: https://nodejs.org" }
  if ([version](node -p "process.versions.node") -lt [version]"22.12.0") { Die "Node.js 22.12 or newer is needed (found $(node -v))" }
  # Claude Code's installer puts it here without always adding the folder to PATH.
  if (-not (Get-Command claude -ErrorAction SilentlyContinue) -and (Test-Path (Join-Path $HOME ".local\bin\claude.exe"))) { $env:PATH += ";" + (Join-Path $HOME ".local\bin") }
  if (-not (Get-Command claude -ErrorAction SilentlyContinue)) { Die "Claude Code is not on PATH. Install it first: https://claude.com/claude-code" }

  $here = if ($PSCommandPath) { Split-Path -Parent $PSCommandPath } else { "" }
  if ($env:AI_WALKS_SOURCE) { $Source = $env:AI_WALKS_SOURCE }
  elseif ($here -and (Test-Path (Join-Path $here ".claude-plugin\marketplace.json"))) { $Source = $here; Log "using the clone in $Source" }
  else {
    $Source = "eydamson-dev/ai-walks"
    if (-not (Get-Command git -ErrorAction SilentlyContinue)) { Die "Git is needed to download the plugin: https://git-scm.com/downloads" }
  }

  function Find-Market {
    $json = (claude plugin marketplace list --json 2>$null | Out-String)
    try { return (ConvertFrom-Json $json) | Where-Object { $_.name -eq $Market } | Select-Object -First 1 } catch { return $null }
  }

  if (Find-Market) {
    Log "updating the $Market marketplace"
    claude plugin marketplace update $Market | Out-Null
  } else {
    Log "adding the $Market marketplace from $Source"
    claude plugin marketplace add $Source | Out-Null
    if ($LASTEXITCODE -ne 0) { Die "could not add the marketplace" }
  }

  if ((claude plugin list --json 2>$null | Out-String) -match [regex]::Escape("`"$Plugin`"")) {
    Log "updating the plugin"
    claude plugin update $Plugin | Out-Null
  } else {
    Log "installing the plugin"
    claude plugin install $Plugin | Out-Null
    if ($LASTEXITCODE -ne 0) { Die "could not install the plugin" }
  }

  $m = Find-Market
  $cli = if ($m -and $m.installLocation) { Join-Path $m.installLocation "plugin\bin\ai-walks.cjs" } else { "" }
  if ($env:AI_WALKS_SKIP_SETUP -eq "1") { Log "skipped the browser download; the first demo does it" }
  elseif ($cli -and (Test-Path $cli)) {
    Log "downloading the browser and the panel app (once per computer)"
    node $cli setup
    if ($LASTEXITCODE -ne 0) { Die "the plugin is installed, but something above is missing on this computer. Fix it, then run this command again." }
  } else { Log "could not find the plugin's files; the first demo downloads the browser instead" }

  if ($env:AI_WALKS_WITH_VOICE -eq "1") {
    Log "installing AI Talks for voice"
    try { irm https://github.com/eydamson-dev/ai-talks/releases/latest/download/install.ps1 -UseBasicParsing | iex }
    catch {
      Write-Host $_.Exception.Message
      Log "warning: AI Talks did not install (see above); AI Walks works without it"
    }
  }

  Log "AI Walks is installed."
  Log "Next: start your app, restart Claude Code in your project, and type:  /ai-walks:demo"
  Log "      (or just say: demo my latest changes)"
  Log "To update later, run the same command again."
}
