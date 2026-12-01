# Backend AI: Klasifikasi Kecukupan Pencahayaan

FastAPI yang memuat `../model_a_pencahayaan.joblib` (Decision Tree, scikit-learn 1.6.1) dan
menjalankan pipeline pengolahan citra yang sama dengan notebook
`collab/pcd_m4_Kel.Hmmmmm.ipynb`.

## Menjalankan (Windows)

```powershell
cd backend
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
.venv\Scripts\python -m uvicorn app:app --reload --port 8000
```

Dokumentasi interaktif: http://localhost:8000/docs

## Endpoint

| Method | Path | Keterangan |
|---|---|---|
| GET | `/health` | status, nama model, kelas, fitur, jumlah data latih |
| POST | `/predict` | multipart `file` (JPG/PNG, maks 20 MB) |

Contoh respons `/predict`:

```json
{
  "label": "cukup",
  "confidence": 0.81,
  "probabilities": { "berlebih": 0.10, "cukup": 0.81, "kurang": 0.10 },
  "roi": { "x": 0.378, "y": 0.343, "w": 0.248, "h": 0.313 },
  "roi_source": "otsu",
  "features": { "mean": 0.19, "median": 0.19, "std": 0.006, "p5": 0.18,
                "p95": 0.21, "entropy": 0.65, "prop_dark": 1.0, "prop_bright": 0.0 },
  "duration_ms": 254
}
```

`roi` relatif (0..1) terhadap ukuran citra. `roi_source` = `otsu` (kertas terdeteksi) atau
`fixed` (fallback kotak tengah 35%).

## Estimasi lux

`/predict` juga mengembalikan `lux_estimate` dan `lux_mae` dari `../model_lux.joblib`, yaitu regresi linear
`lux = a·mean + b` pada fitur `mean` ROI. Model ini dibuat ulang dengan:

```powershell
.venv\Scripts\python train_lux.py
```

Skrip mencetak MAE cross-validation (5-fold × 5, saat ini ±83 lux). Nilai inilah yang ditampilkan
UI sebagai "±". Jika file model tidak ada, kedua field bernilai `null` dan UI menyembunyikan angka lux.
Estimasi ini adalah fitur tambahan aplikasi dan tidak termasuk evaluasi di notebook.

## Alur per citra

1. Decode lalu resize sisi terpanjang ke maksimal 800 px (setara `read_image`).
2. `segment_otsu`: cari kertas putih (CIELAB, normalisasi iluminasi, multi-kandidat, skor). Jika gagal, pakai `fixed_box`.
3. `extract_features`: grayscale lalu linearisasi sRGB, crop ROI, 8 fitur histogram.
4. `model.predict_proba` menghasilkan label dan keyakinan.

## File

- `app.py`: API.
- `pipeline.py`: **salinan otomatis** dari sel 5 notebook. Jangan diedit manual.
- `sync_pipeline.py`: salin ulang pipeline dari notebook. Jalankan setiap kali notebook diubah
  **dan** model dilatih ulang, lalu ganti `.joblib`-nya juga.

## Konfigurasi (env)

| Variabel | Default |
|---|---|
| `MODEL_PATH` | `../model_a_pencahayaan.joblib` |
| `MAX_UPLOAD_MB` | `20` |
| `CORS_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` |

## Penting

- Versi `scikit-learn` harus sama dengan saat training (1.6.1). Jika retrain di Colab dengan
  versi lain, ubah `requirements.txt`.
- `pipeline.py` dan `.joblib` harus berasal dari run notebook yang sama. Kode ROI yang berbeda
  menghasilkan fitur berbeda, sehingga prediksi salah tanpa error.
