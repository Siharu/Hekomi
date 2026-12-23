import React, { useEffect, useState } from 'react';
import { ExternalLink, RefreshCw, ArrowUp } from 'lucide-react';
import { apiJson } from '../lib/api.js';

export default function MemeCorner() {
  const [items, setItems] = useState([]);
  const [index, setIndex] = useState(0);
  const [filter, setFilter] = useState('ALL');
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    apiJson('/api/memes')
      .then((d) => setItems(Array.isArray(d.items) ? d.items : []))
      .catch(() => setItems([]));
  }, []);

  const filtered = filter === 'ALL' ? items : items.filter((m) => m.category === filter);
  const current = filtered[index % Math.max(1, filtered.length)];

  const nextMeme = () => {
    setImgFailed(false);
    setIndex((i) => i + 1);
  };

  if (!current) return null;

  return (
    <section className="section" aria-labelledby="memeCornerHeading">
      <div className="section-head">
        <div>
          <span className="eyebrow">
            <span className="eyebrow-dot" />
            Anime + Gaming Lounge
          </span>
          <h2 id="memeCornerHeading">Meme Corner</h2>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          <div className="segmented" role="tablist" aria-label="Meme category">
            {['ALL', 'ANIME', 'GAMES'].map((cat) => (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={filter === cat}
                className={filter === cat ? 'active' : ''}
                onClick={() => {
                  setFilter(cat);
                  setIndex(0);
                  setImgFailed(false);
                }}
              >
                {cat === 'ALL' ? 'All' : cat === 'ANIME' ? 'Anime' : 'Games'}
              </button>
            ))}
          </div>
          <button type="button" className="btn btn-sm" onClick={nextMeme}>
            <RefreshCw size={14} /> Another meme
          </button>
        </div>
      </div>

      <div className="meme-card">
        <div className="meme-media">
          {current.image && !imgFailed ? (
            <img
              src={current.image}
              alt={current.title}
              loading="lazy"
              onError={() => setImgFailed(true)}
            />
          ) : (
            <div className="meme-quote-stage">
              <span className="pill pill-violet" style={{ alignSelf: 'flex-start' }}>
                {current.tag || current.category}
              </span>
              <p>{current.title}</p>
              {current.caption && <small>{current.caption}</small>}
            </div>
          )}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
            <span className="pill pill-mint">{current.subreddit || current.category}</span>
            {current.upvotes > 0 && (
              <span className="pill">
                <ArrowUp size={11} /> {current.upvotes.toLocaleString()}
              </span>
            )}
          </div>
          <h3 style={{ fontSize: 'clamp(19px, 2.2vw, 25px)', lineHeight: 1.24 }}>{current.title}</h3>
          {current.caption && <p style={{ margin: 0, color: 'var(--text-2)', fontSize: 14.5 }}>{current.caption}</p>}
          <div style={{ display: 'flex', gap: 10, marginTop: 4 }}>
            <button type="button" className="btn btn-primary btn-sm" onClick={nextMeme}>
              <RefreshCw size={14} /> Next pick
            </button>
            {current.permalink && (
              <a href={current.permalink} target="_blank" rel="noreferrer" className="btn btn-sm">
                Original post <ExternalLink size={13} />
              </a>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
