import { Link, NavLink, Route, Routes } from 'react-router-dom';
import HomePage from './pages/HomePage.jsx';
import UploadPage from './pages/UploadPage.jsx';
import FolderPage from './pages/FolderPage.jsx';
import { useClearSession, useSessionCount } from './state/SessionProvider.jsx';

function SessionNote() {
  const count = useSessionCount();
  const clearSession = useClearSession();
  if (count === 0) return null;
  return (
    <div className="session-note">
      {count} foto tersimpan di browser ini sampai tab ditutup.
      <button
        className="link-btn"
        onClick={() => {
          if (window.confirm('Hapus semua foto dan hasil di sesi ini?')) clearSession();
        }}
      >
        Hapus data sesi
      </button>
    </div>
  );
}

const NAV = [
  { to: '/', label: 'Beranda', end: true },
  { to: '/upload', label: 'Proses Upload' },
  { to: '/folder', label: 'Proses Folder' },
];

export default function App() {
  return (
    <div className="app">
      <header className="topbar">
        <Link to="/" className="brand">
          Cek <em>Cahaya</em>
        </Link>
        <nav className="topnav">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} className="nav-link">
              {n.label}
            </NavLink>
          ))}
        </nav>
        <Link to="/upload" className="btn btn-primary btn-sm topbar-cta">
          Cek cahaya
        </Link>
      </header>
      <main className="content">
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/upload" element={<UploadPage />} />
          <Route path="/folder" element={<FolderPage />} />
        </Routes>
      </main>
      <footer className="footer">
        <SessionNote />
        <div>Tugas Besar PCD · Kelompok Hmmmmm · RA</div>
      </footer>
    </div>
  );
}
