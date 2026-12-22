#!/usr/bin/env bash
# One-command installer and updater for Demo Pilot (Linux and macOS). Run it again to update.
#
#   curl -fsSL https://raw.githubusercontent.com/eydamson-dev/demo-pilot/main/install.sh | bash
#
# It adds the marketplace to Claude Code, installs the plugin, and downloads the browser and the
# panel app (about 300 MB, kept outside your projects). From a clone, "bash install.sh" installs
# that clone instead of GitHub.
#
# Environment:
#   DEMO_PILOT_SOURCE      marketplace source: a GitHub repo, URL or folder (default eydamson-dev/demo-pilot)
#   DEMO_PILOT_SKIP_SETUP=1  install the plugin only; the first demo downloads the rest
#   DEMO_PILOT_HOME        where the browser and panel app go (default: your cache folder)
#   DEMO_PILOT_WITH_VOICE=1  also install AI Talks, for demos by voice (Linux; optional)
set -euo pipefail

log() { printf '==> %s\n' "$*" >&2; }
die() { printf 'error: %s\n' "$*" >&2; exit 1; }

# Everything runs from main, so a cut-off download never runs halfway.
main() {
MARKET="eydamson"
PLUGIN="demo-pilot@$MARKET"

command -v node >/dev/null 2>&1 || die "Node.js 20 or newer is needed: https://nodejs.org"
node -e 'process.exit(+process.versions.node.split(".")[0] >= 20 ? 0 : 1)' \
  || die "Node.js 20 or newer is needed (found $(node -v))"
command -v claude >/dev/null 2>&1 \
  || die "Claude Code is not on PATH. Install it first: https://claude.com/claude-code"

script_dir=""
if [[ -n "${BASH_SOURCE[0]:-}" && -f "${BASH_SOURCE[0]}" ]]; then
  script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
fi
if [[ -n "${DEMO_PILOT_SOURCE:-}" ]]; then
  SOURCE="$DEMO_PILOT_SOURCE"
elif [[ -n "$script_dir" && -f "$script_dir/.claude-plugin/marketplace.json" ]]; then
  SOURCE="$script_dir"
  log "using the clone in $SOURCE"
else
  SOURCE="eydamson-dev/demo-pilot"
fi

markets="$(claude plugin marketplace list --json 2>/dev/null || echo '[]')"
location() {
  printf '%s' "$markets" | node -e '
    let s = ""; process.stdin.on("data", d => (s += d)).on("end", () => {
      let list = []; try { list = JSON.parse(s) } catch {}
      const m = list.find(x => x.name === process.argv[1]);
      process.stdout.write(m ? (m.installLocation || "-") : "");
    });' "$MARKET"
}

if [[ -n "$(location)" ]]; then
  log "updating the $MARKET marketplace"
  claude plugin marketplace update "$MARKET" >/dev/null
else
  log "adding the $MARKET marketplace from $SOURCE"
  claude plugin marketplace add "$SOURCE" >/dev/null
  markets="$(claude plugin marketplace list --json)"
fi

if claude plugin list --json 2>/dev/null | grep -q "\"$PLUGIN\""; then
  log "updating the plugin"
  claude plugin update "$PLUGIN" >/dev/null || true
else
  log "installing the plugin"
  claude plugin install "$PLUGIN" >/dev/null
fi

ROOT="$(location)"
if [[ "${DEMO_PILOT_SKIP_SETUP:-}" == "1" ]]; then
  log "skipped the browser download; the first demo does it"
elif [[ -n "$ROOT" && -f "$ROOT/plugin/bin/demo-pilot.cjs" ]]; then
  log "downloading the browser and the panel app (once per computer)"
  node "$ROOT/plugin/bin/demo-pilot.cjs" setup
else
  log "could not find the plugin's files; the first demo downloads the browser instead"
fi

if [[ "${DEMO_PILOT_WITH_VOICE:-}" == "1" ]]; then
  if [[ "$(uname -s)" == "Linux" ]]; then
    log "installing AI Talks for voice"
    curl -fsSL https://github.com/eydamson-dev/ai-talks/releases/latest/download/install.sh | bash \
      || log "warning: AI Talks did not install; Demo Pilot works without it"
  else
    log "AI Talks is not available on macOS yet; skipped voice"
  fi
fi

log "Demo Pilot is installed."
log "Next: start your app, restart Claude Code in your project, and type:  /demo-pilot:demo"
log "      (or just say: demo my latest changes)"
log "To update later, run the same command again."
}

main "$@"
exit
