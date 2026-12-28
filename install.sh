#!/bin/bash
# Installs SelfHostedAdmin on this Mac and starts it now and at every login.
#   curl -fsSL https://raw.githubusercontent.com/Occam-LLC/SelfHostedAdmin/main/install.sh | bash
set -euo pipefail

label=com.occam-llc.selfhostedadmin
directory="$HOME/SelfHostedAdmin"
plist="$HOME/Library/LaunchAgents/$label.plist"
port=43110

fail() {
  echo "$1" >&2
  exit 1
}

has_bun() {
  local version major minor
  version=$("$1" --version 2>/dev/null) || return 1
  IFS=. read -r major minor _ <<<"$version"
  ((major > 1 || (major == 1 && minor >= 5)))
}

port_in_use() {
  nc -z 127.0.0.1 "$port" 2>/dev/null
}

# a function, so that nothing runs before the whole script has arrived
main() {
  [ "$(uname)" = Darwin ] || fail "SelfHostedAdmin needs macOS."
  [ "$(id -u)" != 0 ] || fail "Run this as the user the runners should run as, not as root."
  xcode-select -p >/dev/null 2>&1 || {
    xcode-select --install || true
    fail "Install the command line tools in the window that has opened, then run this again."
  }

  local service
  service="gui/$(id -u)/$label"
  if ! launchctl print "$service" >/dev/null 2>&1 && port_in_use; then
    fail "Port $port is in use, perhaps by a SelfHostedAdmin that was installed another way."
  fi

  local bun
  bun=$(command -v bun || true)
  has_bun "$bun" || bun="$HOME/.bun/bin/bun"
  if ! has_bun "$bun"; then
    curl -fsSL https://bun.sh/install | bash
    has_bun "$bun" || fail "Bun could not be installed."
  fi

  if [ -d "$directory/.git" ]; then
    git -C "$directory" pull --ff-only origin main
  else
    git clone https://github.com/Occam-LLC/SelfHostedAdmin.git "$directory"
  fi
  cd "$directory"
  # the build starts bun by its name
  PATH="$(dirname "$bun"):$PATH"
  export PATH
  "$bun" install --frozen-lockfile
  "$bun" run build

  mkdir -p "$HOME/Library/LaunchAgents" "$HOME/Library/Logs"
  cat >"$plist" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$label</string>
  <key>ProgramArguments</key>
  <array><string>$bun</string><string>run</string><string>src/index.ts</string></array>
  <key>WorkingDirectory</key><string>$directory/backend</string>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>StandardOutPath</key><string>$HOME/Library/Logs/SelfHostedAdmin.log</string>
  <key>StandardErrorPath</key><string>$HOME/Library/Logs/SelfHostedAdmin.log</string>
</dict>
</plist>
EOF
  # only now, so that a running version stays up when anything above fails
  launchctl bootout "$service" 2>/dev/null || true
  for _ in $(seq 10); do
    port_in_use || break
    sleep 1
  done
  launchctl bootstrap "gui/$(id -u)" "$plist"

  for _ in $(seq 20); do
    if curl -fs "http://127.0.0.1:$port/api/runners" >/dev/null; then
      echo "SelfHostedAdmin is running: http://localhost:$port"
      open "http://localhost:$port/runners"
      return
    fi
    sleep 1
  done
  fail "SelfHostedAdmin did not start. See ~/Library/Logs/SelfHostedAdmin.log"
}

main </dev/null
