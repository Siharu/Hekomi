import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarClock, CalendarPlus, Search, Star } from 'lucide-react';
import { apiJson, coverSrc, formatScore } from '../lib/api.js';
import { useApp } from '../lib/library.jsx';
import { usePageSeo } from '../lib/usePageSeo.js';

const DAYS = [
  { short: 'Mon', full: 'Monday' },
  { short: 'Tue', full: 'Tuesday' },
  { short: 'Wed', full: 'Wednesday' },
  { short: 'Thu', full: 'Thursday' },
  { short: 'Fri', full: 'Friday' },
  { short: 'Sat', full: 'Saturday' },
  { short: 'Sun', full: 'Sunday' },
];

function getTodayJstWeekday() {
  const jst = new Date(Date.now() + 9 * 3600 * 1000);
  const d = jst.getUTCDay();
  return d === 0 ? 6 : d - 1;
}

export default function CalendarPage() {
  const today = getTodayJstWeekday();
  const [data, setData] = useState(null);
  const [selectedDay, setSelectedDay] = useState(today);
  const [query, setQuery] = useState('');
  const [onlySaved, setOnlySaved] = useState(false);
  const { library } = useApp();

  usePageSeo({
    title: 'Weekly Anime Airing Calendar & Broadcast Schedule (JST) | Hekomi',
    description: 'Monday-first weekly anime broadcast timetable in Japan Standard Time with local time conversion and .ics calendar export.',
    canonicalPath: '/calendar',
    robots: 'index, follow, max-image-preview:large',
  });

  useEffect(() => {
    apiJson('/api/calendar')
      .then(setData)
      .catch(() => setData({ days: DAYS.map((_, i) => ({ weekday: i, slots: [] })), total: 0 }));
  }, []);

  const savedIds = new Set(library.anime.map((a) => Number(a.id)));
  const dayData = data?.days?.[selectedDay]?.slots || [];
  const icsHref = onlySaved && savedIds.size > 0
    ? `/api/calendar.ics?ids=${encodeURIComponent([...savedIds].join(','))}`
    : '/api/calendar.ics';

  const filtered = dayData.filter((slot) => {
    if (onlySaved && !savedIds.has(Number(slot.animeId))) return false;
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      if (!slot.title.toLowerCase().includes(q) && !(slot.studio || '').toLowerCase().includes(q)) return false;
    }
    return true;
  });

  return (
    <div>
      <div className="discover-hero">
        <span className="eyebrow">
          <span className="eyebrow-dot" />
          Monday-First Broadcast Grid · Asia/Tokyo (JST)
        </span>
        <h1>Weekly airing calendar</h1>
        <p style={{ color: 'var(--text-2)', margin: '6px 0 0', maxWidth: 620 }}>
          {data?.total || 0} scheduled broadcasts served directly from Hekomi&apos;s snapshot — always fast, with local time conversion and Google/Apple `.ics` export.
        </p>
      </div>

      <div className="day-tabs" role="tablist" aria-label="Days of the week">
        {DAYS.map((d, idx) => {
          const count = data?.days?.[idx]?.slots?.length || 0;
          return (
            <button
              key={d.short}
              type="button"
              role="tab"
              aria-selected={selectedDay === idx}
              className={`day-tab${selectedDay === idx ? ' active' : ''}${idx === today ? ' is-today' : ''}`}
              onClick={() => setSelectedDay(idx)}
            >
              <strong>{d.short}</strong>
              <span>{idx === today ? `Today · ${count}` : `${count} eps`}</span>
            </button>
          );
        })}
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', justifyContent: 'space-between', marginBottom: 18 }}>
        <div style={{ position: 'relative', flex: '1 1 240px', maxWidth: 380 }}>
          <Search size={15} style={{ position: 'absolute', left: 12, top: 13, color: 'var(--muted)', pointerEvents: 'none' }} />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Filter ${DAYS[selectedDay].full} shows...`}
            aria-label="Filter schedule"
            style={{ width: '100%', height: 40, padding: '0 12px 0 36px', borderRadius: 12, border: '1px solid var(--line)', background: 'var(--surface)' }}
          />
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <button
            type="button"
            className={`btn btn-sm${onlySaved ? ' btn-mint' : ''}`}
            onClick={() => setOnlySaved((v) => !v)}
            aria-pressed={onlySaved}
          >
            {onlySaved ? 'Showing my shelf only' : 'Filter: My shelf'}
          </button>
          <a href={icsHref} download="hekomi-anime-schedule.ics" className="btn btn-sm">
            <CalendarPlus size={14} /> {onlySaved && savedIds.size > 0 ? 'Export My Shelf (.ics)' : 'Export Schedule (.ics)'}
          </a>
        </div>
      </div>

      {!data ? (
        <div className="calendar-grid">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="skeleton" style={{ height: 102 }} />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="info-card" style={{ textAlign: 'center', padding: 40 }}>
          <h3>No broadcasts match on {DAYS[selectedDay].full}</h3>
          <p style={{ color: 'var(--text-2)', margin: '6px 0 0' }}>
            {onlySaved ? 'None of the anime on your shelf air on this day.' : 'Try selecting another day of the week.'}
          </p>
        </div>
      ) : (
        <div className="calendar-grid">
          {filtered.map((slot) => {
            const localTime = slot.airingAt
              ? new Date(slot.airingAt * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
              : null;
            return (
              <Link
                key={`${slot.animeId}-${slot.episode}`}
                to={`/anime/${slot.animeId}-${slot.slug}`}
                className="airing-card"
              >
                <div className="airing-thumb" style={{ width: 62, height: 88 }}>
                  <img src={coverSrc(slot.cover)} alt={slot.title} loading="lazy" referrerPolicy="no-referrer" />
                </div>
                <div className="airing-info" style={{ flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                    <span className="airing-time">
                      <CalendarClock size={12} /> {slot.timeJst} JST {localTime ? `(${localTime})` : ''}
                    </span>
                    <span className="pill pill-violet">Ep {slot.episode}</span>
                  </div>
                  <strong>{slot.title}</strong>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'var(--muted)' }}>
                    <span>{slot.studio || slot.format}</span>
                    {formatScore(slot.score) && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, color: 'var(--amber)' }}>
                        <Star size={11} fill="currentColor" /> {formatScore(slot.score)}
                      </span>
                    )}
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
