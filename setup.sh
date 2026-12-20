#!/usr/bin/env bash
set -euo pipefail

echo ""
echo "=== SpeakUp Interview Academy - macOS/Linux Setup ==="
echo ""

load_nvm() {
  export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
  if [ -s "$NVM_DIR/nvm.sh" ]; then
    # shellcheck disable=SC1090
    source "$NVM_DIR/nvm.sh"
  fi
}

node_ok() {
  if ! command -v node >/dev/null 2>&1 || ! command -v npm >/dev/null 2>&1; then
    return 1
  fi
  local ver major minor
  ver="$(node -v | sed 's/^v//')"
  major="$(echo "$ver" | cut -d. -f1)"
  minor="$(echo "$ver" | cut -d. -f2)"
  if [ "$major" -gt 20 ]; then return 0; fi
  if [ "$major" -eq 20 ] && [ "$minor" -ge 19 ]; then return 0; fi
  return 1
}

load_nvm

if ! node_ok; then
  echo "Node.js 20.19+ / npm not found. Installing Node.js 22..."
  OS="$(uname -s)"
  if [ "$OS" = "Darwin" ] && command -v brew >/dev/null 2>&1; then
    echo "Installing via Homebrew..."
    brew install node
  else
    echo "Installing nvm and Node.js 22..."
    curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.1/install.sh | bash
    load_nvm
    if ! command -v nvm >/dev/null 2>&1; then
      echo "nvm was installed, but could not be loaded in this shell."
      echo "Please close and reopen your terminal, then run: bash setup.sh"
      exit 1
    fi
    nvm install 22
    nvm use 22
  fi
fi

if ! node_ok; then
  echo "Could not verify Node.js >= 20.19. Please install Node.js 22 LTS from https://nodejs.org/en/download and rerun bash setup.sh"
  exit 1
fi

echo "Node version: $(node -v)"
echo "npm version:  $(npm -v)"
echo ""
echo "Installing dependencies with npm install..."
npm install

echo ""
echo "Starting interactive Cloudflare Pages setup..."
node scripts/setup.mjs
