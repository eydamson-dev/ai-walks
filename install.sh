#!/usr/bin/env bash
# One-command installer and updater for AI Walks (Linux and macOS). Run it again to update.
#
#   curl -fsSL https://raw.githubusercontent.com/eydamson-dev/ai-walks/main/install.sh | bash
#
# It adds the marketplace to Claude Code, installs the plugin, and downloads the browser and the
# panel app (300 to 500 MB, kept outside your projects). From a clone, "bash install.sh" installs
# that clone instead of GitHub.
#
# Environment:
#   AI_WALKS_SOURCE      marketplace source: a GitHub repo, URL or folder (default eydamson-dev/ai-walks)
#   AI_WALKS_SKIP_SETUP=1  install the plugin only; the first demo downloads the rest
#   AI_WALKS_HOME        where the browser and panel app go (default: your cache folder)
#   AI_WALKS_WITH_VOICE=1  also install AI Talks, for demos by voice (Linux; optional)
set -euo pipefail

log() { printf '==> %s\n' "$*" >&2; }
die() { printf 'error: %s\n' "$*" >&2; exit 1; }

# Everything runs from main, so a cut-off download never runs halfway.
main() {
MARKET="eydamson"
PLUGIN="ai-walks@$MARKET"

command -v node >/dev/null 2>&1 || die "Node.js 22.12 or newer is needed: https://nodejs.org"
node -v >/dev/null 2>&1 || die "Node.js is installed but does not start: $(node -v 2>&1 | head -n 1)
On a bare Debian or Ubuntu, this usually fixes it: sudo apt-get install -y libatomic1"
node -e 'const [a, b] = process.versions.node.split(".").map(Number); process.exit(a > 22 || (a === 22 && b >= 12) ? 0 : 1)' \
  || die "Node.js 22.12 or newer is needed (found $(node -v))"
# Claude Code's installer puts it here without adding the folder to PATH (Ubuntu adds it at the next login).
if ! command -v claude >/dev/null 2>&1 && [[ -x "$HOME/.local/bin/claude" ]]; then PATH="$HOME/.local/bin:$PATH"; fi
command -v claude >/dev/null 2>&1 \
  || die "Claude Code is not on PATH. Install it first: https://claude.com/claude-code"

script_dir=""
if [[ -n "${BASH_SOURCE[0]:-}" && -f "${BASH_SOURCE[0]}" ]]; then
  script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
fi
if [[ -n "${AI_WALKS_SOURCE:-}" ]]; then
  SOURCE="$AI_WALKS_SOURCE"
elif [[ -n "$script_dir" && -f "$script_dir/.claude-plugin/marketplace.json" ]]; then
  SOURCE="$script_dir"
  log "using the clone in $SOURCE"
else
  SOURCE="eydamson-dev/ai-walks"
  command -v git >/dev/null 2>&1 || die "Git is needed to download the plugin: https://git-scm.com/downloads"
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
if [[ "${AI_WALKS_SKIP_SETUP:-}" == "1" ]]; then
  log "skipped the browser download; the first demo does it"
elif [[ -n "$ROOT" && -f "$ROOT/plugin/bin/ai-walks.cjs" ]]; then
  log "downloading the browser and the panel app (once per computer)"
  node "$ROOT/plugin/bin/ai-walks.cjs" setup \
    || die "the plugin is installed, but something above is missing on this computer. Fix it, then run this command again."
else
  log "could not find the plugin's files; the first demo downloads the browser instead"
fi

if [[ "${AI_WALKS_WITH_VOICE:-}" == "1" ]]; then
  if [[ "$(uname -s)" == "Linux" ]]; then
    log "installing AI Talks for voice"
    curl -fsSL https://github.com/eydamson-dev/ai-talks/releases/latest/download/install.sh | bash \
      || log "warning: AI Talks did not install (see above); AI Walks works without it"
  else
    log "AI Talks is not available on macOS yet; skipped voice"
  fi
fi

log "AI Walks is installed."
log "Next: start your app, restart Claude Code in your project, and type:  /ai-walks:demo"
log "      (or just say: demo my latest changes)"
log "To update later, run the same command again."
}

main "$@"
exit
