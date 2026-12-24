import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Bookmark,
  CalendarDays,
  CloudRain,
  Coffee,
  Compass,
  Database,
  Disc3,
  Download,
  HardDriveDownload,
  Home,
  Monitor,
  Moon,
  Search,
  Sparkles,
  Sun,
  User,
  Volume2,
  VolumeX,
  WifiOff,
} from 'lucide-react';
import { useApp } from '../lib/library.jsx';
import { promptPwaInstall, subscribeOffline, syncOfflinePack } from '../lib/offline.js';

const THEME_META = {
  midnight: { label: 'Midnight', Icon: Moon },
  dawn: { label: 'Dawn', Icon: Sun },
  auto: { label: 'Auto', Icon: Monitor },
};

const AMBIENT_OPTIONS = [
  { id: 'off', label: 'Quiet', Icon: VolumeX },
  { id: 'rain', label: 'Tokyo Rain', Icon: CloudRain },
  { id: 'vinyl', label: 'Midnight Vinyl', Icon: Disc3 },
  { id: 'cafe', label: 'Cozy Café', Icon: Coffee },
];

export default function Layout({ children }) {
  const {
    themePref,
    cycleTheme,
    toasts,
    library,
    audio,
    toggleSfx,
    setAmbientMode,
    updateVolume,
    setMoodModalOpen,
    notify,
  } = useApp();
  const [query, setQuery] = useState('');
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [audioMenuOpen, setAudioMenuOpen] = useState(false);
  const [offline, setOffline] = useState({ online: true, swReady: false, canInstall: false, syncing: false, syncProgress: 0, syncedAt: null });
  const searchRef = useRef(null);
  const mobileSearchRef = useRef(null);
  const audioWrapRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => subscribeOffline(setOffline), []);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) {
        e.preventDefault();
        searchRef.current?.focus();
      }
      if (e.key === 'Escape') {
        setAudioMenuOpen(false);
        setMobileSearchOpen(false);
      }
    };
    const onOutside = (e) => {
      if (audioWrapRef.current && !audioWrapRef.current.contains(e.target)) {
        setAudioMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onOutside);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onOutside);
    };
  }, []);

  const handleSearch = (e) => {
    e.preventDefault();
    const q = query.trim();
    navigate(q ? `/discover?q=${encodeURIComponent(q)}` : '/discover');
    searchRef.current?.blur();
    mobileSearchRef.current?.blur();
    setMobileSearchOpen(false);
  };

  const ThemeIcon = THEME_META[themePref]?.Icon || Moon;
  const themeLabel = THEME_META[themePref]?.label || 'Midnight';
  const totalSaved = library.anime.length + library.manga.length;
  const isAmbientOn = audio.activeAmbient && audio.activeAmbient !== 'off';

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
            <NavLink to="/profile">Profile</NavLink>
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
              className="theme-pill mobile-search-trigger"
              onClick={() => {
                setMobileSearchOpen((v) => !v);
                setTimeout(() => mobileSearchRef.current?.focus(), 40);
              }}
              aria-label="Search anime and manga"
              aria-expanded={mobileSearchOpen}
            >
              <Search size={15} aria-hidden="true" />
            </button>

            <button
              type="button"
              className="theme-pill"
              onClick={() => setMoodModalOpen(true)}
              title="What should I watch tonight?"
              aria-label="Open mood picker"
            >
              <Sparkles size={14} aria-hidden="true" color="var(--accent)" />
              <span className="hide-sm">Mood Pick</span>
            </button>

            <div ref={audioWrapRef} style={{ position: 'relative' }}>
              <button
                type="button"
                className={`theme-pill${isAmbientOn ? ' is-ambient-live' : ''}`}
                onClick={() => setAudioMenuOpen((v) => !v)}
                aria-expanded={audioMenuOpen}
                aria-label="After-Hours sound and ambience controls"
                title="Sounds & After-Hours Ambience"
              >
                {audio.sfx || isAmbientOn ? <Volume2 size={15} aria-hidden="true" /> : <VolumeX size={15} aria-hidden="true" />}
                <span className="hide-sm">{isAmbientOn ? AMBIENT_OPTIONS.find((o) => o.id === audio.activeAmbient)?.label : 'Sound'}</span>
              </button>

              {audioMenuOpen && (
                <div className="audio-popover" role="dialog" aria-label="Audio & Ambience Settings">
                  <div className="audio-pop-head">
                    <span className="mono" style={{ fontSize: 10.5, letterSpacing: '0.08em', color: 'var(--muted)', fontWeight: 700 }}>
                      AFTER-HOURS AUDIO
                    </span>
                    <button
                      type="button"
                      className={`hekomi-mini-btn${audio.sfx ? ' active' : ''}`}
                      onClick={toggleSfx}
                    >
                      UI &amp; Voice SFX: {audio.sfx ? 'ON' : 'OFF'}
                    </button>
                  </div>

                  <div className="audio-mode-grid">
                    {AMBIENT_OPTIONS.map((opt) => {
                      const Icon = opt.Icon;
                      const active = (audio.activeAmbient || 'off') === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          data-ambient-mode={opt.id}
                          className={`audio-mode-btn${active ? ' active' : ''}`}
                          onClick={() => setAmbientMode(opt.id)}
                        >
                          <Icon size={14} />
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  <label style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 10 }}>
                    <span className="mono" style={{ fontSize: 11, color: 'var(--muted)' }}>VOL</span>
                    <input
                      type="range"
                      min="0.05"
                      max="1"
                      step="0.05"
                      value={audio.volume}
                      onChange={(e) => updateVolume(Number(e.target.value))}
                      aria-label="Master audio volume"
                      style={{ flex: 1 }}
                    />
                    <span className="mono" style={{ fontSize: 11, width: 32, textAlign: 'right' }}>
                      {Math.round(audio.volume * 100)}%
                    </span>
                  </label>
                </div>
              )}
            </div>

            <button
              type="button"
              className="theme-pill"
              onClick={cycleTheme}
              title={`Theme: ${themeLabel} (click to switch)`}
              aria-label={`Switch theme, currently ${themeLabel}`}
            >
              <ThemeIcon size={15} aria-hidden="true" />
              <span className="hide-sm">{themeLabel}</span>
            </button>
          </div>
        </div>

        {mobileSearchOpen && (
          <div className="mobile-search-bar">
            <form className="container" onSubmit={handleSearch} role="search" style={{ display: 'flex', gap: 8 }}>
              <input
                ref={mobileSearchRef}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search 2,700+ anime, manga, studios..."
                aria-label="Mobile search anime and manga"
                style={{ flex: 1 }}
              />
              <button type="submit" className="btn btn-primary btn-sm">
                Search
              </button>
            </form>
          </div>
        )}
      </header>

      {!offline.online && (
        <div className="offline-banner" role="status" aria-live="polite">
          <div className="container" style={{ display: 'flex', alignItems: 'center', gap: 8, justifyContent: 'center', fontSize: 12.5 }}>
            <WifiOff size={14} />
            <span>
              <strong>Offline Mode</strong> — browsing your cached Hekomi catalog, schedule, library, and Live2D Hekomi-chan.
            </span>
          </div>
        </div>
      )}

      <main className="container page-main">{children}</main>

      <footer className="site-footer">
        <div className="container footer-inner">
          <div className="footer-brand-row">
            <span className="footer-colophon">
              <Database size={14} color="var(--mint)" aria-hidden="true" />
              <strong>Hekomi</strong> · Self-owned anime &amp; manga index
            </span>
            <div className="footer-offline-actions">
              <button
                type="button"
                className="btn btn-sm"
                disabled={offline.syncing || !offline.online}
                onClick={async () => {
                  const res = await syncOfflinePack();
                  if (res) notify(`Saved ${res.count || 'core'} catalog & Live2D assets for offline use!`);
                }}
              >
                <HardDriveDownload size={13} />
                {offline.syncing
                  ? `Caching ${offline.syncProgress}%…`
                  : offline.syncedAt
                    ? 'Offline Ready'
                    : 'Save for Offline'}
              </button>
              {offline.canInstall && (
                <button
                  type="button"
                  className="btn btn-mint btn-sm"
                  onClick={() => promptPwaInstall()}
                >
                  <Download size={13} /> Install
                </button>
              )}
            </div>
          </div>
          <div className="footer-links">
            <Link to="/catalog/anime">Anime catalog</Link>
            <Link to="/catalog/manga">Manga catalog</Link>
            <Link to="/genres/anime/psychological">Psychological anime</Link>
            <Link to="/genres/anime/fantasy">Fantasy anime</Link>
            <Link to="/genres/anime/horror">Horror anime</Link>
            <Link to="/genres/anime/mystery">Mystery anime</Link>
            <Link to="/genres/anime/romance">Romance anime</Link>
            <Link to="/genres/anime/sci-fi">Sci-Fi anime</Link>
            <Link to="/genres/anime/slice-of-life">Slice of Life anime</Link>
            <Link to="/calendar">Calendar</Link>
            <Link to="/library">Library</Link>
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
        <NavLink to="/profile">
          <User size={18} />
          <span>Profile</span>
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
