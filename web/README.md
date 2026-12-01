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

## Menyambungkan model asli

`classifyImage(file)` di `src/services/api.js` saat ini menghitung 8 fitur histogram di browser
pada kotak tengah (setara `fixed_box`) dan memberi label dengan ambang sederhana.

Untuk memakai `model_a_pencahayaan.joblib`, buat endpoint Python (mis. FastAPI) `POST /predict`
yang menerima `file` (multipart) dan mengembalikan JSON:

```json
{
  "label": "cukup",
  "confidence": 0.87,
  "roi": { "x": 0.31, "y": 0.22, "w": 0.35, "h": 0.40 },
  "roi_source": "otsu",
  "features": { "mean": 0.31, "median": 0.30, "std": 0.04, "p5": 0.24,
                "p95": 0.38, "entropy": 3.1, "prop_dark": 0.02, "prop_bright": 0.0 },
  "duration_ms": 140
}
```

`roi` relatif terhadap ukuran citra (box piksel dari `segment_otsu` dibagi lebar/tinggi citra
setelah `read_image`). Lalu ganti isi `classifyImage` dengan `fetch` (contoh ada di komentar file).
UI tidak perlu diubah.
