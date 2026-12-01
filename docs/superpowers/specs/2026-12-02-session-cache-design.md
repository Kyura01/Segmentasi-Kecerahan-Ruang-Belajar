# Desain: Cache Sesi Hasil Proses (tanpa login)

Tanggal: 2026-12-02 · Status: disetujui pengguna (opsi 2)

## Masalah

Daftar hasil Upload dan Folder disimpan di state masing-masing halaman, sehingga hilang saat pindah halaman atau refresh.

## Tujuan

- Hasil dan antrean tetap ada saat pindah halaman (proses yang berjalan tidak terputus).
- Hasil tetap ada setelah refresh selama tab yang sama masih terbuka.
- Berjalan di hosting statis (Vercel), tanpa login dan tanpa server tambahan.

## Rancangan

### State tingkat aplikasi

`src/state/SessionProvider.jsx` membuat dua antrean (`upload`, `folder`) dengan `useProcessingQueue(scope)` dan
membagikannya lewat context. Halaman memakai `useSessionQueue(scope)`. Karena provider tidak pernah unmount, antrean tetap
berjalan saat pindah halaman.

### Persistensi (`src/services/sessionCache.js`)

- IndexedDB `cek-cahaya`: store `items` (keyPath `id`, index `sessionId`) dan store `meta`.
- Record item: `id, sessionId, scope, order, name, path, size, width, height, status, result, error, blob`.
- `blob` adalah salinan citra yang diperkecil (sisi terpanjang maks 1600 px, JPEG 0,88), sekitar 150–300 KB per foto. Dipakai
  untuk pratinjau dan untuk memproses ulang item setelah refresh. Backend tetap menurunkan resolusi ke 800 px; perbedaan fitur
  akibat resampling ganda sangat kecil dan hanya terjadi pada item yang diproses setelah refresh.
- Meta per scope (mis. nama folder, jumlah file dilewati) disimpan dengan kunci `<sessionId>:<scope>`.

### Batas sesi

- `sessionId` disimpan di `sessionStorage`: bertahan saat refresh, hilang saat tab ditutup.
- Setiap tab memperbarui `lastActive` setiap 60 detik. Saat aplikasi dibuka, data sesi lain yang tidak aktif lebih dari 30 menit
  dihapus. Tab lain yang masih terbuka tidak terganggu.
- Tombol "Hapus data sesi" di footer mengosongkan kedua antrean beserta datanya.

### Saat dimuat ulang

Item berstatus `queued`/`processing` dimasukkan kembali ke antrean secara otomatis. Selama data belum termuat, halaman
menampilkan indikator singkat agar tidak berkedip ke keadaan kosong.

### Kegagalan

Jika IndexedDB tidak tersedia atau kuota penuh, semua operasi cache menjadi no-op: aplikasi tetap berjalan seperti sebelumnya
(hanya di memori).

### Vercel

`web/vercel.json` menulis ulang semua rute ke `index.html` agar refresh di `/upload` dan `/folder` tidak 404.

## Pengujian

Dengan browser otomatis: proses foto di Upload, pindah ke Beranda lalu kembali (hasil ada), refresh (hasil ada, foto tampil,
detail berfungsi), proses folder lalu refresh di tengah proses (sisa antrean dilanjutkan), "Hapus data sesi" (kosong setelah
refresh), tab baru (sesi kosong).
