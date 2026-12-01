#!/usr/bin/env bash
# Perbarui backend di VPS setelah ada commit baru di GitHub.
#   sudo bash /opt/cek-cahaya/deploy/update.sh
set -euo pipefail

APP_DIR=/opt/cek-cahaya
SERVICE=cek-cahaya
[ "$(id -u)" -eq 0 ] || { echo "Jalankan sebagai root (sudo)." >&2; exit 1; }

cd "$APP_DIR"
git pull --ff-only
"$APP_DIR/backend/.venv/bin/pip" install -q -r backend/requirements.txt
install -m 644 deploy/cek-cahaya.service "/etc/systemd/system/$SERVICE.service"
systemctl daemon-reload
systemctl restart "$SERVICE"

PORT="$(grep -E '^PORT=' /etc/cek-cahaya.env | cut -d= -f2)"
for _ in $(seq 1 20); do curl -fs "http://127.0.0.1:${PORT:-8077}/health" >/dev/null && break; sleep 1; done
curl -fs "http://127.0.0.1:${PORT:-8077}/health" && echo && echo "Update selesai: $(git log -1 --format='%h %s')"
