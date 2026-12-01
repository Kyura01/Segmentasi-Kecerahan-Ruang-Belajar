#!/usr/bin/env bash
# Pasang backend Cek Cahaya di VPS Ubuntu (sekali jalan, aman diulang).
#
#   sudo bash /opt/cek-cahaya/deploy/setup.sh <domain-api> <url-web-vercel> [email-letsencrypt]
#
# Mode standar (port 80/443 bebas):
#   sudo bash /opt/cek-cahaya/deploy/setup.sh api.contoh.com https://cek-cahaya.vercel.app saya@contoh.com
#
# Mode port terpisah (port 80/443 dipakai aplikasi lain, domain DuckDNS):
#   sudo HTTPS_PORT=8443 bash /opt/cek-cahaya/deploy/setup.sh nama.duckdns.org https://cek-cahaya.vercel.app
#   -> API di https://nama.duckdns.org:8443, sertifikat lewat DNS DuckDNS, port 80/443 tidak disentuh.
#
# Yang dilakukan: paket sistem, virtualenv + dependensi, service systemd (uvicorn di 127.0.0.1),
# Nginx reverse proxy, dan HTTPS Let's Encrypt.
set -euo pipefail

APP_DIR=/opt/cek-cahaya
SERVICE=cek-cahaya
APP_USER=cekcahaya
ENV_FILE=/etc/cek-cahaya.env
SECRET_DIR=/etc/cek-cahaya
PORT="${PORT:-8077}"
HTTPS_PORT="${HTTPS_PORT:-443}"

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
if [ "$HTTPS_PORT" != "443" ] && [[ "$DOMAIN" != *.duckdns.org ]]; then
  die "Mode port terpisah (HTTPS_PORT=$HTTPS_PORT) saat ini hanya untuk domain *.duckdns.org."
fi
if [ "$HTTPS_PORT" = "443" ]; then API_URL="https://$DOMAIN"; else API_URL="https://$DOMAIN:$HTTPS_PORT"; fi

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

start_or_reload_nginx() {
  nginx -t
  if systemctl is-active --quiet nginx; then
    systemctl reload nginx
  elif ! systemctl enable --now nginx; then
    warn "Nginx gagal dinyalakan. Proses yang memakai port 80/443/$HTTPS_PORT:"
    ss -ltnp "( sport = :80 or sport = :443 or sport = :$HTTPS_PORT )" || true
    journalctl -u nginx -n 15 --no-pager || true
    die "Port kemungkinan dipakai aplikasi lain. Lihat deploy/README.md bagian 'Port 80 sudah dipakai'."
  fi
}

open_firewall() {
  if command -v ufw >/dev/null && ufw status | grep -q "Status: active"; then
    ufw allow "$1" >/dev/null && echo "ufw: $1 diizinkan"
  fi
}

if [ "$HTTPS_PORT" = "443" ]; then
  # ---------------- mode standar: Nginx di 80/443, certbot --nginx (HTTP-01) ----------------
  say "7/8 Nginx untuk $DOMAIN"
  sed -e "s/__DOMAIN__/$DOMAIN/g" -e "s/__PORT__/$PORT/g" "$APP_DIR/deploy/nginx.conf.template" \
    > "/etc/nginx/sites-available/$SERVICE"
  ln -sf "/etc/nginx/sites-available/$SERVICE" "/etc/nginx/sites-enabled/$SERVICE"
  start_or_reload_nginx
  open_firewall 'Nginx Full'

  say "8/8 HTTPS (Let's Encrypt)"
  SERVER_IP="$(curl -fs4 https://api.ipify.org || true)"
  DOMAIN_IP="$(getent ahostsv4 "$DOMAIN" | awk 'NR==1{print $1}' || true)"
  if [ -n "$SERVER_IP" ] && [ "$SERVER_IP" = "$DOMAIN_IP" ]; then
    if [ -n "$EMAIL" ]; then
      certbot --nginx -d "$DOMAIN" --non-interactive --agree-tos -m "$EMAIL" --redirect
    else
      certbot --nginx -d "$DOMAIN" --non-interactive --agree-tos --register-unsafely-without-email --redirect
    fi
  else
    warn "DNS $DOMAIN -> '${DOMAIN_IP:-tidak ada}', IP VPS ini -> '${SERVER_IP:-tidak diketahui}'."
    warn "Buat A record $DOMAIN -> $SERVER_IP, tunggu propagasi, lalu jalankan ulang skrip ini."
  fi
