#!/usr/bin/env bash
# Removes Demo Pilot (Linux and macOS): the plugin, the marketplace, and the downloaded browser and
# panel app. Your projects' settings files and demo notes are left alone.
#
#   curl -fsSL https://raw.githubusercontent.com/eydamson-dev/demo-pilot/main/uninstall.sh | bash
set -euo pipefail
log() { printf '==> %s\n' "$*" >&2; }

main() {
if command -v claude >/dev/null 2>&1; then
  claude plugin uninstall demo-pilot@eydamson >/dev/null 2>&1 && log "removed the plugin" || log "the plugin was not installed"
  # Keep the marketplace when it lists other plugins.
  if claude plugin list --json 2>/dev/null | grep -q '@eydamson"'; then
    log "kept the eydamson marketplace: other plugins use it"
  else
    claude plugin marketplace remove eydamson >/dev/null 2>&1 && log "removed the eydamson marketplace" || true
  fi
fi
if [[ -n "${DEMO_PILOT_HOME:-}" ]]; then RUNTIME="$DEMO_PILOT_HOME"
elif [[ "$(uname -s)" == "Darwin" ]]; then RUNTIME="$HOME/Library/Caches/demo-pilot"
else RUNTIME="${XDG_CACHE_HOME:-$HOME/.cache}/demo-pilot"; fi
if [[ -f "$RUNTIME/package.json" ]] && grep -q '"demo-pilot-runtime"' "$RUNTIME/package.json"; then
  rm -rf "$RUNTIME" && log "deleted $RUNTIME"
elif [[ -d "$RUNTIME" ]]; then
  log "left $RUNTIME alone: it does not look like Demo Pilot's runtime"
fi
log "Demo Pilot is removed. Restart Claude Code."
}

main "$@"
exit
