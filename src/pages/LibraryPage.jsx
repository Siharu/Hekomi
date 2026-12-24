import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, LogOut, RefreshCw, Sparkles, Trash2 } from 'lucide-react';
import { apiJson, coverSrc, mediaUrl } from '../lib/api.js';
import { useApp } from '../lib/library.jsx';
import { usePageSeo } from '../lib/usePageSeo.js';

const ANIME_SORT_OPTIONS = [
  { value: 'updated', label: 'Last updated' },
  { value: 'score', label: 'Highest score' },
  { value: 'added_desc', label: 'Recently added' },
  { value: 'added_asc', label: 'Oldest added' },
  { value: 'year_desc', label: 'Newest airing year' },
  { value: 'title', label: 'Title A–Z' },
];

const MANGA_SORT_OPTIONS = [
  { value: 'updated', label: 'Last updated' },
  { value: 'score', label: 'Highest score' },
  { value: 'added_desc', label: 'Recently added' },
  { value: 'added_asc', label: 'Oldest added' },
  { value: 'title', label: 'Title A–Z' },
];

const ANIME_STATUSES = [
  { value: 'all', label: 'All' },
  { value: 'watching', label: 'Watching' },
  { value: 'completed', label: 'Completed' },
  { value: 'plan_to_watch', label: 'Plan to Watch' },
  { value: 'paused', label: 'Paused' },
  { value: 'dropped', label: 'Dropped' },
];

const MANGA_STATUSES = [
  { value: 'all', label: 'All' },
  { value: 'reading', label: 'Reading' },
  { value: 'completed', label: 'Completed' },
  { value: 'plan_to_read', label: 'Plan to Read' },
  { value: 'paused', label: 'Paused' },
  { value: 'dropped', label: 'Dropped' },
];

function computeArchetype(episodes, completed, avgScore) {
  if (episodes === 0) return { title: 'The Unclassified Night Owl', blurb: 'Add a few shows or connect MAL to unlock your anime DNA.' };
  if (episodes > 2000) return { title: 'Archivist of the Endless Backlog', blurb: 'You remember seasonal openings from ten years ago.' };
  if (avgScore >= 8.5) return { title: 'The Generous Enthusiast', blurb: 'You bring pure joy to every finale.' };
  if (avgScore > 0 && avgScore <= 6.2) return { title: 'The Discerning Critic', blurb: 'A 9/10 from you is practically a literary award.' };
  if (completed >= 10) return { title: 'Credits-Roller Completionist', blurb: 'You actually finish what you start. Rare species.' };
  return { title: 'Midnight Episode Collector', blurb: 'Just one more episode before sleep… every night.' };
}

