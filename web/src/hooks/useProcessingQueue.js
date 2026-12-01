import { useCallback, useEffect, useRef, useState } from 'react';
import { classifyImage } from '../services/api.js';
import {
  clearScope,
  deleteItem,
  loadItems,
  loadMeta,
  makeStoredImage,
  newId,
  putItem,
  saveMeta,
  updateItem,
} from '../services/sessionCache.js';

/**
 * Status item: 'ready' | 'queued' | 'processing' | 'done' | 'failed'
 *
 * @typedef {Object} QueueItem
 * @property {string} id
 * @property {File} file          file yang dikirim ke backend
 * @property {string} name
 * @property {string} path        path relatif (untuk folder) atau nama file
 * @property {number} size        ukuran file asli (byte)
 * @property {number} [width]     resolusi asli
 * @property {number} [height]
 * @property {string} previewUrl
 * @property {string} status
 * @property {import('../services/api.js').ClassificationResult|null} result
 * @property {string|null} error
 */

const CONCURRENCY = 2;
let orderSeq = Date.now();

/** Antrean proses yang hasilnya disimpan di cache sesi (lihat services/sessionCache.js). */
export function useProcessingQueue(scope) {
  const [items, setItems] = useState([]);
  const [meta, setMetaState] = useState(null);
  const [hydrated, setHydrated] = useState(false);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const running = useRef(0);
  const pending = useRef([]);
  const pumpRef = useRef(() => {});

  const patch = useCallback((id, changes) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...changes } : it)));
    updateItem(id, changes);
  }, []);

  const pump = useCallback(() => {
    while (running.current < CONCURRENCY && pending.current.length > 0) {
      const id = pending.current.shift();
      const item = itemsRef.current.find((it) => it.id === id);
      if (!item) continue;
      running.current++;
      patch(id, { status: 'processing', error: null });
      classifyImage(item.file)
        .then((result) => patch(id, { status: 'done', result }))
        .catch((err) => patch(id, { status: 'failed', error: err.message || String(err) }))
        .finally(() => {
          running.current--;
          pump();
        });
    }
  }, [patch]);
  pumpRef.current = pump;

  // Muat sesi tersimpan, lalu lanjutkan item yang terputus saat refresh.
  useEffect(() => {
    let alive = true;
    Promise.all([loadItems(scope), loadMeta(scope)]).then(([records, savedMeta]) => {
      if (!alive) return;
      const restored = records.map((r) => ({
        id: r.id,
        file: new File([r.blob], r.name, { type: r.blob.type }),
        name: r.name,
        path: r.path,
        size: r.size,
        width: r.width,
        height: r.height,
        previewUrl: URL.createObjectURL(r.blob),
        status: r.status,
        result: r.result ?? null,
        error: r.error ?? null,
      }));
      setItems((prev) => {
        const next = [...restored, ...prev.filter((p) => !restored.some((r) => r.id === p.id))];
        itemsRef.current = next;
        return next;
      });
      if (savedMeta) setMetaState(savedMeta);
      setHydrated(true);
      const interrupted = restored.filter((r) => r.status === 'queued' || r.status === 'processing');
      if (interrupted.length) {
        pending.current.push(...interrupted.map((r) => r.id));
        setTimeout(() => pumpRef.current(), 0);
      }
    });
    return () => {
      alive = false;
    };
  }, [scope]);

  /** Tambah file. `getPath` opsional untuk path relatif folder. */
  const addFiles = useCallback(
    (files, getPath = (f) => f.name) => {
      const fresh = files.map((file) => ({
        id: newId(),
        order: orderSeq++,
        file,
        name: file.name,
        path: getPath(file),
        size: file.size,
        previewUrl: URL.createObjectURL(file),
        status: 'ready',
        result: null,
        error: null,
      }));
      setItems((prev) => [...prev, ...fresh]);

      // Simpan salinan kecil ke cache di latar belakang; status terbaru diambil saat menyimpan.
      fresh.forEach(async (it) => {
        try {
          const { blob, width, height } = await makeStoredImage(it.file);
          patch(it.id, { width, height });
          const latest = itemsRef.current.find((x) => x.id === it.id);
          if (!latest) return; // sudah dihapus
          await putItem({
            id: it.id,
            scope,
            order: it.order,
            name: it.name,
            path: it.path,
            size: it.size,
            width,
            height,
            status: latest.status,
            result: latest.result,
            error: latest.error,
            blob,
          });
        } catch {
          /* citra tidak bisa dibaca: biarkan hanya di memori, backend akan menolaknya */
        }
      });
      return fresh;
    },
    [scope, patch]
  );

  /** Masukkan id ke antrean. Item yang sedang diproses/antre diabaikan. */
  const process = useCallback(
    (ids) => {
      const eligible = ids.filter((id) => {
        const it = itemsRef.current.find((x) => x.id === id);
        return it && it.status !== 'queued' && it.status !== 'processing';
      });
      if (eligible.length === 0) return 0;
      eligible.forEach((id) => patch(id, { status: 'queued', error: null }));
      pending.current.push(...eligible);
      // tunggu state antre ter-commit agar itemsRef terbaru
      setTimeout(pump, 0);
      return eligible.length;
    },
    [pump, patch]
  );

  const remove = useCallback((id) => {
    setItems((prev) => {
      const it = prev.find((x) => x.id === id);
      if (it) URL.revokeObjectURL(it.previewUrl);
      return prev.filter((x) => x.id !== id);
    });
    pending.current = pending.current.filter((x) => x !== id);
    deleteItem(id);
  }, []);

  const clear = useCallback(() => {
    itemsRef.current.forEach((it) => URL.revokeObjectURL(it.previewUrl));
    itemsRef.current = [];
    pending.current = [];
    setItems([]);
    setMetaState(null);
    clearScope(scope);
  }, [scope]);

  /** Data kecil tambahan per halaman (mis. nama folder) yang ikut tersimpan di sesi. */
  const setMeta = useCallback(
    (value) => {
      setMetaState(value);
      saveMeta(scope, value);
    },
    [scope]
  );

  const summary = {
    total: items.length,
    ready: items.filter((i) => i.status === 'ready').length,
    processing: items.filter((i) => i.status === 'queued' || i.status === 'processing').length,
    done: items.filter((i) => i.status === 'done').length,
    failed: items.filter((i) => i.status === 'failed').length,
  };

  return { items, summary, hydrated, meta, setMeta, addFiles, process, remove, clear };
}
