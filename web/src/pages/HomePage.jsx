import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { LABEL_INFO, LabelBadge } from '../components/common.jsx';
import { API_URL, checkHealth } from '../services/api.js';

function BackendStatus() {
  const [state, setState] = useState({ status: 'checking' });

  useEffect(() => {
    let alive = true;
    checkHealth()
      .then((h) => alive && setState(h))
      .catch(() => alive && setState({ status: 'down' }));
    return () => {
      alive = false;
    };
  }, []);

  if (state.status === 'checking') {
    return <div className="banner banner-info">Memeriksa backend…</div>;
  }
  if (state.status === 'mock') {
    return (
      <div className="banner banner-warning">
        Mode demo (VITE_USE_MOCK): hasil dihitung pengganti sementara di browser, bukan model asli.
      </div>
    );
  }
  if (state.status === 'down') {
    return (
      <div className="banner banner-error">
        Backend tidak dapat dihubungi di {API_URL}. Jalankan server di folder backend/ (lihat
        README).
      </div>
    );
  }
  return (
    <div className="banner banner-success">
      Backend terhubung · model {state.model} · Decision Tree dilatih dari {state.trained_on} citra
    </div>
  );
}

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

      <BackendStatus />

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
