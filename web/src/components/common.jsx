import { CLASS_INFO, formatLux } from '../content/lux.js';

const STATUS_INFO = {
  ready: { text: 'Siap', cls: 'st-ready' },
  queued: { text: 'Antre', cls: 'st-busy' },
  processing: { text: 'Diproses', cls: 'st-busy' },
  done: { text: 'Selesai', cls: 'st-done' },
  failed: { text: 'Gagal', cls: 'st-failed' },
};

export function LabelBadge({ label, size }) {
  const info = CLASS_INFO[label];
  if (!info) return <span className="muted">–</span>;
  return (
    <span className={`badge label-${label} ${size === 'lg' ? 'badge-lg' : ''}`}>
      <span className="badge-dot" />
      {info.text}
    </span>
  );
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

export function LuxValue({ result, className = '' }) {
  if (!result || result.lux_estimate == null) return <span className="muted">–</span>;
  return <span className={`lux-inline ${className}`}>≈ {formatLux(result.lux_estimate)} lux</span>;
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
export function RoiImage({ src, roi, alt, showRoi = true, onLoad }) {
  return (
    <div className="roi-wrap">
      <img src={src} alt={alt} onLoad={onLoad} />
      {roi && showRoi && (
        <div
          className="roi-box"
          style={{
            left: `${roi.x * 100}%`,
            top: `${roi.y * 100}%`,
            width: `${roi.w * 100}%`,
            height: `${roi.h * 100}%`,
          }}
        >
          <span className="roi-tag">ROI kertas</span>
        </div>
      )}
    </div>
  );
}

/** Unduh hasil sebagai CSV. */
export function downloadCsv(items, filename = 'hasil_pencahayaan.csv') {
  const keys = ['mean', 'median', 'std', 'p5', 'p95', 'entropy', 'prop_dark', 'prop_bright'];
  const header = ['filename', 'status', 'label', 'lux_estimate', 'confidence', 'roi_source', ...keys, 'error'];
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = items.map((it) => {
    const r = it.result;
    return [
      it.path,
      it.status,
      r?.label,
      r?.lux_estimate,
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
