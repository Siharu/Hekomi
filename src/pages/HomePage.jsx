import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookmarkPlus,
  CalendarClock,
  Check,
  ChevronLeft,
  ChevronRight,
  Database,
  Star,
} from 'lucide-react';
import { apiJson, coverSrc, formatScore, formatSeason, mediaUrl } from '../lib/api.js';
import { useApp } from '../lib/library.jsx';
import { usePageSeo } from '../lib/usePageSeo.js';
import MediaCard from '../components/MediaCard.jsx';
import MemeCorner from '../components/MemeCorner.jsx';

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export default function HomePage() {
  const [data, setData] = useState(null);
  const [radar, setRadar] = useState([]);
  const [error, setError] = useState('');
  const [heroIdx, setHeroIdx] = useState(0);
  const [seasonTab, setSeasonTab] = useState('current'); // past | current | future
  const { library, getEntry, upsertLibraryItem, notify, setMoodModalOpen } = useApp();

  usePageSeo({
    title: 'Hekomi: Anime & Manga Tracker, Seasonal Lineup & Airing Calendar',
    description: 'Hekomi is an independent anime and manga discovery tracker with seasonal lineups (past, current, and future), weekly JST airing calendar, MyAnimeList sync, and official MangaDex reading.',
    canonicalPath: '/',
    robots: 'index, follow, max-image-preview:large',
  });

  useEffect(() => {
    apiJson('/api/home')
      .then(setData)
      .catch((e) => setError(e.message || 'Could not load catalog.'));
  }, []);

  useEffect(() => {
    const ids = library.anime.map((a) => a.id).filter(Boolean).slice(0, 80);
    if (!ids.length) {
      setRadar([]);
      return;
    }
    apiJson(`/api/radar?ids=${encodeURIComponent(ids.join(','))}`)
      .then((d) => setRadar(d.alerts || []))
      .catch(() => setRadar([]));
  }, [library.anime]);

  const spotlight = data?.spotlight || [];
  const activeHero = spotlight[heroIdx % Math.max(1, spotlight.length)];

  useEffect(() => {
    if (spotlight.length < 2) return;
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (mq?.matches) return;
    const timer = setInterval(() => {
      setHeroIdx((i) => (i + 1) % spotlight.length);
    }, 9000);
    return () => clearInterval(timer);
  }, [spotlight.length]);

  if (error) {
    return (
      <div className="info-card" style={{ maxWidth: 520, margin: '64px auto', textAlign: 'center' }}>
        <h2>Couldn&apos;t load Hekomi catalog</h2>
        <p style={{ color: 'var(--text-2)' }}>{error}</p>
      </div>
    );
  }

  if (!data) {
    return (
      <div>
        <div className="skeleton" style={{ height: 400, marginBottom: 32 }} />
        <div className="poster-grid">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="skeleton" style={{ aspectRatio: '2 / 3' }} />
          ))}
        </div>
      </div>
    );
  }

  const heroSaved = activeHero ? getEntry('anime', activeHero.id) : null;
  const seasonalBuckets = data.seasonal || {
    past: { season: 'SUMMER', year: 2026, items: [] },
    current: { season: data.meta?.season || 'FALL', year: data.meta?.seasonYear || 2026, items: data.seasonalAnime || [] },
    future: { season: 'WINTER', year: 2027, items: [] },
  };
  const activeSeason = seasonalBuckets[seasonTab] || seasonalBuckets.current;

  return (
    <div>
      {/* ── Editorial Cinema Spotlight ── */}
      {activeHero && (
        <section className="spotlight" aria-label="Featured spotlight">
          <div className="spotlight-bg">
            <img
              src={coverSrc(activeHero.banner || activeHero.cover)}
              alt=""
              referrerPolicy="no-referrer"
            />
          </div>

          <div className="spotlight-content">
            <div className="spotlight-copy">
              <div className="spotlight-meta-line">
                <span className="accent-tag">
                  FEATURE {String((heroIdx % spotlight.length) + 1).padStart(2, '0')} / {String(spotlight.length).padStart(2, '0')}
                </span>
                <span>·</span>
                <span>{activeHero.format}</span>
                {activeHero.episodes && (
                  <>
                    <span>·</span>
                    <span>{activeHero.episodes} EPS</span>
                  </>
                )}
                {activeHero.studios?.[0] && (
                  <>
                    <span>·</span>
                    <span>{activeHero.studios[0]}</span>
                  </>
                )}
                {formatScore(activeHero.score) && (
                  <>
                    <span>·</span>
                    <span className="score-inline">★ {formatScore(activeHero.score)}</span>
                  </>
                )}
              </div>

              {activeHero.titleNative && <div className="spotlight-jp">{activeHero.titleNative}</div>}
              <h1 className="spotlight-title">{activeHero.title}</h1>
              <p className="spotlight-synopsis">{activeHero.synopsis}</p>

              <div className="spotlight-actions">
                <Link to={mediaUrl(activeHero)} className="btn btn-primary">
                  Open title <ArrowRight size={14} />
                </Link>
                <button
                  type="button"
                  className="btn"
                  style={{ background: 'rgba(12, 13, 17, 0.72)', color: '#fff', borderColor: 'rgba(255,255,255,0.22)' }}
                  onClick={() => {
                    upsertLibraryItem('anime', activeHero);
                    notify(heroSaved ? `"${activeHero.title}" is already on your shelf.` : `Saved "${activeHero.title}" to your shelf.`);
                  }}
                >
                  {heroSaved ? <Check size={14} /> : <BookmarkPlus size={14} />}
                  {heroSaved ? 'On shelf' : 'Add to shelf'}
                </button>
                <button
                  type="button"
                  className="btn"
                  style={{ background: 'rgba(12, 13, 17, 0.72)', color: '#fff', borderColor: 'rgba(255,255,255,0.22)' }}
                  onClick={() => setMoodModalOpen(true)}
                >
                  What to watch tonight?
                </button>
                <span className="mono" style={{ fontSize: 11.5, color: 'rgba(243,241,234,0.62)', marginLeft: 4 }}>
                  {(activeHero.genres || []).slice(0, 3).join(' / ')}
                </span>
              </div>
            </div>

            <div className="spotlight-controls">
              <Link to={mediaUrl(activeHero)} className="spotlight-poster-preview" aria-label={activeHero.title}>
                <img src={coverSrc(activeHero.cover)} alt={activeHero.title} referrerPolicy="no-referrer" />
              </Link>
              <div className="spotlight-nav">
                <button
                  type="button"
                  className="spotlight-arrow"
                  aria-label="Previous spotlight"
                  onClick={() => setHeroIdx((i) => (i - 1 + spotlight.length) % spotlight.length)}
                >
                  <ChevronLeft size={16} />
                </button>
                <div className="spotlight-dots" role="tablist" aria-label="Spotlight slides">
                  {spotlight.map((s, i) => (
                    <button
                      key={s.id}
                      type="button"
                      className={`spotlight-dot${i === heroIdx % spotlight.length ? ' active' : ''}`}
                      aria-label={`Show ${s.title}`}
                      onClick={() => setHeroIdx(i)}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  className="spotlight-arrow"
                  aria-label="Next spotlight"
                  onClick={() => setHeroIdx((i) => (i + 1) % spotlight.length)}
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ── Sequel & Shelf Radar (personalized when shelf has shows with sequels) ── */}
      {radar.length > 0 && (
        <section className="section" aria-labelledby="radarHeading">
          <div className="section-head">
            <div>
              <span className="eyebrow">RADAR · SEQUELS FOR YOUR SHELF</span>
              <h2 id="radarHeading">Sequels &amp; new seasons waiting for you</h2>
            </div>
            <Link to="/library" className="btn btn-sm">
              Your shelf <ArrowRight size={13} />
            </Link>
          </div>
          <div className="airing-strip">
            {radar.map((alert) => (
              <Link
                key={alert.target.id}
                to={mediaUrl({ ...alert.target, mediaType: 'anime' })}
                className="airing-card"
              >
                <div className="airing-thumb">
                  <img src={coverSrc(alert.target.cover)} alt={alert.target.title} loading="lazy" referrerPolicy="no-referrer" />
                </div>
                <div className="airing-info">
                  <span className="airing-time">
                    {alert.kind === 'upcoming_sequel' ? 'NEW SEASON ANNOUNCED' : alert.kind === 'airing_sequel' ? 'SEQUEL AIRING NOW' : 'NEXT IN FRANCHISE'}
                  </span>
                  <strong>{alert.target.title}</strong>
                  <span style={{ fontSize: 12, color: 'var(--muted)' }}>
                    Follows {alert.sourceTitle}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* ── Airing Today Strip ── */}
      {data.airingToday?.length > 0 && (
        <section className="section" aria-labelledby="airingTodayHeading">
          <div className="section-head">
            <div>
              <span className="eyebrow">01 / Broadcast · {WEEKDAYS[data.todayWeekday] || 'Today'} (JST)</span>
              <h2 id="airingTodayHeading">Airing today</h2>
            </div>
            <Link to="/calendar" className="btn btn-sm">
              Weekly schedule <ArrowRight size={13} />
            </Link>
          </div>
          <div className="airing-strip">
            {data.airingToday.map((slot) => (
              <Link key={`${slot.animeId}-${slot.episode}`} to={`/anime/${slot.animeId}-${slot.slug}`} className="airing-card">
                <div className="airing-thumb">
                  <img src={coverSrc(slot.cover)} alt={slot.title} loading="lazy" referrerPolicy="no-referrer" />
                </div>
                <div className="airing-info">
                  <span className="airing-time">
                    <CalendarClock size={12} /> {slot.timeJst} JST · Ep {slot.episode}
                  </span>
                  <strong>{slot.title}</strong>
                  <span style={{ fontSize: 12, color: 'var(--muted)' }}>
                    {slot.studio || slot.format}
                    {formatScore(slot.score) ? ` · ★ ${formatScore(slot.score)}` : ''}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* ── Seasonal Navigator: Past · Current · Future ── */}
      <section className="section" aria-labelledby="seasonalHeading">
        <div className="section-head">
          <div>
            <span className="eyebrow">
              02 / Seasons · {formatSeason(activeSeason.season, activeSeason.year)}
            </span>
            <h2 id="seasonalHeading">
              {seasonTab === 'past'
                ? 'Last season highlights'
                : seasonTab === 'future'
                  ? 'Upcoming next season'
                  : 'This season’s lineup'}
            </h2>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
            <div className="segmented" role="tablist" aria-label="Anime season selector">
              <button
                type="button"
                role="tab"
                aria-selected={seasonTab === 'past'}
                className={seasonTab === 'past' ? 'active' : ''}
                onClick={() => setSeasonTab('past')}
              >
                Past · {formatSeason(seasonalBuckets.past.season, seasonalBuckets.past.year)}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={seasonTab === 'current'}
                className={seasonTab === 'current' ? 'active' : ''}
                onClick={() => setSeasonTab('current')}
              >
                Current · {formatSeason(seasonalBuckets.current.season, seasonalBuckets.current.year)}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={seasonTab === 'future'}
                className={seasonTab === 'future' ? 'active' : ''}
                onClick={() => setSeasonTab('future')}
              >
                Future · {formatSeason(seasonalBuckets.future.season, seasonalBuckets.future.year)}
              </button>
            </div>
            <Link
              to={`/season/${String(activeSeason.season || 'fall').toLowerCase()}-${activeSeason.year || 2026}`}
              className="btn btn-sm"
            >
              View full season <ArrowRight size={13} />
            </Link>
          </div>
        </div>

        <div className="rail">
          {(activeSeason.items || []).map((item) => (
            <MediaCard key={item.id} item={item} mediaType="anime" />
          ))}
        </div>
      </section>

      {/* ── Trending Now Rail ── */}
      <section className="section" aria-labelledby="trendingHeading">
        <div className="section-head">
          <div>
            <span className="eyebrow">03 / Momentum</span>
            <h2 id="trendingHeading">Trending anime</h2>
          </div>
          <Link to="/discover?type=anime&sort=trending" className="btn btn-sm">
            Explore all <ArrowRight size={13} />
          </Link>
        </div>
        <div className="rail">
          {(data.trendingAnime || []).map((item) => (
            <MediaCard key={item.id} item={item} mediaType="anime" />
          ))}
        </div>
      </section>

      {/* ── Top Ranked Split Boards ── */}
      <section className="section" aria-labelledby="rankingsHeading">
        <div className="section-head">
          <div>
            <span className="eyebrow">04 / Charts</span>
            <h2 id="rankingsHeading">Top ranked across Hekomi</h2>
          </div>
        </div>
        <div className="ranked-split">
          <div className="ranked-panel">
            <div className="ranked-panel-head">
              <h3>Top Anime</h3>
              <Link to="/discover?type=anime&sort=score" className="btn btn-ghost btn-sm">
                Full chart <ArrowRight size={13} />
              </Link>
            </div>
            <div className="ranked-list">
              {(data.topRatedAnime || []).slice(0, 8).map((item, i) => (
                <Link key={item.id} to={mediaUrl(item)} className="ranked-row">
                  <span className="rank-num">{String(i + 1).padStart(2, '0')}</span>
                  <span className="rank-thumb">
                    <img src={coverSrc(item.cover)} alt={item.title} loading="lazy" referrerPolicy="no-referrer" />
                  </span>
                  <span className="rank-copy">
                    <strong>{item.title}</strong>
                    <span>
                      {item.format} · {item.seasonYear || '—'}
                      {item.studios?.[0] ? ` · ${item.studios[0]}` : ''}
                    </span>
                  </span>
                  {formatScore(item.score) && (
                    <span className="pill pill-amber">
                      <Star size={11} fill="currentColor" /> {formatScore(item.score)}
                    </span>
                  )}
                </Link>
              ))}
            </div>
          </div>

          <div className="ranked-panel">
            <div className="ranked-panel-head">
              <h3>Top Manga &amp; Manhwa</h3>
              <Link to="/discover?type=manga&sort=score" className="btn btn-ghost btn-sm">
                Full chart <ArrowRight size={13} />
              </Link>
            </div>
            <div className="ranked-list">
              {(data.topManga || []).slice(0, 8).map((item, i) => (
                <Link key={item.id} to={mediaUrl(item)} className="ranked-row">
                  <span className="rank-num">{String(i + 1).padStart(2, '0')}</span>
                  <span className="rank-thumb">
                    <img src={coverSrc(item.cover)} alt={item.title} loading="lazy" referrerPolicy="no-referrer" />
                  </span>
                  <span className="rank-copy">
                    <strong>{item.title}</strong>
                    <span>
                      {item.format}
                      {item.year ? ` · ${item.year}` : ''}
                      {item.author ? ` · ${item.author}` : ''}
                    </span>
                  </span>
                  {formatScore(item.score) && (
                    <span className="pill pill-mint">
                      <Star size={11} fill="currentColor" /> {formatScore(item.score)}
                    </span>
                  )}
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ── Manga & Manhwa Rail ── */}
      <section className="section" aria-labelledby="mangaRailHeading">
        <div className="section-head">
          <div>
            <span className="eyebrow">05 / Official MangaDex Catalog</span>
            <h2 id="mangaRailHeading">Popular manga &amp; manhwa</h2>
          </div>
          <Link to="/discover?type=manga" className="btn btn-sm">
            Browse manga <ArrowRight size={13} />
          </Link>
        </div>
        <div className="rail">
          {(data.popularManga || []).map((item) => (
            <MediaCard key={item.id} item={item} mediaType="manga" />
          ))}
        </div>
      </section>

      {/* ── Meme Corner ── */}
      <MemeCorner />

      {/* ── Self-Owned Data Transparency Strip ── */}
      {data.meta && (
        <section className="data-provenance" aria-label="Hekomi self-owned data snapshot">
          <div>
            <span className="eyebrow" style={{ marginBottom: 5 }}>
              <Database size={12} /> Self-supported catalog
            </span>
            <h3>Served directly from Hekomi&apos;s own snapshot</h3>
            <p>
              Seeded from the open <strong>manami-project</strong> anime database (ODbL) and refreshed weekly via GitHub Actions with AniList &amp; MangaDex metadata. Search, browse, seasons, and schedules stay live even if external APIs go down.
            </p>
          </div>
          <div className="data-stats">
            <div className="stat-chip">
              <strong>{(data.meta.counts?.totalAnimeSearchable || 0).toLocaleString()}</strong>
              <span>Searchable anime</span>
            </div>
            <div className="stat-chip">
              <strong>{(data.meta.counts?.manga || 0).toLocaleString()}</strong>
              <span>Manga &amp; manhwa</span>
            </div>
            <div className="stat-chip">
              <strong>{data.meta.counts?.airing || 0}</strong>
              <span>Weekly episodes</span>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