export default function LibraryPage({ initialTab = 'anime' }) {
  const { library, upsertLibraryItem, removeLibraryItem, notify } = useApp();
  const [tab, setTab] = useState(initialTab);

  const isMangaRoute = initialTab === 'manga';
  usePageSeo({
    title: isMangaRoute
      ? 'Manga Discovery & Personal Library | Hekomi'
      : 'Anime Tracker & MyAnimeList Client | Hekomi',
    description: isMangaRoute
      ? 'Discover manga, search series, organize your reading library, and manage manga sources in Hekomi’s personal reading workspace.'
      : 'Manage your anime watchlist with a MyAnimeList-connected tracker. Organize watching, completed, on-hold, dropped and plan-to-watch titles.',
    canonicalPath: isMangaRoute ? '/manga' : '/library',
    robots: isMangaRoute ? 'index,follow,max-image-preview:large' : 'noindex,follow',
  });
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState('updated');

  const [malStatus, setMalStatus] = useState({ configured: false, connected: false, username: '' });
  const [malList, setMalList] = useState([]);
  const [malSyncing, setMalSyncing] = useState(false);

  useEffect(() => {
    setTab(initialTab);
    setStatusFilter('all');
  }, [initialTab]);

  useEffect(() => {
    apiJson('/api/mal/auth/status')
      .then((d) => {
        setMalStatus(d);
        if (d.connected) syncMal();
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function syncMal() {
    setMalSyncing(true);
    try {
      const res = await apiJson('/api/mal/list');
      setMalList(Array.isArray(res.data) ? res.data : []);
      notify(`Synced ${res.data?.length || 0} titles from MyAnimeList.`);
    } catch (e) {
      notify(e.message || 'Could not sync MAL list.');
    } finally {
      setMalSyncing(false);
    }
  }

  async function disconnectMal() {
    await apiJson('/api/mal/auth/logout', { method: 'POST' });
    setMalStatus((s) => ({ ...s, connected: false, username: '' }));
    setMalList([]);
    notify('Disconnected MyAnimeList.');
  }

  const activeItems = tab === 'manga' ? library.manga : library.anime;
  const sortOptions = tab === 'manga' ? MANGA_SORT_OPTIONS : ANIME_SORT_OPTIONS;
  const statusOptions = tab === 'manga' ? MANGA_STATUSES : ANIME_STATUSES;

  const sortedItems = useMemo(() => {
    const list = activeItems.filter((item) => statusFilter === 'all' || item.status === statusFilter);
    return [...list].sort((a, b) => {
      if (sortBy === 'score') return (b.score || 0) - (a.score || 0);
      if (sortBy === 'added_desc') return (b.addedAt || 0) - (a.addedAt || 0);
      if (sortBy === 'added_asc') return (a.addedAt || 0) - (b.addedAt || 0);
      if (sortBy === 'year_desc') return (b.year || 0) - (a.year || 0);
      if (sortBy === 'title') return String(a.title || '').localeCompare(String(b.title || ''));
      return (b.updatedAt || 0) - (a.updatedAt || 0);
    });
  }, [activeItems, statusFilter, sortBy]);

  // Weebology stats across local anime + synced MAL list
  const weebStats = useMemo(() => {
    const source = malList.length
      ? malList.map((row) => ({
          episodes: Number(row.list_status?.num_episodes_watched || 0),
          completed: row.list_status?.status === 'completed',
          score: Number(row.list_status?.score || 0),
        }))
      : library.anime.map((a) => ({
          episodes: Number(a.progress || 0),
          completed: a.status === 'completed',
          score: Number(a.score || 0),
        }));
    const episodes = source.reduce((sum, x) => sum + x.episodes, 0);
    const completed = source.filter((x) => x.completed).length;
    const scored = source.filter((x) => x.score > 0);
    const avgScore = scored.length ? scored.reduce((s, x) => s + x.score, 0) / scored.length : 0;
    const hours = Math.round((episodes * 24) / 60);
    return {
      episodes,
      hours,
      completed,
      avgScore,
      archetype: computeArchetype(episodes, completed, avgScore),
    };
  }, [library.anime, malList]);

  return (
    <div>
      <div className="discover-hero">
        <span className="eyebrow">
          <span className="eyebrow-dot" />
          Personal Shelf &amp; MyAnimeList
        </span>
        <h1>Your library</h1>
      </div>

      {/* ── Weebology Report ── */}
      <section className="weebology-grid" aria-label="Weebology stats">
        <div className="weeb-card" style={{ background: 'linear-gradient(135deg, var(--surface), color-mix(in srgb, var(--surface) 84%, var(--violet)))' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: 'var(--violet)' }}>
            <Sparkles size={12} /> Weebology DNA
          </span>
          <strong style={{ fontSize: 21, marginTop: 8 }}>{weebStats.archetype.title}</strong>
          <small>{weebStats.archetype.blurb}</small>
        </div>
        <div className="weeb-card">
          <span>Episodes watched</span>
          <strong>{weebStats.episodes.toLocaleString()}</strong>
          <small>One more episode, obviously.</small>
        </div>
        <div className="weeb-card">
          <span>Hours in anime</span>
          <strong>{weebStats.hours.toLocaleString()}h</strong>
          <small>At 24 min per episode.</small>
        </div>
        <div className="weeb-card">
          <span>Completed</span>
          <strong>{weebStats.completed}</strong>
          <small>Credits rolled. Feelings remain.</small>
        </div>
        <div className="weeb-card">
          <span>Average score</span>
          <strong>{weebStats.avgScore > 0 ? weebStats.avgScore.toFixed(1) : '—'}</strong>
          <small>Your inner critic has spoken.</small>
        </div>
      </section>

      {/* ── MyAnimeList OAuth Card ── */}
      <section className="info-card" style={{ marginBottom: 24, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <span className="eyebrow" style={{ marginBottom: 4 }}>MyAnimeList OAuth</span>
          <h3 style={{ fontSize: 18 }}>
            {malStatus.connected ? `Connected as ${malStatus.username || 'MAL User'}` : 'Connect your MyAnimeList account'}
          </h3>
          <p style={{ margin: '4px 0 0', fontSize: 13.5, color: 'var(--text-2)' }}>
            {malStatus.connected
              ? `${malList.length} titles synced from your MAL account.`
              : malStatus.configured
                ? 'Sign in with OAuth to sync your MAL anime list directly inside Hekomi.'
                : 'Local tracking works immediately on this device. Add MAL_CLIENT_ID & MAL_CLIENT_SECRET on your server to enable OAuth sync.'}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          {malStatus.connected ? (
            <>
              <button type="button" className="btn btn-primary btn-sm" onClick={syncMal} disabled={malSyncing}>
                <RefreshCw size={14} /> {malSyncing ? 'Syncing...' : 'Sync MAL'}
              </button>
              <button type="button" className="btn btn-sm" onClick={disconnectMal}>
                <LogOut size={14} /> Disconnect
              </button>
            </>
          ) : malStatus.configured ? (
            <a href="/api/mal/auth/start" className="btn btn-primary btn-sm">
              Login with MAL <ExternalLink size={13} />
            </a>
          ) : (
            <span className="pill">Local-only mode active</span>
          )}
        </div>
      </section>

      {/* ── Shelf Tabs + Filters + Sort ── */}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 16 }}>
        <div className="segmented" role="tablist" aria-label="Shelf type">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'anime'}
            className={tab === 'anime' ? 'active' : ''}
            onClick={() => { setTab('anime'); setStatusFilter('all'); }}
          >
            Anime Shelf ({library.anime.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'manga'}
            className={tab === 'manga' ? 'active' : ''}
            onClick={() => { setTab('manga'); setStatusFilter('all'); }}
          >
            Manga Shelf ({library.manga.length})
          </button>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          <select
            aria-label="Filter shelf by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            style={{ height: 38, padding: '0 12px', borderRadius: 10, border: '1px solid var(--line)', background: 'var(--surface)' }}
          >
            {statusOptions.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Sort shelf"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            style={{ height: 38, padding: '0 12px', borderRadius: 10, border: '1px solid var(--line)', background: 'var(--surface)' }}
          >
            {sortOptions.map((o) => (
              <option key={o.value} value={o.value}>
                Sort: {o.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {sortedItems.length === 0 ? (
        <div className="info-card" style={{ textAlign: 'center', padding: 48 }}>
          <h3>Your {tab} shelf is quiet right now</h3>
          <p style={{ color: 'var(--text-2)', margin: '8px 0 18px' }}>
            Click the + button on any poster in Home or Discover to start building your list.
          </p>
          <Link to={`/discover?type=${tab}`} className="btn btn-primary" style={{ margin: '0 auto' }}>
            Explore {tab}
          </Link>
        </div>
      ) : (
        <div className="library-list">
          {sortedItems.map((entry) => (
            <div key={entry.id} className="library-row">
              <Link to={mediaUrl({ ...entry, mediaType: tab })} className="rank-thumb" style={{ width: 56, height: 78 }}>
                <img src={coverSrc(entry.cover)} alt={entry.title} loading="lazy" referrerPolicy="no-referrer" />
              </Link>
              <div style={{ minWidth: 0 }}>
                <Link to={mediaUrl({ ...entry, mediaType: tab })} style={{ fontWeight: 700, fontSize: 15.5, display: 'block' }}>
                  {entry.title}
                </Link>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 4, fontSize: 12, color: 'var(--muted)' }}>
                  <span>{entry.format}</span>
                  {entry.year && <span>· {entry.year}</span>}
                  <span>· {entry.progress || 0}{entry.total ? ` / ${entry.total}` : ''} {tab === 'manga' ? 'ch' : 'ep'}</span>
                </div>
              </div>
              <div className="library-row-controls">
                <select
                  aria-label={`Status for ${entry.title}`}
                  value={entry.status}
                  onChange={(e) => upsertLibraryItem(tab, entry, { status: e.target.value })}
                  style={{ height: 34, padding: '0 8px', borderRadius: 9, border: '1px solid var(--line)', background: 'var(--bg-elevated)', fontSize: 13 }}
                >
                  {statusOptions.filter((o) => o.value !== 'all').map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>

                <select
                  aria-label={`Score for ${entry.title}`}
                  value={entry.score || 0}
                  onChange={(e) => upsertLibraryItem(tab, entry, { score: Number(e.target.value) })}
                  style={{ height: 34, padding: '0 8px', borderRadius: 9, border: '1px solid var(--line)', background: 'var(--bg-elevated)', fontSize: 13 }}
                >
                  <option value={0}>Score</option>
                  {[10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((n) => (
                    <option key={n} value={n}>
                      {n} ★
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  className="btn btn-mint btn-sm"
                  onClick={() => upsertLibraryItem(tab, entry, { progress: (entry.progress || 0) + 1 })}
                >
                  +1 {tab === 'manga' ? 'ch' : 'ep'}
                </button>

                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  aria-label={`Remove ${entry.title}`}
                  onClick={() => {
                    removeLibraryItem(tab, entry.id);
                    notify(`Removed "${entry.title}".`);
                  }}
                >
                  <Trash2 size={15} color="var(--danger)" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
