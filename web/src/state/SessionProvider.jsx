import { createContext, useContext } from 'react';
import { useProcessingQueue } from '../hooks/useProcessingQueue.js';

const SessionContext = createContext(null);

/**
 * Antrean Upload dan Folder hidup di tingkat aplikasi agar tidak hilang saat pindah halaman,
 * dan disimpan ke cache sesi (IndexedDB) agar bertahan saat refresh.
 */
export function SessionProvider({ children }) {
  const upload = useProcessingQueue('upload');
  const folder = useProcessingQueue('folder');
  return <SessionContext.Provider value={{ upload, folder }}>{children}</SessionContext.Provider>;
}

/** @param {'upload'|'folder'} scope */
export function useSessionQueue(scope) {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSessionQueue harus dipakai di dalam <SessionProvider>');
  return ctx[scope];
}

export function useClearSession() {
  const ctx = useContext(SessionContext);
  return () => {
    ctx.upload.clear();
    ctx.folder.clear();
  };
}

export function useSessionCount() {
  const ctx = useContext(SessionContext);
  return ctx.upload.items.length + ctx.folder.items.length;
}
