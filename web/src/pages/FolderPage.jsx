import { useMemo, useRef, useState } from 'react';
import { useSessionQueue } from '../state/SessionProvider.jsx';
import { isAcceptedImage } from '../services/api.js';
import {
  LabelBadge,
  LuxValue,
  StatCard,
  StatusBadge,
  downloadCsv,
  formatSize,
} from '../components/common.jsx';
import ResultDetail from '../components/ResultDetail.jsx';

const FILTERS = [
  { key: 'all', label: 'Semua' },
  { key: 'ready', label: 'Siap' },
  { key: 'processing', label: 'Diproses' },
  { key: 'done', label: 'Selesai' },
  { key: 'failed', label: 'Gagal' },
];

export default function FolderPage() {
  const { items, summary, hydrated, meta, setMeta, addFiles, process, clear } =
    useSessionQueue('folder');
  const folderName = meta?.folderName ?? '';
  const skipped = meta?.skipped ?? 0;
  const [selected, setSelected] = useState(new Set());
  const [filter, setFilter] = useState('all');
  const [detailId, setDetailId] = useState(null);
  const [banner, setBanner] = useState(null);
  const inputRef = useRef(null);

  function onPickFolder(fileList) {
    const all = Array.from(fileList);
    if (all.length === 0) return;
    const images = all
      .filter(isAcceptedImage)
      .sort((a, b) => a.webkitRelativePath.localeCompare(b.webkitRelativePath));
    clear();
    setSelected(new Set());
    setFilter('all');
    setMeta({
      folderName: all[0].webkitRelativePath.split('/')[0] || 'folder',
      skipped: all.length - images.length,
    });
    addFiles(images, (f) => f.webkitRelativePath || f.name);
    setBanner(
      images.length
        ? { type: 'info', text: `${images.length} citra ditemukan. Pilih file lalu klik Proses.` }
        : { type: 'warning', text: 'Tidak ada file JPG/PNG di folder ini.' }
    );
  }

  const canProcess = (it) => it.status === 'ready' || it.status === 'failed';

  const visible = useMemo(
    () =>
      items.filter((it) => {
        if (filter === 'all') return true;
        if (filter === 'processing') return it.status === 'queued' || it.status === 'processing';
        return it.status === filter;
      }),
    [items, filter]
  );

  const visibleEligible = visible.filter(canProcess);
  const allSelected =
    visibleEligible.length > 0 && visibleEligible.every((it) => selected.has(it.id));

  function toggle(id) {
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  function toggleAll() {
    setSelected((prev) => {
      const next = new Set(prev);
      visibleEligible.forEach((it) => (allSelected ? next.delete(it.id) : next.add(it.id)));
      return next;
    });
  }

  function run(ids, what) {
    const n = process(ids);
    setSelected(new Set());
    setBanner(
      n > 0
        ? { type: 'success', text: `${n} file masuk antrean (${what}).` }
        : { type: 'warning', text: 'Tidak ada file yang bisa diproses.' }
    );
  }

  const selectedIds = [...selected].filter((id) => {
    const it = items.find((x) => x.id === id);
    return it && canProcess(it);
  });
  const eligibleIds = items.filter(canProcess).map((i) => i.id);
  const failedIds = items.filter((i) => i.status === 'failed').map((i) => i.id);
  const doneItems = items.filter((i) => i.status === 'done');

  const labelCounts = items.reduce((acc, it) => {
    if (it.result) acc[it.result.label] = (acc[it.result.label] || 0) + 1;
    return acc;
  }, {});

  return (
    <>
      <header className="page-head">
        <div>
          <p className="eyebrow">Proses folder</p>
          <h1 className="display-sm">
            Banyak foto, <em>sekali jalan</em>
          </h1>
          <p className="muted">
            Pilih satu folder berisi foto. Semua JPG/PNG di dalamnya (termasuk subfolder) dipindai,
            lalu bisa diproses sekaligus.
          </p>
        </div>
        <div className="toolbar-actions">
          <input
            ref={inputRef}
            type="file"
            hidden
            webkitdirectory=""
            directory=""
            multiple
            onChange={(e) => {
              onPickFolder(e.target.files);
              e.target.value = '';
            }}
          />
          <button
            className="btn btn-primary"
            onClick={() => inputRef.current?.click()}
            disabled={summary.processing > 0}
          >
            {folderName ? 'Ganti Folder' : 'Pilih Folder'}
          </button>
        </div>
      </header>

      {folderName && (
        <div className="folder-path">
          Folder: <strong>{folderName}</strong>
          {skipped > 0 && <span className="muted"> · {skipped} file non-citra dilewati</span>}
        </div>
      )}

      {banner && (
        <div className={`banner banner-${banner.type}`}>
          {banner.text}
          <button className="btn btn-ghost btn-sm" onClick={() => setBanner(null)}>
            Tutup
          </button>
        </div>
      )}

      {!hydrated ? (
        <div className="empty">
          <p className="muted">Memuat sesi…</p>
        </div>
      ) : !folderName ? (
        <div className="empty">
          <div className="empty-title">Belum ada folder dipilih</div>
          <p className="muted">Klik "Pilih Folder" untuk memindai foto dari komputer Anda.</p>
        </div>
      ) : (
        <>
          <div className="stats">
            <StatCard label="Total citra" value={summary.total} />
            <StatCard label="Siap diproses" value={summary.ready} />
            <StatCard label="Diproses" value={summary.processing} tone="busy" />
            <StatCard label="Selesai" value={summary.done} tone="done" />
            <StatCard label="Gagal" value={summary.failed} tone="failed" />
          </div>

          {summary.done > 0 && (
            <div className="dist">
              <span className="muted">Distribusi hasil:</span>
              {['kurang', 'cukup', 'berlebih'].map((l) => (
                <span key={l} className="dist-item">
                  <LabelBadge label={l} /> {labelCounts[l] || 0}
                </span>
              ))}
            </div>
          )}

          <div className="toolbar">
            <div className="tabs">
              {FILTERS.map((f) => (
                <button
                  key={f.key}
                  className={`tab ${filter === f.key ? 'tab-active' : ''}`}
                  onClick={() => setFilter(f.key)}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <div className="toolbar-actions">
              {failedIds.length > 0 && (
                <button className="btn" onClick={() => run(failedIds, 'coba ulang')}>
                  Coba ulang gagal ({failedIds.length})
                </button>
              )}
              <button
                className="btn btn-ghost"
                onClick={() => downloadCsv(items, `hasil_${folderName}.csv`)}
                disabled={summary.done === 0}
              >
                Unduh CSV
              </button>
              <button
                className="btn"
                onClick={() => run(selectedIds, 'terpilih')}
                disabled={selectedIds.length === 0}
              >
                Proses terpilih ({selectedIds.length})
              </button>
              <button
                className="btn btn-primary"
                onClick={() => run(eligibleIds, 'semua')}
                disabled={eligibleIds.length === 0}
              >
                Proses semua ({eligibleIds.length})
              </button>
            </div>
          </div>

          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th className="col-check">
                    <input
                      type="checkbox"
                      checked={allSelected}
                      onChange={toggleAll}
                      disabled={visibleEligible.length === 0}
                      aria-label="Pilih semua"
                    />
                  </th>
                  <th>File</th>
                  <th className="col-num">Ukuran</th>
                  <th>Status</th>
                  <th>Hasil</th>
                  <th className="col-num">Estimasi lux</th>
                  <th className="col-act">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {visible.length === 0 && (
                  <tr>
                    <td colSpan={7} className="muted center">
                      Tidak ada file pada filter ini.
                    </td>
                  </tr>
                )}
                {visible.map((it) => (
                  <tr key={it.id} className={selected.has(it.id) ? 'row-selected' : ''}>
                    <td className="col-check">
                      <input
                        type="checkbox"
                        checked={selected.has(it.id)}
                        onChange={() => toggle(it.id)}
                        disabled={!canProcess(it)}
                        aria-label={`Pilih ${it.name}`}
                      />
                    </td>
                    <td>
                      <div className="file-cell">
                        <img src={it.previewUrl} alt="" className="mini-thumb" loading="lazy" />
                        <div className="file-name" title={it.path}>
                          {it.path}
                          {it.error && <div className="error-text small">{it.error}</div>}
                        </div>
                      </div>
                    </td>
                    <td className="col-num">{formatSize(it.size)}</td>
                    <td>
                      <StatusBadge status={it.status} />
                    </td>
                    <td>{it.result ? <LabelBadge label={it.result.label} /> : '-'}</td>
                    <td className="col-num">
                      <LuxValue result={it.result} />
                    </td>
                    <td className="col-act">
                      {canProcess(it) && (
                        <button className="btn btn-sm" onClick={() => run([it.id], it.name)}>
                          {it.status === 'failed' ? 'Ulang' : 'Proses'}
                        </button>
                      )}
                      {it.status === 'done' && (
                        <button className="btn btn-sm" onClick={() => setDetailId(it.id)}>
                          Detail
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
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
