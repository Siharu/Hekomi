import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { RotateCcw, Search } from 'lucide-react';
import { apiJson } from '../lib/api.js';
import MediaCard from '../components/MediaCard.jsx';

const ANIME_FORMATS = ['TV', 'MOVIE', 'OVA', 'ONA', 'SPECIAL'];
const MANGA_FORMATS = ['MANGA', 'MANHWA', 'MANHUA'];
const ANIME_STATUSES = [
  { value: 'RELEASING', label: 'Airing' },
  { value: 'FINISHED', label: 'Finished' },
  { value: 'NOT_YET_RELEASED', label: 'Upcoming' },
];
const MANGA_STATUSES = [
  { value: 'ONGOING', label: 'Ongoing' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'HIATUS', label: 'Hiatus' },
];

export default function DiscoverPage() {
  const [params, setParams] = useSearchParams();
  const [meta, setMeta] = useState(null);
  const [result, setResult] = useState({ items: [], total: 0, page: 1, totalPages: 1 });
  const [loading, setLoading] = useState(true);

  const type = params.get('type') || 'anime';
  const q = params.get('q') || '';
  const genre = params.get('genre') || '';
  const format = params.get('format') || '';
  const status = params.get('status') || '';
  const sort = params.get('sort') || 'popular';
  const page = Number(params.get('page') || 1);

  const [inputValue, setInputValue] = useState(q);

  useEffect(() => {
    setInputValue(q);
  }, [q]);

  useEffect(() => {
    apiJson('/api/meta').then(setMeta).catch(() => {});
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (inputValue.trim() !== q) {
        updateParam('q', inputValue.trim());
      }
    }, 220);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inputValue]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const qs = new URLSearchParams({
      type,
      q,
      genre,
      format,
      status,
      sort,
      page: String(page),
      limit: '24',
    });
    apiJson(`/api/catalog?${qs}`)
      .then((d) => {
        if (active) setResult(d);
      })
      .catch(() => {
        if (active) setResult({ items: [], total: 0, page: 1, totalPages: 1 });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [type, q, genre, format, status, sort, page]);

  function updateParam(key, value) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.delete('page');
    setParams(next, { replace: true });
  }

  function resetAll() {
    setInputValue('');
    setParams({ type }, { replace: true });
  }

  const genres = type === 'manga' ? meta?.genres?.manga || [] : meta?.genres?.anime || [];
  const formats = type === 'manga' ? MANGA_FORMATS : type === 'all' ? [...ANIME_FORMATS, ...MANGA_FORMATS] : ANIME_FORMATS;
  const statuses = type === 'manga' ? MANGA_STATUSES : ANIME_STATUSES;
  const hasFilters = Boolean(q || genre || format || status || sort !== 'popular');

  return (
    <div>
      <div className="discover-hero">
        <span className="eyebrow">
          <span className="eyebrow-dot" />
          Self-Owned Catalog Index
        </span>
        <h1>Discover anime &amp; manga</h1>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 14, marginTop: 12 }}>
          <div className="segmented" role="tablist" aria-label="Media type">
            {[
              { id: 'anime', label: `Anime (${meta?.counts?.totalAnimeSearchable?.toLocaleString() || '2,700+'})` },
              { id: 'manga', label: `Manga & Manhwa (${meta?.counts?.manga || '260+'})` },
              { id: 'all', label: 'All' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={type === tab.id}
                className={type === tab.id ? 'active' : ''}
                onClick={() => {
                  const next = new URLSearchParams();
                  next.set('type', tab.id);
                  if (q) next.set('q', q);
                  setParams(next, { replace: true });
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <span className="mono" style={{ fontSize: 12.5, color: 'var(--muted)' }}>
            {loading ? 'Searching local index...' : `${result.total.toLocaleString()} titles matched`}
          </span>
        </div>
      </div>

      <div className="filter-bar">
        <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
          <Search size={15} style={{ position: 'absolute', left: 12, color: 'var(--muted)', pointerEvents: 'none' }} />
          <input
            type="search"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            placeholder="Search titles, studios, authors, tags..."
            aria-label="Search catalog"
            style={{ width: '100%', paddingLeft: 36 }}
          />
        </div>

        <select aria-label="Filter by genre" value={genre} onChange={(e) => updateParam('genre', e.target.value)}>
          <option value="">All genres</option>
          {genres.map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
        </select>

        <select aria-label="Filter by format" value={format} onChange={(e) => updateParam('format', e.target.value)}>
          <option value="">All formats</option>
          {formats.map((f) => (
            <option key={f} value={f}>
              {f}
            </option>
          ))}
        </select>

        <select aria-label="Filter by status" value={status} onChange={(e) => updateParam('status', e.target.value)}>
          <option value="">Any status</option>
          {statuses.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>

        <select aria-label="Sort results" value={sort} onChange={(e) => updateParam('sort', e.target.value)}>
          <option value="popular">Most Popular</option>
          <option value="score">Highest Rated</option>
          <option value="trending">Trending</option>
          <option value="newest">Newest Year</option>
          <option value="title">Title A–Z</option>
        </select>

        {hasFilters && (
          <button type="button" className="btn" onClick={resetAll} title="Reset filters">
            <RotateCcw size={15} /> Reset
          </button>
        )}
      </div>

      {loading ? (
        <div className="poster-grid">
          {Array.from({ length: 12 }).map((_, i) => (
            <div key={i} className="skeleton" style={{ aspectRatio: '2 / 3' }} />
          ))}
        </div>
      ) : result.items.length === 0 ? (
        <div className="info-card" style={{ textAlign: 'center', padding: 48 }}>
          <h3>No matching titles</h3>
          <p style={{ color: 'var(--text-2)', margin: '8px 0 18px' }}>
            Try loosening one of your filters or switching between Anime and Manga.
          </p>
          <button type="button" className="btn btn-primary" onClick={resetAll} style={{ margin: '0 auto' }}>
            Clear filters
          </button>
        </div>
      ) : (
        <>
          <div className="poster-grid">
            {result.items.map((item) => (
              <MediaCard key={`${item.mediaType || type}-${item.id}`} item={item} mediaType={item.mediaType || (type === 'manga' ? 'manga' : 'anime')} />
            ))}
          </div>

          {result.totalPages > 1 && (
            <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 12, marginTop: 32 }}>
              <button
                type="button"
                className="btn"
                disabled={page <= 1}
                onClick={() => updateParam('page', String(page - 1))}
              >
                Previous
              </button>
              <span className="mono" style={{ fontSize: 13, color: 'var(--text-2)' }}>
                Page {result.page} / {result.totalPages}
              </span>
              <button
                type="button"
                className="btn"
                disabled={page >= result.totalPages}
                onClick={() => updateParam('page', String(page + 1))}
              >
                Next
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
