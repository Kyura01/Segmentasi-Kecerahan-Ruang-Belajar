# Desain: UI Forest & Cream + Estimasi Lux

Tanggal: 2026-12-02 · Status: disetujui pengguna

## Tujuan

1. Ganti tema UI ke forest green `#2F4A3A` + cream `#F3EBDD`, tipografi serif display (referensi "Fern & Co").
2. Beranda dengan animasi SVG "cek cahaya ruang belajar".
3. Hapus informasi yang tidak berguna bagi pengguna (mis. "dilatih dari 52 citra").
4. Detail hasil dengan tata letak halaman produk (referensi "Seoul Bird"), tanpa harga.
5. Tampilkan estimasi lux, arti kelasnya, dan apakah layak untuk belajar.

## Di luar cakupan

Mode gelap (dihapus), autentikasi, penyimpanan riwayat, perubahan model klasifikasi.

## Backend

### Model estimasi lux (baru)

- `backend/train_lux.py` membaca `dataset/dataset.csv` dan `dataset/dataset pcd/*.jpg`, mengekstrak fitur dengan
  `pipeline.extract_features` (identik notebook), lalu melatih `LinearRegression` pada fitur `mean` saja → `lux_rata`.
- Pemilihan model berdasarkan CV 5-fold × 5 ulangan (2026-12-02):

  | Model | MAE (lux) |
  |---|---|
  | Linear, mean saja (dipilih) | 82.6 |
  | RandomForest 8 fitur | 83.6 |
  | Ridge 8 fitur | 89.6 |
  | Tebak median | 205.2 |

- Simpan `model_lux.joblib` di root proyek: `{model, feature_names: ['mean'], cv_mae, cv_median_abs_err, trained_on, sklearn_version}`.
- Skrip mencetak MAE CV saat dijalankan, sehingga angka ±MAE di UI berasal dari evaluasi, bukan dari data latih.

### API `/predict`

Field baru (field lama tidak berubah):

| Field | Tipe | Arti |
|---|---|---|
| `lux_estimate` | number | prediksi regresi, dipotong ke ≥ 0, dibulatkan |
| `lux_mae` | number | MAE CV dari payload model |

Jika `model_lux.joblib` tidak ada, API tetap jalan dan kedua field bernilai `null`; UI menyembunyikan angka lux.

`/health` menambahkan `lux_model: bool`. Field `trained_on` tetap ada tapi tidak ditampilkan di UI.

## Frontend

### Tema

- Token CSS di `:root`: `--forest #2F4A3A`, `--forest-deep #23382C`, `--cream #F3EBDD`, `--cream-2 #EAE0CE`, `--ink #1F2A23`,
  `--muted #6B7268`, `--line #D9CDB7`; kelas: kurang (biru-abu redup), cukup (forest), berlebih (amber).
- Font: Fraunces (display, termasuk italik) + Inter (teks), Google Fonts, dengan fallback `Georgia, serif` / `system-ui`.
- Hapus blok `prefers-color-scheme: dark`.

### Konten kelas (`src/content/lux.js`)

Satu sumber kebenaran untuk label, rentang, warna, ringkasan, layak-belajar, dan saran:

| Kelas | Rentang | Layak belajar | Penjelasan |
|---|---|---|---|
| kurang | < 250 lux | Tidak | Di bawah SNI 6197 untuk ruang belajar (250–300 lux); mata cepat lelah. Saran: tambah lampu meja, dekatkan ke jendela. |
| cukup | 250–500 lux | Ya | Memenuhi SNI 6197; nyaman untuk membaca dan menulis. |
| berlebih | > 500 lux | Ya, waspada silau | Sangat terang; waspadai silau dan pantulan pada kertas. Saran: tirai/diffuser, ubah sudut lampu. Batas 500 lux adalah keputusan operasional penelitian (mengacu EN 12464-1). |

Fungsi `luxConsistent(label, lux)` → false jika estimasi di luar rentang kelas; UI menampilkan catatan "estimasi lux dan kelas tidak sepakat — hasil kurang pasti".

### Beranda

- Hero dua kolom: kiri eyebrow kecil, judul serif besar "Cukupkah cahaya di *meja belajarmu?*", deskripsi satu kalimat, tombol
  Proses Upload (primer) + Proses Folder (outline). Kanan: `LightCheckAnimation`.
- `LightCheckAnimation` (SVG + CSS, tanpa library): meja, lampu, kertas, lux meter. Siklus 9 detik melewati 3 keadaan
  (kurang → cukup → berlebih): intensitas cahaya lampu, garis pemindai di atas kertas, angka lux dan label pada meter berganti.
  `prefers-reduced-motion` → tampilkan keadaan "cukup" statis.
- Tiga kartu kelas (rentang + layak belajar), lalu "Cara kerja" 4 langkah.
- Banner backend hanya muncul jika backend tidak terhubung.

### Detail hasil (`ResultDetail`)

Modal layar penuh dengan tata letak dua kolom:

- Kiri: citra besar + overlay ROI; toggle "Dengan ROI / Asli"; strip thumbnail item lain yang sudah selesai pada halaman yang
  sama (klik → pindah item); tombol sebelumnya/berikutnya + tombol keyboard ←/→ dan Esc.
- Kanan: nama file (serif besar), meta kecil (ukuran, resolusi); "harga" diganti estimasi lux besar `≈ 320 lux` + `±83`;
  badge kelas + "Layak untuk belajar: Ya/Tidak"; paragraf penjelasan; skala lux 0–1000+ dengan zona kelas dan penanda;
  tabel spesifikasi (Kelas, Rentang kelas, Estimasi lux, Acuan, Keyakinan model, Sumber ROI, Waktu proses); saran;
  `<details>` "Detail teknis" berisi probabilitas dan 8 fitur.

### Upload & Folder

Gaya tema baru. Kartu upload dan tabel folder menampilkan estimasi lux (`≈ N lux`). Kolom "Mean" di tabel diganti "Estimasi lux".
CSV ekspor menambahkan `lux_estimate`.

## Pengujian

- `train_lux.py` mencetak MAE CV ≈ 83 lux.
- Ulangi uji 52 foto lewat `api.js` → backend: tidak ada error, setiap hasil berisi `lux_estimate`.
- `npm run build` sukses.
- Cek tata letak di lebar 375 px dan 1280 px.

## Risiko

Estimasi lux untuk foto di luar dataset (HP lain, auto-exposure) bisa meleset lebih jauh dari ±83 lux; UI selalu menyebutnya
"perkiraan".
