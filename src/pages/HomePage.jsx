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
  Flame,
  Star,
} from 'lucide-react';
import { apiJson, coverSrc, formatScore, formatSeason, mediaUrl } from '../lib/api.js';
import { useApp } from '../lib/library.jsx';
import MediaCard from '../components/MediaCard.jsx';
import MemeCorner from '../components/MemeCorner.jsx';

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export default function HomePage() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [heroIdx, setHeroIdx] = useState(0);
  const { getEntry, upsertLibraryItem, notify } = useApp();

  useEffect(() => {
    apiJson('/api/home')
      .then(setData)
      .catch((e) => setError(e.message || 'Could not load catalog.'));
  }, []);

  const spotlight = data?.spotlight || [];
  const activeHero = spotlight[heroIdx % Math.max(1, spotlight.length)];

  useEffect(() => {
    if (spotlight.length < 2) return;
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (mq?.matches) return;
    const timer = setInterval(() => {
      setHeroIdx((i) => (i + 1) % spotlight.length);
    }, 8500);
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
        <div className="skeleton" style={{ height: 420, marginBottom: 36 }} />
        <div className="poster-grid">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="skeleton" style={{ aspectRatio: '2 / 3' }} />
          ))}
        </div>
      </div>
    );
  }

  const heroSaved = activeHero ? getEntry('anime', activeHero.id) : null;

  return (
    <div>
      {/* ── Cinematic Spotlight Carousel ── */}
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
              <div className="spotlight-meta-row">
                <span className="pill pill-mint">
                  <Flame size={11} /> Spotlight #{(heroIdx % spotlight.length) + 1}
                </span>
                {formatScore(activeHero.score) && (
                  <span className="pill pill-amber">
                    <Star size={11} fill="currentColor" /> {formatScore(activeHero.score)}
                  </span>
                )}
                <span className="pill">{activeHero.format}</span>
                {activeHero.studios?.[0] && <span className="pill">{activeHero.studios[0]}</span>}
                {activeHero.episodes && <span className="pill">{activeHero.episodes} eps</span>}
              </div>

              {activeHero.titleNative && <div className="spotlight-jp">{activeHero.titleNative}</div>}
              <h1 className="spotlight-title">{activeHero.title}</h1>
              <p className="spotlight-synopsis">{activeHero.synopsis}</p>

              <div className="spotlight-actions">
                <Link to={mediaUrl(activeHero)} className="btn btn-primary">
                  Open title page <ArrowRight size={15} />
                </Link>
                <button
                  type="button"
                  className="btn"
                  style={{ background: 'rgba(18, 20, 38, 0.78)', color: '#fff', borderColor: 'rgba(255,255,255,0.22)' }}
                  onClick={() => {
                    upsertLibraryItem('anime', activeHero);
                    notify(heroSaved ? `"${activeHero.title}" is already on your shelf.` : `Saved "${activeHero.title}" to your anime shelf.`);
                  }}
                >
                  {heroSaved ? <Check size={15} /> : <BookmarkPlus size={15} />}
                  {heroSaved ? 'On your shelf' : 'Add to shelf'}
                </button>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {(activeHero.genres || []).slice(0, 3).map((g) => (
                    <Link
                      key={g}
                      to={`/discover?genre=${encodeURIComponent(g)}`}
                      className="pill"
                      style={{ background: 'rgba(14,16,32,0.7)', color: '#deddf0' }}
                    >
                      {g}
                    </Link>
                  ))}
                </div>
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
                  <ChevronLeft size={17} />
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
                  <ChevronRight size={17} />
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ── Airing Today Strip ── */}
      {data.airingToday?.length > 0 && (
        <section className="section" aria-labelledby="airingTodayHeading">
          <div className="section-head">
            <div>
              <span className="eyebrow">
                <span className="eyebrow-dot" />
                Broadcast · {WEEKDAYS[data.todayWeekday] || 'Today'} (JST)
              </span>
              <h2 id="airingTodayHeading">Airing today</h2>
            </div>
            <Link to="/calendar" className="btn btn-sm">
              Full weekly calendar <ArrowRight size={14} />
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

      {/* ── Trending Now Rail ── */}
      <section className="section" aria-labelledby="trendingHeading">
        <div className="section-head">
          <div>
            <span className="eyebrow">
              <span className="eyebrow-dot" />
              Momentum
            </span>
            <h2 id="trendingHeading">Trending anime</h2>
          </div>
          <Link to="/discover?type=anime&sort=trending" className="btn btn-sm">
            Explore all <ArrowRight size={14} />
          </Link>
        </div>
        <div className="rail">
          {(data.trendingAnime || []).map((item) => (
            <MediaCard key={item.id} item={item} mediaType="anime" />
          ))}
        </div>
      </section>

      {/* ── Seasonal Picks Rail ── */}
      <section className="section" aria-labelledby="seasonalHeading">
        <div className="section-head">
          <div>
            <span className="eyebrow">
              <span className="eyebrow-dot" />
              {formatSeason(data.meta?.season, data.meta?.seasonYear)}
            </span>
            <h2 id="seasonalHeading">This season&apos;s lineup</h2>
          </div>
          <Link to="/discover?type=anime&status=RELEASING" className="btn btn-sm">
            All airing <ArrowRight size={14} />
          </Link>
        </div>
        <div className="rail">
          {(data.seasonalAnime || []).map((item) => (
            <MediaCard key={item.id} item={item} mediaType="anime" />
          ))}
        </div>
      </section>

      {/* ── MAL-Inspired Top Ranked Split Boards ── */}
      <section className="section" aria-labelledby="rankingsHeading">
        <div className="section-head">
          <div>
            <span className="eyebrow">
              <span className="eyebrow-dot" />
              Hall of Fame
            </span>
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
            <span className="eyebrow">
              <span className="eyebrow-dot" />
              Official MangaDex Catalog
            </span>
            <h2 id="mangaRailHeading">Popular manga &amp; manhwa</h2>
          </div>
          <Link to="/discover?type=manga" className="btn btn-sm">
            Browse manga <ArrowRight size={14} />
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

      {/* ── Self-Owned Data Transparency Card ── */}
      {data.meta && (
        <section className="data-provenance" aria-label="Hekomi self-owned data snapshot">
          <div>
            <span className="eyebrow" style={{ marginBottom: 6 }}>
              <Database size={12} /> Self-supported catalog
            </span>
            <h3>Served directly from Hekomi&apos;s own snapshot</h3>
            <p>
              Seeded from the open <strong>manami-project</strong> anime database (ODbL) and refreshed weekly via GitHub Actions with AniList &amp; MangaDex metadata. Search, browse, rankings, and schedules stay fast even when third-party APIs hiccup.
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
