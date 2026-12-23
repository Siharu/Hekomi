import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { RotateCcw, Search } from 'lucide-react';
import { apiJson, formatSeason } from '../lib/api.js';
import { usePageSeo } from '../lib/usePageSeo.js';
import MediaCard from '../components/MediaCard.jsx';

const ANIME_FORMATS = ['TV', 'MOVIE', 'OVA', 'ONA', 'SPECIAL'];
const MANGA_FORMATS = ['MANGA', 'MANHWA', 'MANHUA'];
const SEASONS = ['WINTER', 'SPRING', 'SUMMER', 'FALL'];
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
  const season = params.get('season') || '';
  const year = params.get('year') || '';
  const format = params.get('format') || '';
  const status = params.get('status') || '';
  const sort = params.get('sort') || 'popular';
  const page = Number(params.get('page') || 1);

  const seoLabel = [season || year ? formatSeason(season, year) : '', genre, type === 'manga' ? 'Manga & Manhwa' : 'Anime']
    .filter(Boolean)
    .join(' ');
  const canonQs = new URLSearchParams();
  if (type !== 'anime') canonQs.set('type', type);
  if (genre) canonQs.set('genre', genre);
  if (season) canonQs.set('season', season);
  if (year) canonQs.set('year', year);

  usePageSeo({
    title: q ? `Search "${q}" — Anime & Manga | Hekomi` : `${seoLabel} Catalog — Discover & Filter | Hekomi`,
    description: `Browse and filter ${seoLabel.toLowerCase()} across past, current, and future seasons on Hekomi.`,
    canonicalPath: `/discover${canonQs.toString() ? `?${canonQs}` : ''}`,
    robots: q ? 'noindex, follow' : 'index, follow, max-image-preview:large',
  });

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
      season,
      year,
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
  }, [type, q, genre, season, year, format, status, sort, page]);

  function updateParam(key, value) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.delete('page');
    setParams(next, { replace: true });
  }

  function applyQuickSeason(s, y) {
    const next = new URLSearchParams(params);
    next.set('type', 'anime');
    if (season === s && String(year) === String(y)) {
      next.delete('season');
      next.delete('year');
    } else {
      next.set('season', s);
      next.set('year', String(y));
    }
    next.delete('page');
    setParams(next, { replace: true });
  }

  function resetAll() {
    setInputValue('');
    setParams({ type }, { replace: true });
  }

  const genres = type === 'manga' ? meta?.genres?.manga || [] : meta?.genres?.anime || [];
  const formats = type === 'manga' ? MANGA_FORMATS : type === 'all' ? [...ANIME_FORMATS, ...MANGA_FORMATS] : ANIME_FORMATS;
  const statuses = type === 'manga' ? MANGA_STATUSES : ANIME_STATUSES;
  const years = meta?.years || [2027, 2026, 2025, 2024, 2023, 2022, 2021, 2020];
  const hasFilters = Boolean(q || genre || season || year || format || status || sort !== 'popular');

  const quickSeasons = meta?.seasons
    ? [
        ...meta.seasons.past.slice(0, 2).reverse().map((s) => ({ ...s, kind: 'Past' })),
        { ...meta.seasons.current, kind: 'Current' },
        ...meta.seasons.future.slice(0, 2).map((s) => ({ ...s, kind: 'Future' })),
      ]
    : [];

  return (
    <div>
      <div className="discover-hero">
        <span className="eyebrow">Catalog Index</span>
        <h1>Discover anime &amp; manga</h1>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 10 }}>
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
          <span className="mono" style={{ fontSize: 12, color: 'var(--muted)' }}>
            {loading ? 'Searching local index...' : `${result.total.toLocaleString()} titles`}
          </span>
        </div>
      </div>

      {/* Quick Past / Current / Future Season Bar */}
      {type !== 'manga' && quickSeasons.length > 0 && (
        <div className="season-quick-bar" role="group" aria-label="Quick season jump">
          <span className="mono" style={{ fontSize: 11, color: 'var(--muted)', marginRight: 4 }}>
            SEASONS:
          </span>
          {quickSeasons.map((s) => {
            const active = season === s.season && String(year) === String(s.year);
            return (
              <button
                key={`${s.season}-${s.year}`}
                type="button"
                className={`season-quick-btn${active ? ' active' : ''}`}
                onClick={() => applyQuickSeason(s.season, s.year)}
              >
                {s.kind} · {formatSeason(s.season, s.year)}
              </button>
            );
          })}
        </div>
      )}

      <div className="filter-bar">
        <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
          <Search size={14} style={{ position: 'absolute', left: 10, color: 'var(--muted)', pointerEvents: 'none' }} />
          <input
            type="search"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            placeholder="Search titles, studios, tags..."
            aria-label="Search catalog"
            style={{ width: '100%', paddingLeft: 32 }}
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

        {type !== 'manga' ? (
          <select aria-label="Filter by season" value={season} onChange={(e) => updateParam('season', e.target.value)}>
            <option value="">Any season</option>
            {SEASONS.map((s) => (
              <option key={s} value={s}>
                {formatSeason(s)}
              </option>
            ))}
          </select>
        ) : (
          <select aria-label="Filter by format" value={format} onChange={(e) => updateParam('format', e.target.value)}>
            <option value="">All formats</option>
            {formats.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>
        )}

        <select aria-label="Filter by year" value={year} onChange={(e) => updateParam('year', e.target.value)}>
          <option value="">Any year</option>
          {years.map((y) => (
            <option key={y} value={y}>
              {y}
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
          <button type="button" className="btn btn-sm" onClick={resetAll} title="Reset filters">
            <RotateCcw size={14} /> Reset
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
            Try loosening one of your filters or picking another season.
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
                className="btn btn-sm"
                disabled={page <= 1}
                onClick={() => updateParam('page', String(page - 1))}
              >
                Previous
              </button>
              <span className="mono" style={{ fontSize: 12.5, color: 'var(--text-2)' }}>
                Page {result.page} / {result.totalPages}
              </span>
              <button
                type="button"
                className="btn btn-sm"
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
