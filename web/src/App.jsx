import { Link, NavLink, Route, Routes } from 'react-router-dom';
import HomePage from './pages/HomePage.jsx';
import UploadPage from './pages/UploadPage.jsx';
import FolderPage from './pages/FolderPage.jsx';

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
      <footer className="footer">Tugas Besar PCD · Kelompok Hmmmmm · RA</footer>
    </div>
  );
}
