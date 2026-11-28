#!/usr/bin/env bash
# Renders each mockup in design/src to a 2x PNG in design/images using headless Chrome.
# Usage: bash design/render.sh [name-filter]
set -e
cd "$(dirname "$0")"
CHROME="${CHROME:-/c/Program Files/Google/Chrome/Application/chrome.exe}"
mkdir -p images
declare -A H=( [00-landing]=1580 [01-overview]=1010 [02-monitors]=900 [03-monitor-detail]=1230 [04-incidents]=900 [05-logs]=900 [06-new-monitor]=900 [07-alert-channels]=900 [08-login]=900 [09-api-tester]=900 )
for f in src/*.html; do
  n=$(basename "$f" .html)
  [[ -n "$1" && "$n" != *"$1"* ]] && continue
  h=${H[$n]:-900}
  "$CHROME" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=2 \
    --virtual-time-budget=4000 --window-size=1440,$h \
    --screenshot="$(cygpath -w "$PWD/images/$n.png")" "file:///$(cygpath -m "$PWD/$f")" 2>/dev/null
  echo "rendered images/$n.png (1440x$h @2x)"
done
