import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import LightCheckAnimation from '../components/LightCheckAnimation.jsx';
import { LabelBadge } from '../components/common.jsx';
import { CLASS_INFO, CLASS_ORDER } from '../content/lux.js';
import { API_URL, checkHealth } from '../services/api.js';

const STEPS = [
  ['Foto meja', 'Letakkan selembar kertas putih di meja, lalu foto dari posisi duduk.'],
  ['Cari kertas', 'Sistem menemukan kertas putih sebagai area acuan kecerahan.'],
  ['Ukur kecerahan', 'Histogram kecerahan kertas dianalisis pada skala cahaya linear.'],
  ['Hasil', 'Kelas pencahayaan, perkiraan lux, dan saran perbaikan.'],
];

/** Hanya tampil jika ada masalah; kalau backend sehat, tidak mengganggu. */
function BackendAlert() {
  const [status, setStatus] = useState('checking');
  useEffect(() => {
    let alive = true;
    checkHealth()
      .then((h) => alive && setStatus(h.status))
      .catch(() => alive && setStatus('down'));
    return () => {
      alive = false;
    };
  }, []);

  if (status === 'down') {
    return (
      <div className="banner banner-error">
        Server analisis tidak dapat dihubungi ({API_URL}). Jalankan backend terlebih dahulu.
      </div>
    );
  }
  if (status === 'mock') {
    return (
      <div className="banner banner-warning">
        Mode demo aktif: hasil dihitung perkiraan sederhana di browser, bukan model asli.
      </div>
    );
  }
  return null;
}

export default function HomePage() {
  return (
    <>
      <BackendAlert />

      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow">Pengolahan Citra Digital · Ruang Belajar</p>
          <h1 className="display">
            Cukupkah cahaya
            <br />
            <em>di meja belajarmu?</em>
          </h1>
          <p className="hero-lead">
            Foto meja belajar dengan selembar kertas putih, lalu ketahui apakah cahayanya kurang,
            cukup, atau berlebih, lengkap dengan perkiraan lux dan saran perbaikan.
          </p>
          <div className="hero-cta">
            <Link to="/upload" className="btn btn-primary btn-lg">
              Cek foto sekarang
            </Link>
            <Link to="/folder" className="btn btn-outline btn-lg">
              Proses satu folder
            </Link>
          </div>
        </div>
        <div className="hero-art">
          <LightCheckAnimation />
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <p className="eyebrow">Tiga kelas pencahayaan</p>
          <h2 className="display-sm">
            Apa arti <em>angka lux</em> untuk belajar?
          </h2>
        </div>
        <div className="class-grid">
          {CLASS_ORDER.map((k) => {
            const c = CLASS_INFO[k];
            return (
              <article key={k} className={`class-card card-${k}`}>
                <div className="class-card-top">
                  <LabelBadge label={k} />
                  <span className="class-range">{c.range}</span>
                </div>
                <h3>{c.headline}</h3>
                <p>{c.summary}</p>
                <div className={`study study-${c.studyTone}`}>
                  Layak untuk belajar: <strong>{c.studyOk}</strong>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <p className="eyebrow">Cara kerja</p>
          <h2 className="display-sm">
            Dari foto ke <em>keputusan</em>
          </h2>
        </div>
        <ol className="steps">
          {STEPS.map(([t, d], n) => (
            <li key={t}>
              <span className="step-num">{String(n + 1).padStart(2, '0')}</span>
              <h3>{t}</h3>
              <p>{d}</p>
            </li>
          ))}
        </ol>
        <p className="footnote">
          Perkiraan lux adalah estimasi dari foto, rata-rata meleset sekitar ±80 lux, dan bisa
          lebih jauh untuk kamera ponsel yang berbeda. Untuk pengukuran resmi gunakan lux meter.
        </p>
      </section>
    </>
  );
}
