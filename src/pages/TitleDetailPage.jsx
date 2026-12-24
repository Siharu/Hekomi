import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  BookOpen,
  Check,
  Database,
  ExternalLink,
  Plus,
  Star,
  Trash2,
} from 'lucide-react';
import { apiJson, coverSrc, formatScore, formatSeason, formatStatus, mediaUrl } from '../lib/api.js';
import { useApp } from '../lib/library.jsx';
import { usePageSeo } from '../lib/usePageSeo.js';
import MediaCard from '../components/MediaCard.jsx';
import { EpisodeJournalTab, MangaGuideTab, ThemesTab, WatchOrderTab } from '../components/TitleExtrasTabs.jsx';

const ANIME_STATUS_OPTIONS = [
  { value: 'watching', label: 'Watching' },
  { value: 'completed', label: 'Completed' },
  { value: 'plan_to_watch', label: 'Plan to Watch' },
  { value: 'paused', label: 'Paused' },
  { value: 'dropped', label: 'Dropped' },
];

const MANGA_STATUS_OPTIONS = [
  { value: 'reading', label: 'Reading' },
  { value: 'completed', label: 'Completed' },
  { value: 'plan_to_read', label: 'Plan to Read' },
  { value: 'paused', label: 'Paused' },
  { value: 'dropped', label: 'Dropped' },
];

