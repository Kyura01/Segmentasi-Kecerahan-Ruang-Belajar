import { NavLink, Route, Routes } from 'react-router-dom';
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
    <div className="layout">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-dot" />
          Cek Pencahayaan
        </div>
        <nav>
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} className="nav-link">
              {n.label}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-foot">Tubes PCD · Kelompok Hmmmmm</div>
      </aside>
      <main className="content">
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/upload" element={<UploadPage />} />
          <Route path="/folder" element={<FolderPage />} />
        </Routes>
      </main>
    </div>
  );
}
