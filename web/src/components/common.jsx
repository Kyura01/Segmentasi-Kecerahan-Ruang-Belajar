export const LABEL_INFO = {
  kurang: { text: 'Kurang', range: '< 250 lux', cls: 'label-kurang' },
  cukup: { text: 'Cukup', range: '250–500 lux', cls: 'label-cukup' },
  berlebih: { text: 'Berlebih', range: '> 500 lux', cls: 'label-berlebih' },
};

const STATUS_INFO = {
  ready: { text: 'Siap', cls: 'st-ready' },
  queued: { text: 'Antre', cls: 'st-busy' },
  processing: { text: 'Diproses', cls: 'st-busy' },
  done: { text: 'Selesai', cls: 'st-done' },
  failed: { text: 'Gagal', cls: 'st-failed' },
};

export function LabelBadge({ label }) {
  const info = LABEL_INFO[label];
  if (!info) return <span className="muted">-</span>;
  return <span className={`badge ${info.cls}`}>{info.text}</span>;
}

export function StatusBadge({ status }) {
  const info = STATUS_INFO[status] ?? { text: status, cls: '' };
  return (
    <span className={`badge ${info.cls}`}>
      {status === 'processing' && <span className="spinner" />}
      {info.text}
    </span>
  );
}

export function StatCard({ label, value, tone }) {
  return (
    <div className={`stat ${tone ? `stat-${tone}` : ''}`}>
      <div className="stat-value">{value}</div>
      <div className="stat-label">{label}</div>
    </div>
  );
}

export function formatSize(bytes) {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / 1024 ** i).toFixed(i ? 1 : 0)} ${units[i]}`;
}

/** Citra dengan kotak ROI digambar di atasnya (koordinat relatif 0..1). */
export function RoiImage({ src, roi, alt }) {
  return (
    <div className="roi-wrap">
      <img src={src} alt={alt} />
      {roi && (
        <div
          className="roi-box"
          style={{
            left: `${roi.x * 100}%`,
            top: `${roi.y * 100}%`,
            width: `${roi.w * 100}%`,
            height: `${roi.h * 100}%`,
          }}
        />
      )}
    </div>
  );
}

const FEATURE_LABELS = {
  mean: 'Mean',
  median: 'Median',
  std: 'Std',
  p5: 'Persentil 5',
  p95: 'Persentil 95',
  entropy: 'Entropy',
  prop_dark: 'Proporsi gelap',
  prop_bright: 'Proporsi terang',
};

/** Panel detail hasil satu item. */
export function ResultDetail({ item, onClose }) {
  if (!item) return null;
  const r = item.result;
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3 title={item.path}>{item.name}</h3>
          <button className="btn btn-ghost" onClick={onClose}>
            Tutup
          </button>
        </div>
        <div className="detail-grid">
          <RoiImage src={item.previewUrl} roi={r?.roi} alt={item.name} />
          <div>
            {r ? (
              <>
                <div className="detail-label">
                  <LabelBadge label={r.label} />
                  <span className="muted">{LABEL_INFO[r.label]?.range}</span>
                </div>
                <dl className="kv">
                  <dt>Keyakinan</dt>
                  <dd>{(r.confidence * 100).toFixed(0)}%</dd>
                  <dt>Sumber ROI</dt>
                  <dd>{r.roi_source}</dd>
                  <dt>Waktu proses</dt>
                  <dd>{r.duration_ms} ms</dd>
                </dl>
                {r.probabilities && (
                  <>
                    <h4>Probabilitas kelas</h4>
                    <dl className="kv">
                      {['kurang', 'cukup', 'berlebih'].map((k) => (
                        <div key={k} className="kv-row">
                          <dt>{LABEL_INFO[k].text}</dt>
                          <dd>{((r.probabilities[k] ?? 0) * 100).toFixed(1)}%</dd>
                        </div>
                      ))}
                    </dl>
                  </>
                )}
                <h4>Fitur histogram (ROI, linear)</h4>
                <dl className="kv">
                  {Object.entries(r.features).map(([k, v]) => (
                    <div key={k} className="kv-row">
                      <dt>{FEATURE_LABELS[k] ?? k}</dt>
                      <dd>{v.toFixed(4)}</dd>
                    </div>
                  ))}
                </dl>
              </>
            ) : item.error ? (
              <p className="error-text">{item.error}</p>
            ) : (
              <p className="muted">Belum diproses.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Unduh hasil sebagai CSV. */
export function downloadCsv(items, filename = 'hasil_pencahayaan.csv') {
  const keys = ['mean', 'median', 'std', 'p5', 'p95', 'entropy', 'prop_dark', 'prop_bright'];
  const header = ['filename', 'status', 'label', 'confidence', 'roi_source', ...keys, 'error'];
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = items.map((it) => {
    const r = it.result;
    return [
      it.path,
      it.status,
      r?.label,
      r ? r.confidence.toFixed(3) : '',
      r?.roi_source,
      ...keys.map((k) => (r ? r.features[k].toFixed(6) : '')),
      it.error,
    ]
      .map(esc)
      .join(',');
  });
  const blob = new Blob([[header.join(','), ...rows].join('\n')], { type: 'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}
