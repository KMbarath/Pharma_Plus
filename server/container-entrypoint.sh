#!/bin/sh
set -eu

CLAMAV_ENABLED=${CLAMAV_ENABLED:-false}
export CLAMAV_ENABLED

case "$CLAMAV_ENABLED" in
  false)
    exec node server/index.mjs
    ;;
  true)
    ;;
  *)
    printf '%s\n' 'CLAMAV_ENABLED must be exactly "true" or "false".' >&2
    exit 64
    ;;
esac

mkdir -p /var/lib/clamav
freshclam --stdout
freshclam --daemon --foreground --stdout &
freshclam_pid=$!

node server/index.mjs &
api_pid=$!

shutdown() {
  kill -TERM "$api_pid" "$freshclam_pid" 2>/dev/null || true
}

trap shutdown TERM INT

if wait "$api_pid"; then
  status=0
else
  status=$?
fi

kill -TERM "$freshclam_pid" 2>/dev/null || true
wait "$freshclam_pid" 2>/dev/null || true
exit "$status"
