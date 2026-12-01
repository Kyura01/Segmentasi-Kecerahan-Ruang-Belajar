# Deploy: Web di Vercel, Backend di VPS

```
Browser ──HTTPS──> https://<app>.vercel.app      (web React, folder web/)
   └──────HTTPS──> https://api.<domain-anda>     (Nginx di VPS)
                          └──> 127.0.0.1:8077    (uvicorn, service systemd "cek-cahaya")
```

Satu repo GitHub untuk keduanya. Vercel memakai folder `web/`, sedangkan VPS memakai `backend/` dan file model `*.joblib`.

## Yang perlu disiapkan

| | Contoh |
|---|---|
| Subdomain untuk API | `api.domainanda.com`. Tanpa domain, bisa pakai subdomain gratis DuckDNS. |
| Nama proyek Vercel | `cek-cahaya`, sehingga URL web menjadi `https://cek-cahaya.vercel.app` |
| Email (opsional) | untuk notifikasi sertifikat Let's Encrypt |

Backend **wajib HTTPS**. Halaman Vercel (https) tidak boleh memanggil API `http://IP:port`, karena browser memblokirnya sebagai *mixed content*.

## Langkah 1: Push repo

Di komputer lokal:

```bash
git push origin main
```

Jika repo GitHub **private**, VPS butuh akses (deploy key atau token) untuk `git clone`.

## Langkah 2: Arahkan DNS

Di pengelola domain, buat **A record**:

| Type | Name | Value |
|---|---|---|
| A | `api` | `<IP VPS>` |

Cek dari komputer mana pun dengan `nslookup api.domainanda.com`. Hasilnya harus berupa IP VPS. Propagasi bisa butuh
beberapa menit hingga beberapa jam.

## Langkah 3: Siapkan VPS

Login sebagai root, lalu:

```bash
apt update && apt upgrade -y
reboot
```

Setelah login lagi:

```bash
git clone https://github.com/Kyura01/Segmentasi-Kecerahan-Ruang-Belajar /opt/cek-cahaya
sudo bash /opt/cek-cahaya/deploy/setup.sh api.domainanda.com https://cek-cahaya.vercel.app emailanda@contoh.com
```

Skrip berjalan 8 tahap dan berhenti dengan pesan jelas jika ada masalah. Akhirnya harus menampilkan
`HTTPS OK: https://api.domainanda.com/health`.

- **Port 8077 sudah dipakai aplikasi lain?** Jalankan ulang dengan port lain:
  `PORT=8090 sudo -E bash /opt/cek-cahaya/deploy/setup.sh ...`
- **Muncul peringatan DNS?** A record belum aktif. Tunggu, lalu jalankan ulang perintah yang sama. Skrip aman diulang.
- Nginx yang sudah ada untuk aplikasi lain tidak diubah, karena skrip hanya menambah file `sites-available/cek-cahaya`.

Cek dari browser: `https://api.domainanda.com/health` harus menampilkan `"status":"ok"`.

### Port 80 sudah dipakai

**Domain DuckDNS: pakai mode port terpisah.** Port 80/443 milik aplikasi lain tidak disentuh sama sekali:

```bash
sudo HTTPS_PORT=8443 bash /opt/cek-cahaya/deploy/setup.sh nama.duckdns.org https://<app>.vercel.app
```

- Skrip meminta **token DuckDNS** (dari halaman duckdns.org). Tempel di VPS; input tidak ditampilkan dan disimpan di
  `/etc/cek-cahaya/duckdns.token` (hanya root). Token dicek dulu sebelum meminta sertifikat.
- Sertifikat diambil lewat DNS (DNS-01), jadi tidak butuh port 80, dan diperpanjang otomatis oleh `certbot.timer`.
- Nginx hanya listen di 8443. Situs bawaan Nginx (port 80) dinonaktifkan agar tidak bentrok dengan Docker.
- Buka port **8443/TCP** di firewall penyedia VPS (mis. hPanel Hostinger → VPS → Firewall), jika firewall itu aktif.
- API menjadi `https://nama.duckdns.org:8443`. Isi `VITE_API_URL` dengan alamat ini di Vercel, lalu **Redeploy**.
- Jaringan yang memblokir port selain 80/443 (sebagian jaringan kampus/kantor) tidak bisa mengakses API ini.

