#!/usr/bin/env bash
# certbot --manual-auth-hook: pasang TXT _acme-challenge lewat API DuckDNS.
# certbot mengisi CERTBOT_DOMAIN dan CERTBOT_VALIDATION.
set -euo pipefail
TOKEN="$(cat /etc/cek-cahaya/duckdns.token)"
LABEL="${CERTBOT_DOMAIN%.duckdns.org}"
RES="$(curl -fsS "https://www.duckdns.org/update?domains=${LABEL}&token=${TOKEN}&txt=${CERTBOT_VALIDATION}")"
[ "$RES" = "OK" ] || { echo "DuckDNS menolak update TXT (jawaban: $RES)" >&2; exit 1; }
# beri waktu DNS DuckDNS menyebarkan TXT
sleep 30
