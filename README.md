# Klasifikasi Kecukupan Pencahayaan Ruang Belajar

Tugas Besar **Pengolahan Citra Digital (IF25-40410)** · Program Studi Teknik Informatika, Institut Teknologi Sumatera · 2026

Sistem ini menerima foto meja belajar yang diberi selembar kertas putih. Dari foto itu, sistem menilai apakah
pencahayaannya **kurang**, **cukup**, atau **berlebih**, lalu memberi perkiraan lux dan saran perbaikan. Semua tahapnya
memakai pengolahan citra klasik yang bisa dijelaskan langkah demi langkah, tanpa deep learning.

**Coba aplikasinya:** https://segmentasi-kecerahan-ruang-belajar.vercel.app

[![Tampilan beranda aplikasi Cek Cahaya](docs/images/landing.png)](https://segmentasi-kecerahan-ruang-belajar.vercel.app)

## Kelas pencahayaan

| Kelas | Rentang | Layak untuk belajar |
|---|---|---|
| Kurang | < 250 lux | Tidak. Di bawah SNI 6197 untuk ruang belajar (250–300 lux). |
| Cukup | 250–500 lux | Ya |
| Berlebih | > 500 lux | Ya, tetapi waspadai silau |

Batas 500 lux adalah keputusan penelitian ini, mengacu pada EN 12464-1 untuk tugas baca-tulis.

## Cara kerja

1. **Linearisasi sRGB.** Nilai piksel dikembalikan ke skala linear agar sebanding dengan intensitas cahaya.
2. **Segmentasi ROI kertas.** Kertas putih dicari di ruang warna CIELAB dengan normalisasi iluminasi dan beberapa
   kandidat mask (Otsu, adaptive threshold, Canny, tekstur, pemisahan a\*/b\*). Kandidat dinilai dari bentuk persegi,
   kontras, dan posisi. Jika kertas tidak ditemukan, sistem memakai kotak tengah.
3. **Fitur histogram.** Dari area kertas dihitung 8 fitur: mean, median, std, persentil 5 dan 95, entropy, proporsi
   piksel gelap, dan proporsi piksel terang.
4. **Klasifikasi.** Decision Tree dangkal (`max_depth=3`) menentukan kelas. Model regresi terpisah memperkirakan lux.

## Hasil evaluasi

Dataset primer berisi 52 foto (17 kurang, 17 cukup, 18 berlebih), dengan ground truth dari lux meter.
Evaluasi memakai stratified 5-fold cross-validation.

| Skenario | Akurasi | Macro-F1 |
|---|---|---|
| Baseline (rerata grayscale + ambang tetap) | 67,5% | 0,664 |
| **Metode usulan** | **86,4% ± 5,2** | **0,859** |
| Ablasi 1: tanpa linearisasi | 84,5% | 0,843 |
| Ablasi 2: ROI kotak tetap | 82,7% | 0,826 |
| Ablasi 3: hanya fitur mean | 84,5% | 0,841 |

Target akurasi ≥ 75% tercapai, dan metode usulan unggul 18,9 poin dari baseline. Estimasi lux rata-rata meleset
±83 lux (cross-validation).

**Limitasi:** data dibagi per citra, bukan per ruangan, sehingga kemampuan pada ruangan baru belum teruji. Hasil juga
dapat berbeda untuk kamera ponsel lain karena pengaturan eksposur otomatis.

## Struktur repo

| Folder | Isi |
|---|---|
| `collab/` | Notebook Colab: pipeline, evaluasi, ablasi, dan pelatihan model |
| `backend/` | API FastAPI yang menjalankan pipeline dan model (`/predict`, `/health`) |
| `web/` | Aplikasi web React + Vite (Beranda, Proses Upload, Proses Folder) |
| `deploy/` | Skrip dan panduan deploy (Vercel + VPS) |
| `doc/` | Proposal tugas besar |
| `model_a_pencahayaan.joblib` | Model klasifikasi (Decision Tree) |
| `model_lux.joblib` | Model estimasi lux (regresi linear) |

## Menjalankan secara lokal

Backend (dari folder `backend/`):

```bash
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt     # Linux/macOS: .venv/bin/python
.venv\Scripts\python -m uvicorn app:app --reload --port 8000
```

Web (dari folder `web/`):

```bash
npm install
npm run dev        # http://localhost:5173
```

Panduan deploy lengkap ada di [`deploy/README.md`](deploy/README.md).

## Kelompok Hmmmmm · Kelas RA · Topik 04

| Nama | Peran |
|---|---|
| Nadine Aura Rahmadhani | Project Lead |
| Gilang Surya Agung | Data Engineer & Annotator |
| Anisah Octa Rohila | Computer Vision Engineer |
| Abel Fortino | Evaluation & QA Analyst |
| Ahmad Ali Mukti | Application Engineer |

Dosen pengampu: Andika Setiawan, S.Kom., M.Cs.