else
  # ---------------- mode port terpisah: Nginx hanya di HTTPS_PORT, sertifikat DNS-01 DuckDNS ----------------
  say "7/8 Sertifikat HTTPS lewat DNS DuckDNS"
  if ss -ltnpH "sport = :$HTTPS_PORT" | grep -q . && ! ss -ltnpH "sport = :$HTTPS_PORT" | grep -q nginx; then
    ss -ltnp "sport = :$HTTPS_PORT"
    die "Port $HTTPS_PORT sudah dipakai aplikasi lain. Pilih port lain: HTTPS_PORT=<port>."
  fi
  install -d -m 700 "$SECRET_DIR"
  TOKEN_FILE="$SECRET_DIR/duckdns.token"
  LABEL="${DOMAIN%.duckdns.org}"
  if [ ! -s "$TOKEN_FILE" ]; then
    [ -t 0 ] || die "Token DuckDNS belum ada. Jalankan skrip ini secara interaktif untuk mengisinya."
    read -rsp "Tempel token DuckDNS (dari duckdns.org, tidak akan tampil): " TOKEN; echo
    [ -n "$TOKEN" ] || die "Token kosong."
    umask 077; printf '%s' "$TOKEN" > "$TOKEN_FILE"; umask 022
  fi
  RES="$(curl -fsS "https://www.duckdns.org/update?domains=${LABEL}&token=$(cat "$TOKEN_FILE")&txt=cek-cahaya-test" || true)"
  if [ "$RES" != "OK" ]; then
    rm -f "$TOKEN_FILE"
    die "Token DuckDNS ditolak untuk '$LABEL' (jawaban: ${RES:-tidak ada}). Jalankan ulang dan tempel token yang benar."
  fi
  curl -fsS "https://www.duckdns.org/update?domains=${LABEL}&token=$(cat "$TOKEN_FILE")&txt=removed&clear=true" >/dev/null || true
  echo "token DuckDNS valid"
  chmod 755 "$APP_DIR/deploy/duckdns-auth.sh" "$APP_DIR/deploy/duckdns-cleanup.sh"

  if [ ! -f /etc/letsencrypt/live/cek-cahaya/fullchain.pem ]; then
    ACCOUNT_ARGS=(--register-unsafely-without-email)
    [ -n "$EMAIL" ] && ACCOUNT_ARGS=(-m "$EMAIL")
    echo "meminta sertifikat (sekitar 1 menit)..."
    certbot certonly --manual --preferred-challenges dns \
      --manual-auth-hook "$APP_DIR/deploy/duckdns-auth.sh" \
      --manual-cleanup-hook "$APP_DIR/deploy/duckdns-cleanup.sh" \
      --deploy-hook "systemctl reload nginx" \
      --cert-name cek-cahaya -d "$DOMAIN" \
      --non-interactive --agree-tos "${ACCOUNT_ARGS[@]}"
  else
    echo "sertifikat sudah ada (diperpanjang otomatis oleh certbot.timer)"
  fi

  say "8/8 Nginx di port $HTTPS_PORT (port 80/443 tidak disentuh)"
  # Situs bawaan Nginx listen di port 80 dan akan bentrok dengan aplikasi Docker.
  rm -f /etc/nginx/sites-enabled/default
  CONFLICT="$(grep -lE 'listen[[:space:]]+(\[::\]:)?(80|443)([[:space:];]|$)' /etc/nginx/sites-enabled/* /etc/nginx/conf.d/*.conf 2>/dev/null | grep -v "/$SERVICE\$" || true)"
  [ -z "$CONFLICT" ] || die "Konfigurasi Nginx lain memakai port 80/443: $CONFLICT. Nonaktifkan dulu atau pakai mode standar."
  sed -e "s/__DOMAIN__/$DOMAIN/g" -e "s/__PORT__/$PORT/g" -e "s/__HTTPS_PORT__/$HTTPS_PORT/g" \
    "$APP_DIR/deploy/nginx-port.conf.template" > "/etc/nginx/sites-available/$SERVICE"
  ln -sf "/etc/nginx/sites-available/$SERVICE" "/etc/nginx/sites-enabled/$SERVICE"
  start_or_reload_nginx
  open_firewall "$HTTPS_PORT/tcp"
fi

sleep 1
if curl -fs "$API_URL/health" >/dev/null; then
  echo "HTTPS OK: $API_URL/health"
else
  warn "$API_URL/health belum bisa diakses dari VPS ini. Cek firewall penyedia VPS (mis. hPanel) untuk port ${HTTPS_PORT}."
fi

say "Selesai"
echo "API           : $API_URL  (health: $API_URL/health)"
echo "CORS diizinkan: $WEB_ORIGIN ${CORS_REGEX:+(+ preview Vercel)}"
echo "Isi di Vercel : VITE_API_URL=$API_URL"
echo "Log           : journalctl -u $SERVICE -f"
