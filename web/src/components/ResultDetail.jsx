import { useEffect, useState } from 'react';
import { CLASS_INFO, CLASS_ORDER, LUX_SCALE_MAX, formatLux, luxConsistent } from '../content/lux.js';
import { LabelBadge, RoiImage, formatSize } from './common.jsx';

const FEATURE_LABELS = {
  mean: 'Mean',
  median: 'Median',
  std: 'Simpangan baku',
  p5: 'Persentil 5',
  p95: 'Persentil 95',
  entropy: 'Entropy',
  prop_dark: 'Proporsi gelap',
  prop_bright: 'Proporsi terang',
};

const pct = (v) => `${Math.min(100, Math.max(0, (v / LUX_SCALE_MAX) * 100))}%`;

function LuxScale({ lux, mae }) {
  return (
    <div className="lux-scale" aria-label={`Skala lux, perkiraan ${formatLux(lux)} lux`}>
      <div className="lux-track">
        {CLASS_ORDER.map((k) => {
          const c = CLASS_INFO[k];
          const end = Math.min(c.max, LUX_SCALE_MAX);
          return (
            <div
              key={k}
              className={`lux-zone zone-${k}`}
              style={{ left: pct(c.min), width: `calc(${pct(end)} - ${pct(c.min)})` }}
            />
          );
        })}
        {lux != null && mae != null && (
          <div
            className="lux-band"
            style={{ left: pct(lux - mae), width: `calc(${pct(lux + mae)} - ${pct(lux - mae)})` }}
          />
        )}
        {lux != null && <div className="lux-marker" style={{ left: pct(lux) }} />}
      </div>
      <div className="lux-ticks">
        <span style={{ left: '0%' }}>0</span>
        <span style={{ left: pct(250) }}>250</span>
        <span style={{ left: pct(500) }}>500</span>
        <span style={{ left: '100%' }}>1000+</span>
      </div>
    </div>
  );
}

/**
 * Detail hasil bergaya halaman produk.
 * @param {{ items: any[], activeId: string|null, onSelect: (id:string)=>void, onClose: ()=>void }} props
 *   items = item yang ditampilkan di strip thumbnail (biasanya yang sudah selesai).
 */
