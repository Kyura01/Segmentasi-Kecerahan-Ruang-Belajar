# Web Demo: Klasifikasi Kecukupan Pencahayaan

React + Vite. Tiga halaman: Beranda, Proses Upload, Proses Folder.

## Menjalankan

```bash
cd web
npm install
npm run dev
```

## Struktur

```
src/
  services/api.js            # SATU-SATUNYA tempat pemanggilan "AI" (saat ini mock)
  hooks/useProcessingQueue.js # antrean proses (2 paralel), status per file
  components/common.jsx      # badge, kartu statistik, overlay ROI, modal detail, ekspor CSV
  pages/HomePage.jsx
  pages/UploadPage.jsx       # drag & drop / pilih banyak foto
  pages/FolderPage.jsx       # pilih folder, tabel + checkbox, proses terpilih/semua, coba ulang
```

## Backend

Web memanggil backend FastAPI di folder `../backend` (lihat README di sana). Jalankan backend
dulu, lalu web. Alamat diatur lewat `VITE_API_URL` (default `http://localhost:8000`). Salin
`.env.example` ke `.env` jika perlu mengubahnya.

Tanpa backend, set `VITE_USE_MOCK=true` untuk mode demo: fitur dihitung di browser pada kotak
tengah, dan label diberikan dengan ambang sederhana, bukan model asli.

Status koneksi backend terlihat di halaman Beranda.
