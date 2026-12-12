#!/usr/bin/env bash
# Installs the latest OpenVibeCut release on macOS and Linux. Run it again to update.
# Windows uses install.ps1.
set -euo pipefail

REPO="https://github.com/manoswe/OpenVibeCut"
SOURCE="${OPENVIBECUT_SOURCE:-}"
ROOT="$HOME/.openvibecut"
APP="$ROOT/app"
BIN="$HOME/.local/bin"

fail() { echo "OpenVibeCut: $1" >&2; exit 1; }

command -v node >/dev/null || fail "install Node 22.18 or newer from https://nodejs.org, then run this again."
node -e 'const [a, b] = process.versions.node.split(".").map(Number); process.exit(a > 22 || (a === 22 && b >= 18) ? 0 : 1)' || fail "Node $(node -v) is too old. 22.18 or newer is needed."
command -v npm >/dev/null || fail "npm is missing."

# GitHub sends /releases/latest on to the newest release's tag.
if [ -z "$SOURCE" ]; then
  LATEST="$(curl -fsSLI -o /dev/null -w '%{url_effective}' "$REPO/releases/latest")" || fail "could not reach GitHub."
  case "$LATEST" in
    */releases/tag/*) SOURCE="$REPO/archive/refs/tags/${LATEST##*/}.tar.gz" ;;
    *) fail "could not find the latest release." ;;
  esac
  echo "Latest release: ${LATEST##*/}"
fi

mkdir -p "$ROOT"
NEW="$(mktemp -d "$ROOT/new.XXXXXX")"
trap 'rm -rf "$NEW"' EXIT

echo "Downloading OpenVibeCut..."
case "$SOURCE" in
  http*) curl -fsSL "$SOURCE" | tar -xz -C "$NEW" --strip-components=1 ;;
  *) tar -xzf "$SOURCE" -C "$NEW" --strip-components=1 ;;
esac

echo "Installing (a few minutes the first time)..."
(cd "$NEW" && npm ci --no-audit --no-fund --loglevel=error && npm run --silent build)

# Styles you cloned live inside the app folder: carry them into the new one.
if [ -d "$APP/styles" ]; then
  for style in "$APP"/styles/*/; do
    [ -d "$style" ] || continue
    [ -e "$NEW/styles/$(basename "$style")" ] || cp -R "${style%/}" "$NEW/styles/"
  done
fi

rm -rf "$ROOT/previous"
[ ! -d "$APP" ] || mv "$APP" "$ROOT/previous"
mv "$NEW" "$APP"
trap - EXIT

mkdir -p "$BIN"
cat > "$BIN/openvibecut" <<'LAUNCHER'
#!/usr/bin/env bash
# "openvibecut" opens your videos; "openvibecut update" gets the newest version.
APP="$HOME/.openvibecut/app"
case "${1:-}" in
  update) exec bash "$APP/install.sh" ;;
  "") echo "OpenVibeCut: open http://127.0.0.1:4500 (Ctrl+C to stop)"; exec node "$APP/src/cli.ts" home "$HOME/OpenVibeCut" ;;
  *) exec node "$APP/src/cli.ts" "$@" ;;
esac
LAUNCHER
chmod +x "$BIN/openvibecut"

# Adds the /openvibecut command to Claude Code and Codex, whichever are on this computer.
echo
node "$APP/src/cli.ts" install || echo "Could not add the agent command. Run later: $BIN/openvibecut install"

echo
echo "Installed. Your videos are kept in $HOME/OpenVibeCut."
case ":$PATH:" in
  *":$BIN:"*) echo "Start it with:  openvibecut" ;;
  *) echo "Add $BIN to your PATH, or start it with:  $BIN/openvibecut" ;;
esac
