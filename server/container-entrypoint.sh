#!/bin/sh
set -eu

CLAMAV_ENABLED=${CLAMAV_ENABLED:-true}
export CLAMAV_ENABLED

case "$CLAMAV_ENABLED" in
  false)
    printf '%s\n' 'CLAMAV_ENABLED=false is not allowed in production.' >&2
    exit 64
    ;;
  true)
    ;;
  *)
    printf '%s\n' 'CLAMAV_ENABLED must be exactly "true" or "false".' >&2
    exit 64
    ;;
esac

freshclam_pid=
api_pid=
shutting_down=false
shutdown() {
  if [ "$shutting_down" = true ]; then
    return
  fi
  shutting_down=true
  [ -z "$api_pid" ] || kill -TERM "$api_pid" 2>/dev/null || true
  [ -z "$freshclam_pid" ] || kill -TERM "$freshclam_pid" 2>/dev/null || true
}
trap shutdown TERM INT

mkdir -p /var/lib/clamav
freshclam --stdout &
freshclam_pid=$!
if wait "$freshclam_pid"; then
  signature_status=0
else
  signature_status=$?
fi
freshclam_pid=
if [ "$shutting_down" = true ]; then
  exit 0
fi
if [ "$signature_status" -ne 0 ]; then
  printf '%s\n' 'ClamAV signatures are unavailable; uploads will remain fail-closed until scanning works.' >&2
fi

freshclam --daemon --foreground --stdout &
freshclam_pid=$!

node server/index.mjs &
api_pid=$!

if wait "$api_pid"; then
  status=0
else
  status=$?
fi

kill -TERM "$freshclam_pid" 2>/dev/null || true
wait "$freshclam_pid" 2>/dev/null || true
exit "$status"
