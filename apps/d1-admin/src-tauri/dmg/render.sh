#!/bin/sh
# Renders background.html to background.tiff at 1x and 2x (macOS, needs Google Chrome).
set -e
cd "$(dirname "$0")"
tmp=$(mktemp -d)
for s in 1 2; do
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless --disable-gpu --hide-scrollbars \
    --user-data-dir="$tmp/profile" --force-device-scale-factor=$s --window-size=660,420 \
    --screenshot="$tmp/$s.png" "file://$PWD/background.html" 2>/dev/null
done
sips -s dpiWidth 144 -s dpiHeight 144 "$tmp/2.png" >/dev/null
tiffutil -cathidpicheck "$tmp/1.png" "$tmp/2.png" -out background.tiff
rm -rf "$tmp"
