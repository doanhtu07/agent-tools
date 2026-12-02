#!/usr/bin/env bash
# Playwright MCP — runs the repo-pinned @playwright/mcp against installed Chrome.
# Both Claude Code and OpenCode point at this script, so they share one version.
#
#   pnpm add -Dw @playwright/mcp   # the only dependency
#
# Register once per machine:
#   claude mcp add --scope user playwright -- "$PWD/scripts/run-playwright-mcp.sh"
#
#   # OpenCode: ~/.config/opencode/opencode.jsonc
#   "playwright": {
#     "type": "local",
#     "command": ["/abs/path/to/scripts/run-playwright-mcp.sh"]
#   }
#
# Override the browser with PLAYWRIGHT_MCP_BROWSER (chrome, msedge, firefox, webkit).
# Override the node binary with PLAYWRIGHT_MCP_NODE when editors are launched
# from the GUI and therefore lack your shell PATH.
# Extra args are forwarded, e.g. --isolated or --headless.
set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(dirname "$SCRIPT_DIR")"
BIN="$ROOT/node_modules/.bin/playwright-mcp"

if [ ! -x "$BIN" ]; then
    echo "Error: $BIN not found. Run 'pnpm install' in $ROOT." >&2
    exit 1
fi

# Editors launched from the GUI (Dock, Spotlight, Finder) do not inherit the
# shell's PATH, so a version-managed node (nvm, fnm, volta, asdf) can be
# missing. The pnpm shim execs `node`, so fail loudly instead of guessing at
# an installed version: set PLAYWRIGHT_MCP_NODE to an absolute node binary to
# pin it explicitly.
if ! command -v node >/dev/null 2>&1; then
    if [ -n "${PLAYWRIGHT_MCP_NODE:-}" ]; then
        if [ ! -x "$PLAYWRIGHT_MCP_NODE" ]; then
            echo "Error: PLAYWRIGHT_MCP_NODE is not executable: $PLAYWRIGHT_MCP_NODE" >&2
            exit 127
        fi
        PATH="$(dirname -- "$PLAYWRIGHT_MCP_NODE"):$PATH"
        export PATH
    else
        echo "Error: node not found on PATH." >&2
        echo "GUI-launched editors do not inherit your shell PATH." >&2
        echo "Set PLAYWRIGHT_MCP_NODE to an absolute node binary, e.g.:" >&2
        echo "  PLAYWRIGHT_MCP_NODE=\"\$HOME/.nvm/versions/node/vX.Y.Z/bin/node\"" >&2
        exit 127
    fi
fi

# System Chrome is already installed, so no Chromium download is needed.
BROWSER="${PLAYWRIGHT_MCP_BROWSER:-chrome}"

exec "$BIN" --browser "$BROWSER" "$@"
