# One-command installer and updater for Demo Pilot (Windows). Run it again to update.
#
#   powershell -NoProfile -ExecutionPolicy Bypass -Command "irm https://raw.githubusercontent.com/eydamson-dev/demo-pilot/main/install.ps1 -UseBasicParsing | iex"
#
# It adds the marketplace to Claude Code, installs the plugin, and downloads the browser and the
# panel app (about 300 MB, kept outside your projects). From a clone, ".\install.ps1" installs
# that clone instead of GitHub.
#
# Environment: DEMO_PILOT_SOURCE, DEMO_PILOT_SKIP_SETUP=1, DEMO_PILOT_HOME, DEMO_PILOT_WITH_VOICE=1 (see install.sh).

& {
  $ErrorActionPreference = "Stop"
  function Log($m) { Write-Host "==> $m" }
  function Die($m) { Write-Host "error: $m" -ForegroundColor Red; exit 1 }

  $Market = "eydamson"
  $Plugin = "demo-pilot@$Market"

  if (-not (Get-Command node -ErrorAction SilentlyContinue)) { Die "Node.js 20 or newer is needed: https://nodejs.org" }
  $major = [int]((node -p "process.versions.node.split('.')[0]") | Out-String).Trim()
  if ($major -lt 20) { Die "Node.js 20 or newer is needed (found $(node -v))" }
  if (-not (Get-Command claude -ErrorAction SilentlyContinue)) { Die "Claude Code is not on PATH. Install it first: https://claude.com/claude-code" }

  $here = if ($PSCommandPath) { Split-Path -Parent $PSCommandPath } else { "" }
  if ($env:DEMO_PILOT_SOURCE) { $Source = $env:DEMO_PILOT_SOURCE }
  elseif ($here -and (Test-Path (Join-Path $here ".claude-plugin\marketplace.json"))) { $Source = $here; Log "using the clone in $Source" }
  else { $Source = "eydamson-dev/demo-pilot" }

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
  $cli = if ($m -and $m.installLocation) { Join-Path $m.installLocation "plugin\bin\demo-pilot.cjs" } else { "" }
  if ($env:DEMO_PILOT_SKIP_SETUP -eq "1") { Log "skipped the browser download; the first demo does it" }
  elseif ($cli -and (Test-Path $cli)) {
    Log "downloading the browser and the panel app (once per computer)"
    node $cli setup
    if ($LASTEXITCODE -ne 0) { Die "setup failed; the first demo will try again" }
  } else { Log "could not find the plugin's files; the first demo downloads the browser instead" }

  if ($env:DEMO_PILOT_WITH_VOICE -eq "1") {
    Log "installing AI Talks for voice"
    try { irm https://github.com/eydamson-dev/ai-talks/releases/latest/download/install.ps1 -UseBasicParsing | iex }
    catch { Log "warning: AI Talks did not install; Demo Pilot works without it" }
  }

  Log "Demo Pilot is installed."
  Log "Next: start your app, restart Claude Code in your project, and type:  /demo-pilot:demo"
  Log "      (or just say: demo my latest changes)"
  Log "To update later, run the same command again."
}
