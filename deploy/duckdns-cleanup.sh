#!/usr/bin/env bash
# certbot --manual-cleanup-hook: hapus TXT _acme-challenge di DuckDNS.
set -euo pipefail
TOKEN="$(cat /etc/cek-cahaya/duckdns.token)"
LABEL="${CERTBOT_DOMAIN%.duckdns.org}"
curl -fsS "https://www.duckdns.org/update?domains=${LABEL}&token=${TOKEN}&txt=removed&clear=true" >/dev/null || true