export default function TitleDetailPage({ mediaType }) {
  const params = useParams();
  const rawId = params.idSlug || params.id || '';
  const id = mediaType === 'anime' ? rawId.split('-')[0] : rawId;

  const [item, setItem] = useState(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('overview');
  const [chapters, setChapters] = useState([]);
  const [chaptersLoading, setChaptersLoading] = useState(false);
  const [chaptersError, setChaptersError] = useState('');
  const [lang, setLang] = useState('en');

  const { getEntry, upsertLibraryItem, removeLibraryItem, notify } = useApp();

  const yr = item?.seasonYear || item?.year;
  usePageSeo(
    item
      ? {
          title: `${item.title}${yr ? ` (${yr})` : ''} — ${mediaType === 'manga' ? 'Manga Chapters, Rating & Info' : 'Info, Rating & Synopsis'} | Hekomi`,
          description: (item.synopsis || `${item.title} on Hekomi.`).slice(0, 158),
          canonicalPath: mediaType === 'manga' ? `/manga/${item.id}` : `/series/anime/${item.id}-${item.slug || 'series'}`,
          robots: 'index,follow,max-image-preview:large',
        }
      : {},
  );

  useEffect(() => {
    let active = true;
    setItem(null);
    setError('');
    setTab('overview');
    setChapters([]);
    const endpoint = mediaType === 'anime' ? `/api/anime/${encodeURIComponent(id)}` : `/api/manga/${encodeURIComponent(id)}`;
    apiJson(endpoint)
      .then((d) => {
        if (active) setItem(d);
      })
      .catch((e) => {
        if (active) setError(e.message || 'Title not found.');
      });
    return () => {
      active = false;
    };
  }, [mediaType, id]);

  useEffect(() => {
    if (mediaType !== 'manga' || !item?.mangadexId || tab !== 'chapters') return;
    let active = true;
    setChaptersLoading(true);
    setChaptersError('');
    apiJson(`/api/mangadex/chapters?mangaId=${encodeURIComponent(item.mangadexId)}&lang=${encodeURIComponent(lang)}&limit=80`)
      .then((d) => {
        if (active) setChapters(d.chapters || []);
      })
      .catch((e) => {
        if (active) setChaptersError(e.message || 'Could not load chapters.');
      })
      .finally(() => {
        if (active) setChaptersLoading(false);
      });
    return () => {
      active = false;
    };
  }, [mediaType, item?.mangadexId, tab, lang]);

  if (error) {
    return (
      <div className="info-card" style={{ maxWidth: 520, margin: '64px auto', textAlign: 'center' }}>
        <h2>Title not found</h2>
        <p style={{ color: 'var(--text-2)' }}>{error}</p>
        <Link to="/discover" className="btn btn-primary" style={{ margin: '12px auto 0' }}>
          Back to Discover
        </Link>
      </div>
    );
  }

  if (!item) {
    return (
      <div>
        <div className="skeleton" style={{ height: 260, marginBottom: 24 }} />
        <div className="skeleton" style={{ height: 320 }} />
      </div>
    );
  }

  const saved = getEntry(mediaType, item.id);
  const statusOptions = mediaType === 'manga' ? MANGA_STATUS_OPTIONS : ANIME_STATUS_OPTIONS;
  const score = formatScore(item.score);
  const links = item.externalLinks || item.officialLinks || [];

  return (
    <div>
      <div className="detail-banner">
        {(item.banner || item.cover) && (
          <img
            src={coverSrc(item.banner || item.cover)}
            alt=""
            referrerPolicy="no-referrer"
            style={!item.banner ? { filter: 'blur(18px) brightness(0.65) scale(1.1)' } : undefined}
          />
        )}
      </div>

      <div className="detail-layout">
        {/* ── Left Poster + AniList Data Sidebar ── */}
        <aside className="detail-sidebar">
          <img
            src={coverSrc(item.cover)}
            alt={item.title}
            className="detail-cover"
            referrerPolicy="no-referrer"
          />

          <div className="info-card">
            {saved ? (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span className="pill pill-mint">
                    <Check size={12} /> On your shelf
                  </span>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => {
                      removeLibraryItem(mediaType, item.id);
                      notify(`Removed "${item.title}" from your shelf.`);
                    }}
                    aria-label="Remove from library"
                  >
                    <Trash2 size={14} color="var(--danger)" />
                  </button>
                </div>

                <label style={{ display: 'grid', gap: 4, fontSize: 12, color: 'var(--muted)' }}>
                  Status
                  <select
                    value={saved.status}
                    onChange={(e) => {
                      upsertLibraryItem(mediaType, item, { status: e.target.value });
                      notify('Updated status.');
                    }}
                    style={{ height: 36, padding: '0 10px', borderRadius: 10, border: '1px solid var(--line)', background: 'var(--bg-elevated)' }}
                  >
                    {statusOptions.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </label>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <label style={{ display: 'grid', gap: 4, fontSize: 12, color: 'var(--muted)' }}>
                    Score (0–10)
                    <select
                      value={saved.score || 0}
                      onChange={(e) => upsertLibraryItem(mediaType, item, { score: Number(e.target.value) })}
                      style={{ height: 36, padding: '0 8px', borderRadius: 10, border: '1px solid var(--line)', background: 'var(--bg-elevated)' }}
                    >
                      <option value={0}>—</option>
                      {[10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((n) => (
                        <option key={n} value={n}>
                          {n} ★
                        </option>
                      ))}
                    </select>
                  </label>

                  <label style={{ display: 'grid', gap: 4, fontSize: 12, color: 'var(--muted)' }}>
                    {mediaType === 'manga' ? 'Chapters' : 'Episodes'}
                    <div style={{ display: 'flex', gap: 4 }}>
                      <input
                        type="number"
                        min={0}
                        value={saved.progress || 0}
                        onChange={(e) => upsertLibraryItem(mediaType, item, { progress: Math.max(0, Number(e.target.value)) })}
                        style={{ width: '100%', height: 36, padding: '0 8px', borderRadius: 10, border: '1px solid var(--line)', background: 'var(--bg-elevated)' }}
                      />
                      <button
                        type="button"
                        className="btn btn-mint btn-sm"
                        style={{ padding: '0 8px' }}
                        onClick={() => upsertLibraryItem(mediaType, item, { progress: (saved.progress || 0) + 1 })}
                        title="Increment progress"
                      >
                        +1
                      </button>
                    </div>
                  </label>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: 6, borderTop: '1px solid var(--line)' }}>
                  <span className="mono" style={{ fontSize: 11.5, color: 'var(--muted)' }}>
                    {mediaType === 'manga' ? 'REREADS' : 'REWATCHES'}: <strong style={{ color: 'var(--text)' }}>{saved.rewatches || 0}</strong>
                  </span>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => {
                      upsertLibraryItem(mediaType, item, { rewatches: (saved.rewatches || 0) + 1 });
                      notify(`Logged rewatch #${(saved.rewatches || 0) + 1}!`);
                    }}
                  >
                    +1 rewatch
                  </button>
                </div>
              </>
            ) : (
              <button
                type="button"
                className="btn btn-primary"
                style={{ width: '100%' }}
                onClick={() => {
                  upsertLibraryItem(mediaType, item);
                  notify(`Added "${item.title}" to your ${mediaType} shelf.`);
                }}
              >
                <Plus size={16} /> Add to {mediaType} shelf
              </button>
            )}

            {mediaType === 'manga' && item.mangadexId && (
              <button
                type="button"
                className="btn btn-mint"
                style={{ width: '100%' }}
                onClick={() => setTab('chapters')}
              >
                <BookOpen size={15} /> Browse official chapters
              </button>
            )}
          </div>

          <div className="info-card">
            <div className="info-row">
              <span>Format</span>
              <strong>{item.format || '—'}</strong>
            </div>
            <div className="info-row">
              <span>Status</span>
              <strong>{formatStatus(item.status)}</strong>
            </div>
            {mediaType === 'anime' ? (
              <>
                <div className="info-row">
                  <span>Episodes</span>
                  <strong>{item.episodes || 'TBA'}</strong>
                </div>
                {item.duration && (
                  <div className="info-row">
                    <span>Duration</span>
                    <strong>{item.duration} min</strong>
                  </div>
                )}
                <div className="info-row">
                  <span>Season</span>
                  <strong>{formatSeason(item.season, item.seasonYear)}</strong>
                </div>
                {item.studios?.length > 0 && (
                  <div className="info-row">
                    <span>Studio</span>
                    <strong>{item.studios.join(', ')}</strong>
                  </div>
                )}
              </>
            ) : (
              <>
                {item.year && (
                  <div className="info-row">
                    <span>Year</span>
                    <strong>{item.year}</strong>
                  </div>
                )}
                {item.author && (
                  <div className="info-row">
                    <span>Author</span>
                    <strong>{item.author}</strong>
                  </div>
                )}
                {item.lastChapter && (
                  <div className="info-row">
                    <span>Latest Ch.</span>
                    <strong>Ch. {item.lastChapter}</strong>
                  </div>
                )}
                {item.demographic && (
                  <div className="info-row">
                    <span>Demographic</span>
                    <strong style={{ textTransform: 'capitalize' }}>{item.demographic}</strong>
                  </div>
                )}
              </>
            )}
            {score && (
              <div className="info-row">
                <span>Score</span>
                <strong style={{ color: 'var(--amber)' }}>★ {score} / 10</strong>
              </div>
            )}
            {item.rank && (
              <div className="info-row">
                <span>Hekomi Rank</span>
                <strong>#{item.rank}</strong>
              </div>
            )}
          </div>

          {links.length > 0 && (
            <div className="info-card">
              <span className="eyebrow" style={{ fontSize: 10 }}>
                Official &amp; Reference Links
              </span>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {links.map((l) => (
                  <a
                    key={l.url}
                    href={l.url}
                    target="_blank"
                    rel="noreferrer"
                    className="pill"
                  >
                    {l.site} <ExternalLink size={10} />
                  </a>
                ))}
              </div>
            </div>
          )}

          {item.sources?.length > 0 && (
            <div className="pill" style={{ justifyContent: 'center' }}>
              <Database size={11} /> Source: {item.sources.join(' · ')}
            </div>
          )}
        </aside>

        {/* ── Right Main Content ── */}
        <div>
          <div className="detail-header-block">
            {item.titleNative && (
              <div className="jp" style={{ fontSize: 14, color: 'var(--muted)' }}>
                {item.titleNative}
              </div>
            )}
            <h1>{item.title}</h1>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7, marginTop: 10 }}>
              {score && (
                <span className="pill pill-amber">
                  <Star size={11} fill="currentColor" /> {score}
                </span>
              )}
              {(item.genres || []).map((g) => (
                <Link key={g} to={`/discover?type=${mediaType}&genre=${encodeURIComponent(g)}`} className="pill pill-violet">
                  {g}
                </Link>
              ))}
              {(item.tags || []).slice(0, 4).map((t) => (
                <span key={t} className="pill">
                  {t}
                </span>
              ))}
            </div>
          </div>

          <div className="detail-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'overview'}
              className={tab === 'overview' ? 'active' : ''}
              onClick={() => setTab('overview')}
            >
              Overview
            </button>
            {mediaType === 'anime' && (
              <>
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === 'watch-order'}
                  className={tab === 'watch-order' ? 'active' : ''}
                  onClick={() => setTab('watch-order')}
                >
                  Watch Order
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === 'themes'}
                  className={tab === 'themes' ? 'active' : ''}
                  onClick={() => setTab('themes')}
                >
                  OP / ED Themes
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === 'guide'}
                  className={tab === 'guide' ? 'active' : ''}
                  onClick={() => setTab('guide')}
                >
                  Manga &amp; Filler Guide
                </button>
              </>
            )}
            {mediaType === 'manga' && item.mangadexId && (
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'chapters'}
                className={tab === 'chapters' ? 'active' : ''}
                onClick={() => setTab('chapters')}
              >
                Official Chapters (MangaDex)
              </button>
            )}
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'journal'}
              className={tab === 'journal' ? 'active' : ''}
              onClick={() => setTab('journal')}
            >
              Episode Journal
            </button>
          </div>

          {tab === 'watch-order' && mediaType === 'anime' && <WatchOrderTab animeId={item.id} />}
          {tab === 'themes' && mediaType === 'anime' && <ThemesTab animeId={item.id} />}
          {tab === 'guide' && mediaType === 'anime' && <MangaGuideTab animeId={item.id} />}
          {tab === 'journal' && (
            <EpisodeJournalTab
              mediaType={mediaType}
              itemId={item.id}
              currentProgress={saved?.progress || 0}
            />
          )}

          {tab === 'overview' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 32 }}>
              <section>
                <h2 style={{ fontSize: 20, marginBottom: 10 }}>Synopsis</h2>
                <p className="synopsis-body">
                  {item.synopsis || 'No synopsis is stored in the open snapshot for this entry yet.'}
                </p>
              </section>

              {item.trailer?.site === 'youtube' && item.trailer?.id && (
                <section>
                  <h2 style={{ fontSize: 20, marginBottom: 12 }}>Trailer</h2>
                  <div style={{ maxWidth: 680, aspectRatio: '16 / 9', borderRadius: 16, overflow: 'hidden', border: '1px solid var(--line)' }}>
                    <iframe
                      title={`${item.title} trailer`}
                      src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(item.trailer.id)}`}
                      style={{ width: '100%', height: '100%', border: 0 }}
                      allowFullScreen
                      loading="lazy"
                    />
                  </div>
                </section>
              )}

              {item.relations?.length > 0 && (
                <section>
                  <h2 style={{ fontSize: 20, marginBottom: 14 }}>Related entries</h2>
                  <div className="rail">
                    {item.relations.map((rel) => (
                      <Link key={`${rel.id}-${rel.relationType}`} to={mediaUrl({ ...rel, mediaType: 'anime' })} className="media-card">
                        <div className="media-poster-wrap">
                          <img src={coverSrc(rel.cover)} alt={rel.title} loading="lazy" referrerPolicy="no-referrer" />
                          <div className="media-badge-top">
                            <span className="format-badge">{String(rel.relationType || '').replace(/_/g, ' ')}</span>
                          </div>
                        </div>
                        <span className="media-card-title">{rel.title}</span>
                      </Link>
                    ))}
                  </div>
                </section>
              )}

              {item.recommendations?.length > 0 && (
                <section>
                  <h2 style={{ fontSize: 20, marginBottom: 14 }}>If you liked this</h2>
                  <div className="rail">
                    {item.recommendations.map((rec) => (
                      <MediaCard key={rec.id} item={rec} mediaType="anime" />
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}

          {tab === 'chapters' && (
            <div>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 16 }}>
                <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-2)' }}>
                  Powered strictly by the <strong>official MangaDex API</strong>. Chapters hosted by official publishers open directly on their site.
                </p>
                <select
                  aria-label="Chapter language"
                  value={lang}
                  onChange={(e) => setLang(e.target.value)}
                  style={{ height: 36, padding: '0 10px', borderRadius: 10, border: '1px solid var(--line)', background: 'var(--surface)' }}
                >
                  {['en', 'es', 'fr', 'pt-br', 'ja', 'id'].map((l) => (
                    <option key={l} value={l}>
                      Language: {l.toUpperCase()}
                    </option>
                  ))}
                </select>
              </div>

              {chaptersLoading ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {Array.from({ length: 6 }).map((_, i) => (
                    <div key={i} className="skeleton" style={{ height: 56 }} />
                  ))}
                </div>
              ) : chaptersError ? (
                <div className="info-card">
                  <p style={{ margin: 0, color: 'var(--danger)' }}>{chaptersError}</p>
                </div>
              ) : chapters.length === 0 ? (
                <div className="info-card">
                  <p style={{ margin: 0, color: 'var(--text-2)' }}>
                    No {lang.toUpperCase()} chapters found on MangaDex for this series. Try another language or check the official publisher links in the sidebar.
                  </p>
                </div>
              ) : (
                <div className="chapter-list">
                  {chapters.map((ch) => (
                    <div key={ch.id} className="chapter-row">
                      <div style={{ minWidth: 0 }}>
                        <strong style={{ display: 'block', fontSize: 14.5 }}>
                          {ch.volume ? `Vol. ${ch.volume} · ` : ''}
                          {ch.chapter ? `Chapter ${ch.chapter}` : 'Oneshot'}
                          {ch.title ? ` — ${ch.title}` : ''}
                        </strong>
                        <span style={{ fontSize: 12, color: 'var(--muted)' }}>
                          {ch.group || 'Official release'}
                          {ch.pages > 0 ? ` · ${ch.pages} pages` : ''}
                        </span>
                      </div>
                      {ch.readable ? (
                        <Link to={`/read/${item.mangadexId}/${ch.id}`} className="btn btn-mint btn-sm">
                          <BookOpen size={14} /> Read in Hekomi
                        </Link>
                      ) : ch.externalUrl ? (
                        <a href={ch.externalUrl} target="_blank" rel="noreferrer" className="btn btn-sm">
                          Official publisher <ExternalLink size={13} />
                        </a>
                      ) : (
                        <span className="pill">Unavailable</span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
