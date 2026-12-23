import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookmarkPlus, Check, Sparkles, Star, X } from 'lucide-react';
import { apiJson, coverSrc, formatScore, mediaUrl } from '../lib/api.js';
import { useApp } from '../lib/library.jsx';
import { playSfx } from '../lib/audio.js';

const MOODS = [
  { id: 'cozy', label: 'Cozy & Healing' },
  { id: 'hype', label: 'Pure Hype' },
  { id: 'dark', label: 'Dark & Psych' },
  { id: 'emotional', label: 'Emotional' },
  { id: 'mindbend', label: 'Mind-Bending' },
  { id: 'romance', label: 'Romance' },
  { id: 'funny', label: 'Comedy' },
];

const COMMITMENTS = [
  { id: 'any', label: 'Any length' },
  { id: 'quick', label: 'Quick (≤13 eps / Movie)' },
  { id: 'weekend', label: 'Weekend (12–26 eps)' },
  { id: 'epic', label: 'Epic (25+ eps)' },
];

export default function MoodPickerModal({ onClose }) {
  const { library, getEntry, upsertLibraryItem, notify } = useApp();
  const [mood, setMood] = useState('cozy');
  const [commitment, setCommitment] = useState('any');
  const [minScore, setMinScore] = useState('75');
  const [finishedOnly, setFinishedOnly] = useState(false);
  const [hideShelf, setHideShelf] = useState(true);
  const [loading, setLoading] = useState(false);
  const [picks, setPicks] = useState([]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const exclude = hideShelf ? library.anime.map((a) => a.id).join(',') : '';
    const qs = new URLSearchParams({
      mood,
      commitment,
      minScore,
      finishedOnly: finishedOnly ? '1' : '0',
      exclude,
    });
    apiJson(`/api/mood-pick?${qs}`)
      .then((d) => {
        if (active) setPicks(d.picks || []);
      })
      .catch(() => {
        if (active) setPicks([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [mood, commitment, minScore, finishedOnly, hideShelf, library.anime]);

  return (
    <div
      className="hekomi-studio-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section className="hekomi-studio mood-modal" role="dialog" aria-modal="true" aria-label="What should I watch tonight mood picker">
        <header className="hekomi-studio-head">
          <div>
            <span className="eyebrow">Hekomi Smart Picker</span>
            <h2>What should I watch tonight?</h2>
          </div>
          <button type="button" className="btn btn-icon btn-sm" aria-label="Close mood picker" onClick={onClose}>
            <X size={16} />
          </button>
        </header>

        <div className="mood-modal-body">
          <div className="mood-controls">
            <div>
              <div className="hekomi-part-label">1. Pick your vibe</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {MOODS.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    data-mood-chip={m.id}
                    className={`season-quick-btn${mood === m.id ? ' active' : ''}`}
                    onClick={() => {
                      playSfx('tick');
                      setMood(m.id);
                    }}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
              <div className="segmented" role="group" aria-label="Time commitment">
                {COMMITMENTS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className={commitment === c.id ? 'active' : ''}
                    onClick={() => setCommitment(c.id)}
                  >
                    {c.label}
                  </button>
                ))}
              </div>

              <select
                aria-label="Minimum rating"
                value={minScore}
                onChange={(e) => setMinScore(e.target.value)}
                style={{ height: 34, padding: '0 10px', borderRadius: 6, border: '1px solid var(--line)', background: 'var(--bg-elevated)', color: 'var(--text)', fontSize: 12.5 }}
              >
                <option value="0">Any score</option>
                <option value="70">★ 7.0+</option>
                <option value="75">★ 7.5+</option>
                <option value="80">★ 8.0+ Only</option>
              </select>

              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, color: 'var(--text-2)', cursor: 'pointer' }}>
                <input type="checkbox" checked={finishedOnly} onChange={(e) => setFinishedOnly(e.target.checked)} />
                Finished only
              </label>

              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, color: 'var(--text-2)', cursor: 'pointer' }}>
                <input type="checkbox" checked={hideShelf} onChange={(e) => setHideShelf(e.target.checked)} />
                Not on my shelf
              </label>
            </div>
          </div>

          {loading ? (
            <div className="mood-picks-grid">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="skeleton" style={{ height: 116 }} />
              ))}
            </div>
          ) : picks.length === 0 ? (
            <div className="info-card" style={{ textAlign: 'center', padding: 32 }}>
              <p style={{ margin: 0, color: 'var(--text-2)' }}>
                No titles match that exact combo — try relaxing the length or score filter!
              </p>
            </div>
          ) : (
            <div className="mood-picks-grid">
              {picks.map((item) => {
                const saved = getEntry('anime', item.id);
                return (
                  <div key={item.id} className="mood-pick-card">
                    <Link to={mediaUrl({ ...item, mediaType: 'anime' })} onClick={onClose} className="mood-pick-thumb">
                      <img src={coverSrc(item.cover)} alt={item.title} referrerPolicy="no-referrer" />
                    </Link>
                    <div style={{ minWidth: 0, flex: 1, display: 'flex', flexDirection: 'column', gap: 4 }}>
                      <Link to={mediaUrl({ ...item, mediaType: 'anime' })} onClick={onClose} style={{ fontWeight: 700, fontSize: 14.5, lineHeight: 1.25 }}>
                        {item.title}
                      </Link>
                      <span className="mono" style={{ fontSize: 11, color: 'var(--mint)' }}>
                        <Sparkles size={10} style={{ display: 'inline', verticalAlign: '-1px', marginRight: 3 }} />
                        {item.matchReason}
                      </span>
                      <span className="mono" style={{ fontSize: 11.5, color: 'var(--muted)' }}>
                        {item.format}
                        {item.episodes ? ` · ${item.episodes} eps` : ''}
                        {formatScore(item.score) ? (
                          <>
                            {' · '}
                            <Star size={10} fill="currentColor" style={{ display: 'inline', verticalAlign: '-1px', color: 'var(--amber)' }} />{' '}
                            {formatScore(item.score)}
                          </>
                        ) : ''}
                      </span>
                      <div style={{ marginTop: 'auto', paddingTop: 4 }}>
                        <button
                          type="button"
                          className={`btn btn-sm${saved ? ' btn-mint' : ''}`}
                          onClick={() => {
                            upsertLibraryItem('anime', item);
                            notify(saved ? `"${item.title}" is on your shelf.` : `Added "${item.title}" to Plan to Watch!`);
                          }}
                        >
                          {saved ? <Check size={13} /> : <BookmarkPlus size={13} />}
                          {saved ? 'On shelf' : 'Add to shelf'}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
