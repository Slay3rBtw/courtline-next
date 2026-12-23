#!/bin/bash
# Double-click to run CourtLine on this Mac. Close the window to stop it.
cd "$(dirname "$0")" || exit 1
export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin" PORT="${PORT:-3000}" HOST=127.0.0.1
if ! node -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a>22||(a===22&&b>=13)?0:1)' 2>/dev/null; then
  echo "CourtLine needs Node.js 22.13 or newer. Get it from https://nodejs.org, then open this again."; read -r -p "Press Return to close."; exit 1
fi
[ -d node_modules ] || npm ci || exit 1
npm run build || exit 1
(for _ in $(seq 60); do curl -s -o /dev/null "http://localhost:$PORT" && exec open "http://localhost:$PORT"; sleep 1; done) &
exec npm start
