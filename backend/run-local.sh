#!/usr/bin/env bash
# Yerel gösterim sunucusu. Anthropic anahtarı ortamda yoksa asistan hazır yanıtlarla çalışır.
set -euo pipefail
cd "$(dirname "$0")"
export TOKEN_SECRET="$(cat var/token-secret)"
exec node src/server.js