**Firewall penyedia VPS memblokir port baru dan tidak bisa diubah: pakai Tailscale Funnel.** Tidak butuh port masuk,
Nginx, certbot, maupun domain. Jalankan setelah `setup.sh` sukses sampai tahap 6 (backend lokal OK):

```bash
sudo bash /opt/cek-cahaya/deploy/setup-funnel.sh https://<app>.vercel.app klasifikasicahaya
```

- Buka dua link yang muncul di terminal: login Tailscale, lalu **Enable Funnel**.
- API menjadi `https://klasifikasicahaya.<tailnet>.ts.net` (port 443, aman untuk jaringan kampus).
- Isi `VITE_API_URL` dengan alamat itu di Vercel, lalu **Redeploy**.
- DNS host dan Docker tidak diubah (`--accept-dns=false`). Funnel tetap aktif setelah VPS reboot.

Untuk domain lain, cek siapa pemilik port 80/443:

```bash
ss -ltnp '( sport = :80 or sport = :443 )'
```

- **apache2 / caddy / nginx lain**: tambahkan virtual host untuk domain ini di web server tersebut, yang meneruskan
  ke `http://127.0.0.1:8077`. Jangan matikan web server itu jika dipakai aplikasi lain.
- **docker-proxy** (mis. Traefik/Nginx Proxy Manager di Docker): tambahkan proxy host di sana ke `http://<IP host>:8077`,
  dan pastikan backend bisa dijangkau dari kontainer (ubah `--host 127.0.0.1` jika perlu).
- **Tidak ada proses**: jalankan `systemctl restart nginx`, lalu periksa `journalctl -u nginx -n 30`.

## Langkah 4: Deploy web di Vercel

1. vercel.com → **Add New → Project** → import repo `Segmentasi-Kecerahan-Ruang-Belajar`.
2. **Project Name**: sama dengan yang dipakai di Langkah 3 (mis. `cek-cahaya`).
3. **Root Directory**: `web`. Framework terdeteksi otomatis sebagai **Vite**.
4. **Environment Variables**: `VITE_API_URL` = `https://api.domainanda.com`
5. **Deploy**.

`VITE_API_URL` ditanam saat build. Jika nilainya diubah, lakukan **Redeploy** di Vercel.

## Langkah 5: Uji

Buka `https://cek-cahaya.vercel.app`, unggah satu foto, lalu proses. Jika gagal, buka DevTools browser (F12) → Console:

| Pesan | Penyebab | Perbaikan |
|---|---|---|
| `blocked by CORS policy` | URL web tidak cocok dengan `CORS_ORIGINS` | ubah `/etc/cek-cahaya.env`, lalu `systemctl restart cek-cahaya` |
| `Mixed Content` | `VITE_API_URL` masih `http://` | isi dengan `https://`, lalu redeploy Vercel |
| `Backend tidak dapat dihubungi` | service mati atau DNS salah | `systemctl status cek-cahaya`, `journalctl -u cek-cahaya -n 50` |
| `413` | foto > 20 MB | perbesar `MAX_UPLOAD_MB` di env dan `client_max_body_size` di Nginx |

Jika domain Vercel diganti (mis. domain sendiri), ubah `CORS_ORIGINS` di `/etc/cek-cahaya.env` (bisa beberapa,
dipisah koma), lalu jalankan `systemctl restart cek-cahaya`.

## Update setelah ada perubahan kode

- **Web**: cukup `git push`, Vercel build ulang otomatis.
- **Backend**: di VPS jalankan

  ```bash
  sudo bash /opt/cek-cahaya/deploy/update.sh
  ```

## Perintah berguna di VPS

```bash
systemctl status cek-cahaya          # status
journalctl -u cek-cahaya -f          # log langsung
systemctl restart cek-cahaya         # restart
cat /etc/cek-cahaya.env              # konfigurasi
certbot renew --dry-run              # uji perpanjangan sertifikat (otomatis tiap 60-90 hari)
```
