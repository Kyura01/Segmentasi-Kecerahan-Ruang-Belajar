#!/usr/bin/env bash
# Buka backend ke internet lewat Tailscale Funnel (tanpa port masuk, tanpa Nginx/certbot).
# Dipakai jika firewall penyedia VPS memblokir port baru dan port 80/443 dipakai aplikasi lain.
#
# Prasyarat: backend sudah terpasang oleh deploy/setup.sh (tahap 1-6), service "cek-cahaya" aktif.
#
#   sudo bash /opt/cek-cahaya/deploy/setup-funnel.sh <url-web-vercel> [hostname]
#
# Contoh:
#   sudo bash /opt/cek-cahaya/deploy/setup-funnel.sh https://cek-cahaya.vercel.app klasifikasicahaya
#   -> API di https://klasifikasicahaya.<tailnet>.ts.net
set -euo pipefail

SERVICE=cek-cahaya
ENV_FILE=/etc/cek-cahaya.env
WEB_ORIGIN="${1:-}"
TS_HOSTNAME="${2:-klasifikasicahaya}"

say()  { printf '\n\033[1;32m==> %s\033[0m\n' "$*"; }
warn() { printf '\033[1;33m[!] %s\033[0m\n' "$*"; }
die()  { printf '\033[1;31m[x] %s\033[0m\n' "$*" >&2; exit 1; }

[ "$(id -u)" -eq 0 ] || die "Jalankan sebagai root (sudo)."
[[ "$WEB_ORIGIN" == https://* ]] || die "Pemakaian: sudo bash $0 <url-web-vercel> [hostname]"
WEB_ORIGIN="${WEB_ORIGIN%/}"
[ -f "$ENV_FILE" ] || die "$ENV_FILE tidak ada. Jalankan deploy/setup.sh dulu."
PORT="$(grep -E '^PORT=' "$ENV_FILE" | cut -d= -f2)"
PORT="${PORT:-8077}"

say "1/5 Cek backend lokal"
curl -fs "http://127.0.0.1:$PORT/health" >/dev/null \
  || die "Backend tidak merespons di 127.0.0.1:$PORT. Cek: systemctl status $SERVICE"
echo "backend OK di 127.0.0.1:$PORT"

say "2/5 Bersihkan Nginx yang tidak terpakai"
# Nginx dari percobaan sebelumnya tidak bisa jalan (port 80 milik Docker). Funnel tidak membutuhkannya.
if ! systemctl is-active --quiet nginx 2>/dev/null; then
  systemctl disable --now nginx >/dev/null 2>&1 || true
  rm -f /etc/nginx/sites-enabled/cek-cahaya
  echo "nginx dinonaktifkan (tidak dipakai)"
else
  echo "nginx sedang aktif untuk keperluan lain; dibiarkan"
fi

say "3/5 Pasang Tailscale"
if ! command -v tailscale >/dev/null; then
  curl -fsSL https://tailscale.com/install.sh | sh
fi
systemctl enable --now tailscaled >/dev/null

say "4/5 Login Tailscale"
if ! tailscale status >/dev/null 2>&1; then
  echo "Buka link yang muncul di bawah ini di browser, lalu login (Google/GitHub/email)."
  # --accept-dns=false: DNS host (dan kontainer Docker) tidak diubah.
  tailscale up --hostname="$TS_HOSTNAME" --accept-dns=false
else
  echo "sudah login ke Tailscale"
fi

say "5/5 Aktifkan Funnel ke 127.0.0.1:$PORT"
echo "Jika muncul link 'Funnel is not enabled', buka link itu di browser dan klik Enable."
tailscale funnel --bg "http://127.0.0.1:$PORT"

DNS_NAME="$(tailscale status --json | python3 -c 'import json,sys; print(json.load(sys.stdin)["Self"]["DNSName"].rstrip("."))')"
API_URL="https://$DNS_NAME"

# CORS: izinkan web Vercel (+ URL preview)
CORS_REGEX=""
if [[ "$WEB_ORIGIN" =~ ^https://([a-z0-9-]+)\.vercel\.app$ ]]; then
  CORS_REGEX="https://${BASH_REMATCH[1]}(-[a-z0-9-]+)?\\.vercel\\.app"
fi
sed -i -e "s|^CORS_ORIGINS=.*|CORS_ORIGINS=$WEB_ORIGIN|" -e "s|^CORS_ORIGIN_REGEX=.*|CORS_ORIGIN_REGEX=$CORS_REGEX|" "$ENV_FILE"
systemctl restart "$SERVICE"
for _ in $(seq 1 20); do curl -fs "http://127.0.0.1:$PORT/health" >/dev/null && break; sleep 1; done

echo "menunggu URL publik aktif (DNS Funnel bisa butuh 1-2 menit)..."
OK=""
for _ in $(seq 1 24); do
  if curl -fs -m 10 "$API_URL/health" >/dev/null; then OK=1; break; fi
  sleep 5
done
[ -n "$OK" ] && echo "HTTPS OK: $API_URL/health" || warn "Belum bisa diakses dari VPS; coba buka $API_URL/health dari browser beberapa menit lagi."

say "Selesai"
echo "API           : $API_URL"
echo "CORS diizinkan: $WEB_ORIGIN ${CORS_REGEX:+(+ preview Vercel)}"
echo "Isi di Vercel : VITE_API_URL=$API_URL   (lalu Redeploy)"
echo "Status Funnel : tailscale funnel status"
