#!/bin/bash
set -e
APP_URL="https://my-personal-os.cloud.run"
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
EDGE="/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"

if [ -x "$CHROME" ]; then
  nohup "$CHROME" --app="$APP_URL" --new-window >/dev/null 2>&1 &
elif [ -x "$EDGE" ]; then
  nohup "$EDGE" --app="$APP_URL" --new-window >/dev/null 2>&1 &
else
  open "$APP_URL"
fi
