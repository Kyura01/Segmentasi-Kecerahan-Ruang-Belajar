import { Link } from 'react-router-dom';
import { LABEL_INFO, LabelBadge } from '../components/common.jsx';

const STEPS = [
  ['Linearisasi sRGB', 'Nilai piksel dikembalikan ke skala linear agar sebanding dengan lux.'],
  ['Segmentasi ROI', 'Kertas putih di meja dideteksi (CIELAB + Otsu + skor kandidat) sebagai acuan.'],
  ['Fitur histogram', 'Mean, median, std, persentil, entropy, proporsi gelap/terang dari ROI.'],
  ['Decision Tree', 'Pohon keputusan dangkal mengklasifikasikan pencahayaan menjadi 3 kelas.'],
];

export default function HomePage() {
  return (
    <>
      <header className="page-head">
        <div>
          <h1>Klasifikasi Kecukupan Pencahayaan Ruang Belajar</h1>
          <p className="muted">
            Unggah foto meja belajar dengan selembar kertas putih di atasnya. Sistem memperkirakan
            apakah pencahayaannya kurang, cukup, atau berlebih.
          </p>
        </div>
      </header>

      <div className="banner banner-info">
        Mode demo: hasil saat ini dihitung oleh pengganti sementara di browser, belum model
        Decision Tree asli.
      </div>

      <section className="home-grid">
        <Link to="/upload" className="action-card">
          <div className="action-title">Proses Upload</div>
          <p className="muted">Pilih atau seret satu atau beberapa foto, lalu proses.</p>
        </Link>
        <Link to="/folder" className="action-card">
          <div className="action-title">Proses Folder</div>
          <p className="muted">Pindai satu folder berisi banyak foto, pilih, lalu proses sekaligus.</p>
        </Link>
      </section>

      <h2>Kelas pencahayaan</h2>
      <div className="class-row">
        {Object.entries(LABEL_INFO).map(([key, info]) => (
          <div key={key} className="class-card">
            <LabelBadge label={key} />
            <div className="class-range">{info.range}</div>
          </div>
        ))}
      </div>

      <h2>Tahapan pengolahan</h2>
      <ol className="steps">
        {STEPS.map(([t, d]) => (
          <li key={t}>
            <strong>{t}</strong>
            <span className="muted">{d}</span>
          </li>
        ))}
      </ol>
    </>
  );
}
