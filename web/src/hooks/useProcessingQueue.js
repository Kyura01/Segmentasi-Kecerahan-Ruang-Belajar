import { useCallback, useEffect, useRef, useState } from 'react';
import { classifyImage } from '../services/api.js';

/**
 * Status item: 'ready' | 'queued' | 'processing' | 'done' | 'failed'
 *
 * @typedef {Object} QueueItem
 * @property {string} id
 * @property {File} file
 * @property {string} name
 * @property {string} path        path relatif (untuk folder) atau nama file
 * @property {number} size
 * @property {string} previewUrl
 * @property {string} status
 * @property {import('../services/api.js').ClassificationResult|null} result
 * @property {string|null} error
 */

let seq = 0;
const CONCURRENCY = 2;

export function useProcessingQueue() {
  const [items, setItems] = useState([]);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const running = useRef(0);
  const pending = useRef([]);

  // Lepas object URL saat unmount
  useEffect(
    () => () => itemsRef.current.forEach((it) => URL.revokeObjectURL(it.previewUrl)),
    []
  );

  const patch = useCallback((id, changes) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...changes } : it)));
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

  /** Tambah file. `getPath` opsional untuk path relatif folder. */
  const addFiles = useCallback((files, getPath = (f) => f.name) => {
    const fresh = files.map((file) => ({
      id: `f${++seq}`,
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
    return fresh;
  }, []);

  /** Masukkan id ke antrean. Item yang sedang diproses/antre diabaikan. */
  const process = useCallback(
    (ids) => {
      const eligible = ids.filter((id) => {
        const it = itemsRef.current.find((x) => x.id === id);
        return it && it.status !== 'queued' && it.status !== 'processing';
      });
      if (eligible.length === 0) return 0;
      setItems((prev) =>
        prev.map((it) => (eligible.includes(it.id) ? { ...it, status: 'queued', error: null } : it))
      );
      pending.current.push(...eligible);
      // tunggu state antre ter-commit agar itemsRef terbaru
      setTimeout(pump, 0);
      return eligible.length;
    },
    [pump]
  );

  const remove = useCallback((id) => {
    setItems((prev) => {
      const it = prev.find((x) => x.id === id);
      if (it) URL.revokeObjectURL(it.previewUrl);
      return prev.filter((x) => x.id !== id);
    });
    pending.current = pending.current.filter((x) => x !== id);
  }, []);

  const clear = useCallback(() => {
    itemsRef.current.forEach((it) => URL.revokeObjectURL(it.previewUrl));
    pending.current = [];
    setItems([]);
  }, []);

  const summary = {
    total: items.length,
    ready: items.filter((i) => i.status === 'ready').length,
    processing: items.filter((i) => i.status === 'queued' || i.status === 'processing').length,
    done: items.filter((i) => i.status === 'done').length,
    failed: items.filter((i) => i.status === 'failed').length,
  };

  return { items, summary, addFiles, process, remove, clear };
}
