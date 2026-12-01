#!/usr/bin/env bash
# Pasang backend Cek Cahaya di VPS Ubuntu (sekali jalan, aman diulang).
#
#   sudo bash /opt/cek-cahaya/deploy/setup.sh <domain-api> <url-web-vercel> [email-letsencrypt]
#
# Contoh:
#   sudo bash /opt/cek-cahaya/deploy/setup.sh api.contoh.com https://cek-cahaya.vercel.app saya@contoh.com
#
# Yang dilakukan: paket sistem, virtualenv + dependensi, service systemd (uvicorn di 127.0.0.1),
# Nginx reverse proxy, dan HTTPS Let's Encrypt (jika DNS domain sudah mengarah ke VPS ini).
set -euo pipefail

APP_DIR=/opt/cek-cahaya
SERVICE=cek-cahaya
APP_USER=cekcahaya
ENV_FILE=/etc/cek-cahaya.env
PORT="${PORT:-8077}"

DOMAIN="${1:-}"
WEB_ORIGIN="${2:-}"
EMAIL="${3:-}"

say()  { printf '\n\033[1;32m==> %s\033[0m\n' "$*"; }
warn() { printf '\033[1;33m[!] %s\033[0m\n' "$*"; }
die()  { printf '\033[1;31m[x] %s\033[0m\n' "$*" >&2; exit 1; }

[ "$(id -u)" -eq 0 ] || die "Jalankan sebagai root (sudo)."
[ -n "$DOMAIN" ] && [ -n "$WEB_ORIGIN" ] || die "Pemakaian: sudo bash $0 <domain-api> <url-web-vercel> [email]"
[[ "$WEB_ORIGIN" == https://* ]] || die "URL web harus diawali https:// (contoh https://cek-cahaya.vercel.app)"
WEB_ORIGIN="${WEB_ORIGIN%/}"
SCRIPT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
[ "$SCRIPT_ROOT" = "$APP_DIR" ] || die "Repo harus di-clone ke $APP_DIR (sekarang: $SCRIPT_ROOT)."
[ -f "$APP_DIR/model_a_pencahayaan.joblib" ] || die "model_a_pencahayaan.joblib tidak ada di $APP_DIR."

say "1/8 Paket sistem"
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq python3 python3-venv python3-pip nginx certbot python3-certbot-nginx git curl >/dev/null

say "2/8 User layanan '$APP_USER'"
id "$APP_USER" >/dev/null 2>&1 || useradd --system --no-create-home --shell /usr/sbin/nologin "$APP_USER"

say "3/8 Cek port $PORT"
if ss -ltnH "sport = :$PORT" | grep -q . && ! systemctl is-active --quiet "$SERVICE"; then
  die "Port $PORT sudah dipakai aplikasi lain. Jalankan ulang dengan PORT=<port-lain> sudo -E bash $0 ..."
fi

python3 -c 'import sys; sys.exit(0 if sys.version_info >= (3, 9) else 1)' \
  || die "Butuh Python >= 3.9 (scikit-learn 1.6.1). Versi sekarang: $(python3 --version). Gunakan Ubuntu 22.04/24.04."

say "4/8 Virtualenv + dependensi Python ($(python3 --version))"
python3 -m venv "$APP_DIR/backend/.venv"
"$APP_DIR/backend/.venv/bin/pip" install -q --upgrade pip
"$APP_DIR/backend/.venv/bin/pip" install -q -r "$APP_DIR/backend/requirements.txt"
(cd "$APP_DIR/backend" && "$APP_DIR/backend/.venv/bin/python" -c "import app; print('model OK, lux model:', app.lux_payload is not None)")

say "5/8 Konfigurasi $ENV_FILE"
CORS_REGEX=""
if [[ "$WEB_ORIGIN" =~ ^https://([a-z0-9-]+)\.vercel\.app$ ]]; then
  # izinkan juga URL preview Vercel: https://<nama>-xxxx.vercel.app
  CORS_REGEX="https://${BASH_REMATCH[1]}(-[a-z0-9-]+)?\\.vercel\\.app"
fi
cat > "$ENV_FILE" <<EOF
PORT=$PORT
CORS_ORIGINS=$WEB_ORIGIN
CORS_ORIGIN_REGEX=$CORS_REGEX
MAX_UPLOAD_MB=20
PYTHONDONTWRITEBYTECODE=1
EOF
chown root:"$APP_USER" "$ENV_FILE"
chmod 640 "$ENV_FILE"

say "6/8 Service systemd"
install -m 644 "$APP_DIR/deploy/cek-cahaya.service" "/etc/systemd/system/$SERVICE.service"
systemctl daemon-reload
systemctl enable --quiet "$SERVICE"
systemctl restart "$SERVICE"
for _ in $(seq 1 20); do curl -fs "http://127.0.0.1:$PORT/health" >/dev/null && break; sleep 1; done
curl -fs "http://127.0.0.1:$PORT/health" >/dev/null || { journalctl -u "$SERVICE" -n 30 --no-pager; die "Backend tidak merespons."; }
echo "backend lokal OK: http://127.0.0.1:$PORT/health"

say "7/8 Nginx untuk $DOMAIN"
sed -e "s/__DOMAIN__/$DOMAIN/g" -e "s/__PORT__/$PORT/g" "$APP_DIR/deploy/nginx.conf.template" \
  > "/etc/nginx/sites-available/$SERVICE"
ln -sf "/etc/nginx/sites-available/$SERVICE" "/etc/nginx/sites-enabled/$SERVICE"
nginx -t
if systemctl is-active --quiet nginx; then
  systemctl reload nginx
elif ! systemctl enable --now nginx; then
  warn "Nginx gagal dinyalakan. Proses yang memakai port 80/443:"
  ss -ltnp '( sport = :80 or sport = :443 )' || true
  journalctl -u nginx -n 15 --no-pager || true
  die "Port 80/443 kemungkinan dipakai web server lain. Lihat deploy/README.md bagian 'Port 80 sudah dipakai'."
fi
if command -v ufw >/dev/null && ufw status | grep -q "Status: active"; then
  ufw allow 'Nginx Full' >/dev/null && echo "ufw: Nginx Full diizinkan"
fi

say "8/8 HTTPS (Let's Encrypt)"
SERVER_IP="$(curl -fs4 https://api.ipify.org || true)"
DOMAIN_IP="$(getent ahostsv4 "$DOMAIN" | awk 'NR==1{print $1}' || true)"
if [ -n "$SERVER_IP" ] && [ "$SERVER_IP" = "$DOMAIN_IP" ]; then
  if [ -n "$EMAIL" ]; then
    certbot --nginx -d "$DOMAIN" --non-interactive --agree-tos -m "$EMAIL" --redirect
  else
    certbot --nginx -d "$DOMAIN" --non-interactive --agree-tos --register-unsafely-without-email --redirect
  fi
  sleep 1
  curl -fs "https://$DOMAIN/health" >/dev/null && echo "HTTPS OK: https://$DOMAIN/health"
else
  warn "DNS $DOMAIN -> '${DOMAIN_IP:-tidak ada}', IP VPS ini -> '${SERVER_IP:-tidak diketahui}'."
  warn "Buat A record $DOMAIN -> $SERVER_IP, tunggu propagasi, lalu jalankan ulang skrip ini."
fi

say "Selesai"
echo "API          : https://$DOMAIN  (health: https://$DOMAIN/health)"
echo "CORS diizinkan: $WEB_ORIGIN ${CORS_REGEX:+(+ preview Vercel)}"
echo "Isi di Vercel : VITE_API_URL=https://$DOMAIN"
echo "Log          : journalctl -u $SERVICE -f"
