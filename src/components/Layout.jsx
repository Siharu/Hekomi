import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Bookmark,
  CalendarDays,
  Compass,
  Database,
  Home,
  Monitor,
  Moon,
  Search,
  Sun,
} from 'lucide-react';
import { useApp } from '../lib/library.jsx';

const THEME_META = {
  midnight: { label: 'Midnight', Icon: Moon },
  dawn: { label: 'Dawn', Icon: Sun },
  auto: { label: 'Auto', Icon: Monitor },
};

export default function Layout({ children }) {
  const { themePref, cycleTheme, toasts, library } = useApp();
  const [query, setQuery] = useState('');
  const searchRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleSearch = (e) => {
    e.preventDefault();
    const q = query.trim();
    navigate(q ? `/discover?q=${encodeURIComponent(q)}` : '/discover');
    searchRef.current?.blur();
  };

  const ThemeIcon = THEME_META[themePref]?.Icon || Moon;
  const themeLabel = THEME_META[themePref]?.label || 'Midnight';
  const totalSaved = library.anime.length + library.manga.length;

  return (
    <>
      <header className="topbar">
        <div className="container topbar-inner">
          <Link to="/" className="brand-link" aria-label="Hekomi Home">
            <span className="brand-mark">
              <img src="/hekomi-dual-mark.svg" alt="" />
            </span>
            <span className="brand-text">
              <span className="brand-title">
                Hekomi <span className="brand-jp">へこみ</span>
              </span>
              <span className="brand-sub">Anime · Manga · After Hours</span>
            </span>
          </Link>

          <nav className="desktop-nav" aria-label="Primary navigation">
            <NavLink to="/" end>
              Home
            </NavLink>
            <NavLink to="/discover">Discover</NavLink>
            <NavLink to="/calendar">Calendar</NavLink>
            <NavLink to="/library">
              Library{totalSaved > 0 ? ` (${totalSaved})` : ''}
            </NavLink>
          </nav>

          <div className="topbar-right">
            <form className="quick-search-form" onSubmit={handleSearch} role="search">
              <Search size={15} className="quick-search-icon" aria-hidden="true" />
              <input
                ref={searchRef}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search titles..."
                aria-label="Quick search anime and manga"
              />
              <span className="quick-search-kbd" aria-hidden="true">
                /
              </span>
            </form>

            <button
              type="button"
              className="theme-pill"
              onClick={cycleTheme}
              title={`Theme: ${themeLabel} (click to switch)`}
              aria-label={`Switch theme, currently ${themeLabel}`}
            >
              <ThemeIcon size={15} aria-hidden="true" />
              <span>{themeLabel}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="container page-main">{children}</main>

      <footer className="site-footer">
        <div className="container footer-inner">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Database size={15} color="var(--mint)" aria-hidden="true" />
            <span>
              <strong>Hekomi v1.0</strong> — self-owned catalog snapshot (manami-project ODbL + AniList + MangaDex). No scraped manga sites.
            </span>
          </div>
          <div className="footer-links">
            <Link to="/season/fall-2026">Fall 2026</Link>
            <Link to="/season/winter-2027">Winter 2027</Link>
            <Link to="/genre/action">Action</Link>
            <Link to="/genre/fantasy">Fantasy</Link>
            <Link to="/genre/romance">Romance</Link>
            <Link to="/calendar">Calendar</Link>
            <Link to="/library">Library &amp; MAL</Link>
            <a href="https://github.com/Siharu/Hekomi" target="_blank" rel="noreferrer">
              GitHub ↗
            </a>
          </div>
        </div>
      </footer>

      <nav className="mobile-nav" aria-label="Mobile navigation">
        <NavLink to="/" end>
          <Home size={18} />
          <span>Home</span>
        </NavLink>
        <NavLink to="/discover">
          <Compass size={18} />
          <span>Discover</span>
        </NavLink>
        <NavLink to="/calendar">
          <CalendarDays size={18} />
          <span>Calendar</span>
        </NavLink>
        <NavLink to="/library">
          <Bookmark size={18} />
          <span>Library</span>
        </NavLink>
      </nav>

      {toasts.length > 0 && (
        <div className="toast-stack" role="status" aria-live="polite">
          {toasts.map((t) => (
            <div key={t.id} className="toast">
              {t.message}
            </div>
          ))}
        </div>
      )}
    </>
  );
}
