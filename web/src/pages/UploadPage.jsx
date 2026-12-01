import { useRef, useState } from 'react';
import { useSessionQueue } from '../state/SessionProvider.jsx';
import { isAcceptedImage } from '../services/api.js';
import {
  LabelBadge,
  LuxValue,
  RoiImage,
  StatusBadge,
  downloadCsv,
  formatSize,
} from '../components/common.jsx';
import ResultDetail from '../components/ResultDetail.jsx';

export default function UploadPage() {
  const { items, summary, hydrated, addFiles, process, remove, clear } = useSessionQueue('upload');
  const [dragging, setDragging] = useState(false);
  const [rejected, setRejected] = useState([]);
  const [detailId, setDetailId] = useState(null);
  const inputRef = useRef(null);

  function handleFiles(fileList) {
    const all = Array.from(fileList);
    const ok = all.filter(isAcceptedImage);
    setRejected(all.filter((f) => !isAcceptedImage(f)).map((f) => f.name));
    if (ok.length) addFiles(ok);
  }

  function onDrop(e) {
    e.preventDefault();
    setDragging(false);
    handleFiles(e.dataTransfer.files);
  }

  const readyIds = items.filter((i) => i.status === 'ready' || i.status === 'failed').map((i) => i.id);
  const doneItems = items.filter((i) => i.status === 'done');

  return (
    <>
      <header className="page-head">
        <div>
          <p className="eyebrow">Proses upload</p>
          <h1 className="display-sm">
            Cek <em>foto meja</em> belajarmu
          </h1>
          <p className="muted">
            Unggah foto meja belajar (JPG/PNG) dengan selembar kertas putih di atasnya sebagai acuan.
          </p>
        </div>
      </header>

      <div
        className={`dropzone ${dragging ? 'dropzone-active' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        onClick={() => inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && inputRef.current?.click()}
      >
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png"
          multiple
          hidden
          onChange={(e) => {
            handleFiles(e.target.files);
            e.target.value = '';
          }}
        />
        <div className="dropzone-title">Seret foto ke sini atau klik untuk memilih</div>
        <div className="muted">Bisa lebih dari satu file · JPG, PNG</div>
      </div>

      {rejected.length > 0 && (
        <div className="banner banner-warning">
          Dilewati karena bukan JPG/PNG: {rejected.join(', ')}
          <button className="btn btn-ghost btn-sm" onClick={() => setRejected([])}>
            Tutup
          </button>
        </div>
      )}

      {!hydrated && <p className="muted">Memuat sesi…</p>}

      {items.length > 0 && (
        <>
          <div className="toolbar">
            <span className="muted">
              {summary.total} file · {summary.done} selesai · {summary.processing} diproses ·{' '}
              {summary.failed} gagal
            </span>
            <div className="toolbar-actions">
              <button className="btn btn-ghost" onClick={clear} disabled={summary.processing > 0}>
                Kosongkan
              </button>
              <button
                className="btn btn-ghost"
                onClick={() => downloadCsv(items, 'hasil_upload.csv')}
                disabled={summary.done === 0}
              >
                Unduh CSV
              </button>
              <button
                className="btn btn-primary"
                onClick={() => process(readyIds)}
                disabled={readyIds.length === 0}
              >
                Proses {readyIds.length > 0 ? `(${readyIds.length})` : ''}
              </button>
            </div>
          </div>

          <div className="card-grid">
            {items.map((it) => (
              <div key={it.id} className="result-card">
                <button
                  className="thumb"
                  onClick={() => it.status === 'done' && setDetailId(it.id)}
                  disabled={it.status !== 'done'}
                  title={it.status === 'done' ? 'Lihat detail' : it.name}
                >
                  <RoiImage src={it.previewUrl} roi={it.result?.roi} alt={it.name} />
                </button>
                <div className="result-body">
                  <div className="result-name" title={it.name}>
                    {it.name}
                  </div>
                  <div className="muted small">{formatSize(it.size)}</div>
                  <div className="result-row">
                    {it.status === 'done' ? (
                      <LabelBadge label={it.result.label} />
                    ) : (
                      <StatusBadge status={it.status} />
                    )}
                    {it.status === 'done' && <LuxValue result={it.result} />}
                  </div>
                  {it.error && <div className="error-text small">{it.error}</div>}
                  <div className="result-actions">
                    {(it.status === 'ready' || it.status === 'failed') && (
                      <button className="btn btn-sm" onClick={() => process([it.id])}>
                        {it.status === 'failed' ? 'Coba lagi' : 'Proses'}
                      </button>
                    )}
                    {it.status === 'done' && (
                      <button className="btn btn-sm" onClick={() => setDetailId(it.id)}>
                        Detail
                      </button>
                    )}
                    {it.status !== 'queued' && it.status !== 'processing' && (
                      <button className="btn btn-sm btn-ghost" onClick={() => remove(it.id)}>
                        Hapus
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      <ResultDetail
        items={doneItems}
        activeId={detailId}
        onSelect={setDetailId}
        onClose={() => setDetailId(null)}
      />
    </>
  );
}