export default function ResultDetail({ items, activeId, onSelect, onClose }) {
  const [showRoi, setShowRoi] = useState(true);
  const [dims, setDims] = useState(null);
  const idx = items.findIndex((i) => i.id === activeId);
  const item = idx >= 0 ? items[idx] : null;

  useEffect(() => {
    if (!item) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight' && idx < items.length - 1) onSelect(items[idx + 1].id);
      if (e.key === 'ArrowLeft' && idx > 0) onSelect(items[idx - 1].id);
    };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [item, idx, items, onClose, onSelect]);

  useEffect(() => setDims(null), [activeId]);

  if (!item) return null;
  const r = item.result;
  const info = r ? CLASS_INFO[r.label] : null;
  // resolusi asli disimpan saat ditambahkan; pratinjau setelah refresh adalah salinan yang diperkecil
  const shownDims = item.width ? { w: item.width, h: item.height } : dims;
  const hasLux = r && r.lux_estimate != null;
  const consistent = r ? luxConsistent(r.label, r.lux_estimate) : true;

  return (
    <div className="detail-backdrop" onClick={onClose}>
      <div className="detail" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div className="detail-top">
          <span className="eyebrow">
            Hasil {idx + 1} dari {items.length}
          </span>
          <div className="detail-nav">
            <button
              className="btn btn-outline btn-sm"
              onClick={() => onSelect(items[idx - 1].id)}
              disabled={idx <= 0}
              aria-label="Sebelumnya"
            >
              ←
            </button>
            <button
              className="btn btn-outline btn-sm"
              onClick={() => onSelect(items[idx + 1].id)}
              disabled={idx >= items.length - 1}
              aria-label="Berikutnya"
            >
              →
            </button>
            <button className="btn btn-primary btn-sm" onClick={onClose}>
              Tutup
            </button>
          </div>
        </div>

        <div className="detail-body">
          {/* Kiri: galeri */}
          <section className="detail-gallery">
            <div className="detail-hero">
              <RoiImage
                src={item.previewUrl}
                roi={r?.roi}
                alt={item.name}
                showRoi={showRoi}
                onLoad={(e) => setDims({ w: e.target.naturalWidth, h: e.target.naturalHeight })}
              />
              {r?.roi && (
                <div className="seg-toggle" role="group" aria-label="Tampilan citra">
                  <button className={showRoi ? 'on' : ''} onClick={() => setShowRoi(true)}>
                    Dengan ROI
                  </button>
                  <button className={!showRoi ? 'on' : ''} onClick={() => setShowRoi(false)}>
                    Asli
                  </button>
                </div>
              )}
            </div>
            {items.length > 1 && (
              <div className="thumb-strip">
                {items.map((it) => (
                  <button
                    key={it.id}
                    className={`thumb-btn ${it.id === activeId ? 'active' : ''}`}
                    onClick={() => onSelect(it.id)}
                    title={it.name}
                  >
                    <img src={it.previewUrl} alt={it.name} loading="lazy" />
                    {it.result && <span className={`thumb-dot dot-${it.result.label}`} />}
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* Kanan: informasi */}
          <section className="detail-info">
            <h2 className="detail-title" title={item.path}>
              {item.name}
            </h2>
            <div className="detail-meta">
              {formatSize(item.size)}
              {shownDims && ` · ${shownDims.w} × ${shownDims.h} px`}
              {item.path !== item.name && ` · ${item.path}`}
            </div>

            {!r ? (
              <p className={item.error ? 'error-text' : 'muted'}>{item.error || 'Belum diproses.'}</p>
            ) : (
              <>
                <div className="detail-price">
                  {hasLux ? (
                    <>
                      <span className="lux-big">≈ {formatLux(r.lux_estimate)}</span>
                      <span className="lux-unit">lux</span>
                      {r.lux_mae != null && <span className="lux-pm">± {r.lux_mae}</span>}
                    </>
                  ) : (
                    <span className="lux-big">{info.range}</span>
                  )}
                </div>

                <div className="detail-verdict">
                  <LabelBadge label={r.label} size="lg" />
                  <span className={`study study-${info.studyTone}`}>
                    Layak untuk belajar: <strong>{info.studyOk}</strong>
                  </span>
                </div>

                <h3 className="detail-headline">{info.headline}</h3>
                <p className="detail-desc">{info.summary}</p>

                {!consistent && (
                  <p className="note">
                    Estimasi lux berada di luar rentang kelas {info.text.toLowerCase()} ({info.range}).
                    Kondisi ini dekat ambang, jadi hasilnya kurang pasti.
                  </p>
                )}

                {hasLux && <LuxScale lux={r.lux_estimate} mae={r.lux_mae} />}

                <dl className="spec">
                  <dt>Kelas</dt>
                  <dd>{info.text}</dd>
                  <dt>Rentang kelas</dt>
                  <dd>{info.range}</dd>
                  {hasLux && (
                    <>
                      <dt>Estimasi lux</dt>
                      <dd>
                        ≈ {formatLux(r.lux_estimate)} lux
                        {r.lux_mae != null && ` (rata-rata meleset ±${r.lux_mae} lux)`}
                      </dd>
                    </>
                  )}
                  <dt>Acuan</dt>
                  <dd>SNI 6197: ruang belajar 250–300 lux. EN 12464-1: baca-tulis 500 lux.</dd>
                  <dt>Keyakinan model</dt>
                  <dd>{(r.confidence * 100).toFixed(0)}%</dd>
                  <dt>Area acuan</dt>
                  <dd>
                    {r.roi_source === 'otsu'
                      ? 'Kertas putih terdeteksi otomatis'
                      : 'Kertas tidak terdeteksi, memakai area tengah foto'}
                  </dd>
                  <dt>Waktu proses</dt>
                  <dd>{r.duration_ms} ms</dd>
                </dl>

                {info.tips.length > 0 && (
                  <div className="tips">
                    <h4>Saran</h4>
                    <ul>
                      {info.tips.map((t) => (
                        <li key={t}>{t}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <details className="tech">
                  <summary>Detail teknis</summary>
                  {r.probabilities && (
                    <>
                      <h4>Probabilitas kelas</h4>
                      <div className="probs">
                        {CLASS_ORDER.map((k) => {
                          const p = r.probabilities[k] ?? 0;
                          return (
                            <div key={k} className="prob-row">
                              <span>{CLASS_INFO[k].text}</span>
                              <div className="prob-bar">
                                <div className={`prob-fill fill-${k}`} style={{ width: `${p * 100}%` }} />
                              </div>
                              <span className="num">{(p * 100).toFixed(0)}%</span>
                            </div>
                          );
                        })}
                      </div>
                    </>
                  )}
                  <h4>Fitur histogram ROI (skala linear)</h4>
                  <dl className="spec spec-compact">
                    {Object.entries(r.features).map(([k, v]) => (
                      <div key={k} className="spec-row">
                        <dt>{FEATURE_LABELS[k] ?? k}</dt>
                        <dd className="num">{v.toFixed(4)}</dd>
                      </div>
                    ))}
                  </dl>
                </details>
              </>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
