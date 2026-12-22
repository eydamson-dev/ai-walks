#!/usr/bin/env bash
# Removes AI Walks (Linux and macOS): the plugin, the marketplace, and the downloaded browser and
# panel app. Your projects' settings files and demo notes are left alone.
#
#   curl -fsSL https://raw.githubusercontent.com/eydamson-dev/ai-walks/main/uninstall.sh | bash
set -euo pipefail
log() { printf '==> %s\n' "$*" >&2; }

# The processes whose program is inside the runtime folder.
running() {
  ps -axww -o pid=,args= | P="$RUNTIME/" awk '{ pid = $1; sub(/^ *[0-9]+ +/, ""); if (index($0, ENVIRON["P"]) == 1) print pid }'
}

main() {
if ! command -v claude >/dev/null 2>&1 && [[ -x "$HOME/.local/bin/claude" ]]; then PATH="$HOME/.local/bin:$PATH"; fi
if command -v claude >/dev/null 2>&1; then
  claude plugin uninstall ai-walks@eydamson >/dev/null 2>&1 && log "removed the plugin" || log "the plugin was not installed"
  # Keep the marketplace when it lists other plugins.
  if claude plugin list --json 2>/dev/null | grep -q '@eydamson"'; then
    log "kept the eydamson marketplace: other plugins use it"
  else
    claude plugin marketplace remove eydamson >/dev/null 2>&1 && log "removed the eydamson marketplace" || true
  fi
fi
# Claude Code keeps a copy of a removed plugin for a while: delete ours.
CACHE="${CLAUDE_CONFIG_DIR:-$HOME/.claude}/plugins/cache/eydamson"
rm -rf "$CACHE/ai-walks"
rmdir "$CACHE" 2>/dev/null || true
if [[ -n "${AI_WALKS_HOME:-}" ]]; then RUNTIME="$AI_WALKS_HOME"
elif [[ "$(uname -s)" == "Darwin" ]]; then RUNTIME="$HOME/Library/Caches/ai-walks"
else RUNTIME="${XDG_CACHE_HOME:-$HOME/.cache}/ai-walks"; fi
if [[ -f "$RUNTIME/package.json" ]] && grep -q '"ai-walks-runtime"' "$RUNTIME/package.json"; then
  # A demo that is still open runs from this folder: close our own browser and panels (nothing else runs from there).
  if [[ -n "$(running)" ]]; then
    log "closing the open demo"
    running | xargs kill 2>/dev/null || true
    for _ in 1 2 3 4 5; do [[ -z "$(running)" ]] && break; sleep 1; done
    running | xargs kill -9 2>/dev/null || true
  fi
  rm -rf "$RUNTIME" && log "deleted $RUNTIME"
elif [[ -d "$RUNTIME" ]]; then
  log "left $RUNTIME alone: it does not look like AI Walks's runtime"
fi
if [[ -f /etc/apparmor.d/ai-walks ]]; then
  log "one system file is left, from allowing the browser sandbox. Remove it with:"
  log "  sudo apparmor_parser -R /etc/apparmor.d/ai-walks; sudo rm /etc/apparmor.d/ai-walks"
fi
log "AI Walks is removed. Restart Claude Code."
}

main "$@"
exit
