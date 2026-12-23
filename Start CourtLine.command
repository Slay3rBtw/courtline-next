#!/bin/bash
# Double-click to run CourtLine PRO on this Mac. Close the window to stop it.
cd "$(dirname "$0")" || exit 1
export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin" HOST=127.0.0.1
stop() { echo; echo "$1"; read -r -p "Press Return to close."; exit 1; }

node -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a>22||(a===22&&b>=13)?0:1)' 2>/dev/null ||
  stop "CourtLine PRO needs Node.js 22.13 or newer. Get it from https://nodejs.org, then open this again."

# Look for another CourtLine PRO folder, so a new download replaces the old copy and keeps its history.
is_courtline() { [ -f "$1/package.json" ] && grep -q '"name": "courtline"' "$1/package.json"; }
old=""
for p in ${PORT:-3000 3100 3200 3300}; do
  for pid in $(lsof -nP -t -iTCP:"$p" -sTCP:LISTEN 2>/dev/null); do
    dir=$(lsof -a -p "$pid" -d cwd -Fn 2>/dev/null | sed -n 's/^n//p')
    is_courtline "$dir" || continue
    echo "Closing the CourtLine PRO that was already running from $dir"
    kill "$pid"
    for _ in $(seq 20); do kill -0 "$pid" 2>/dev/null || break; sleep 0.5; done
    kill -0 "$pid" 2>/dev/null && stop "The older CourtLine PRO did not close. Close its window, then open this again."
    [ "$dir" -ef "$PWD" ] || old="$dir"
  done
done
if [ ! -f data/courtline.db ]; then
  if [ -z "$old" ]; then
    newest=$(ls -t ../courtline-next*/data/courtline.db "$HOME"/Downloads/courtline-next*/data/courtline.db "$HOME"/Desktop/courtline-next*/data/courtline.db 2>/dev/null | head -1)
    [ -n "$newest" ] && old=$(dirname "$(dirname "$newest")")
  fi
  if [ -n "$old" ] && [ -f "$old/data/courtline.db" ]; then
    echo "Copying your saved history from $old"
    rm -rf data.new
    { cp -Rc "$old/data" data.new 2>/dev/null || { rm -rf data.new; cp -R "$old/data" data.new; }; } && rm -rf data && mv data.new data || stop "The saved history could not be copied. Check that the disk has space, then open this again."
  fi
fi

# Use the first free port, so another site already on 3000 does not get in the way.
free() { node -e 'const n=require("net");let left=2;for(const host of ["127.0.0.1","::1"]){const c=n.connect(+process.argv[1],host);c.once("connect",()=>process.exit(1));c.once("error",()=>{if(!--left)process.exit(0)})}' "$1"; }
for p in ${PORT:-3000 3100 3200 3300}; do free "$p" && { export PORT="$p"; found=1; break; }; done
[ -n "$found" ] || stop "Ports 3000, 3100, 3200 and 3300 are all in use. CourtLine PRO may already be running in another window."

# Install again whenever the list of packages has changed.
if [ ! -d node_modules ] || [ package-lock.json -nt node_modules/.package-lock.json ]; then npm ci || stop "The packages could not be installed. Check the internet connection and try again."; fi
npm run build || stop "The site could not be built. The reason is in the lines above."

url="http://localhost:$PORT"
echo; echo "CourtLine PRO is starting at $url"; echo "Keep this window open. Closing it stops the site."; echo
(for _ in $(seq 60); do curl -s -o /dev/null "$url" && exec open "$url"; sleep 1; done) &
npm start || stop "CourtLine PRO stopped. The reason is in the lines above."
