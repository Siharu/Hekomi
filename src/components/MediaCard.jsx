import React from 'react';
import { Link } from 'react-router-dom';
import { Check, Plus, Star } from 'lucide-react';
import { coverSrc, formatScore, mediaUrl } from '../lib/api.js';
import { useApp } from '../lib/library.jsx';

export default function MediaCard({ item, mediaType }) {
  const type = mediaType || item.mediaType || (item.mangadexId ? 'manga' : 'anime');
  const { getEntry, upsertLibraryItem, removeLibraryItem, notify } = useApp();
  const saved = getEntry(type, item.id);
  const score = formatScore(item.score);
  const href = mediaUrl({ ...item, mediaType: type });

  const handleToggle = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (saved) {
      removeLibraryItem(type, item.id);
      notify(`Removed "${item.title}" from your ${type} shelf.`);
    } else {
      upsertLibraryItem(type, item);
      notify(`Added "${item.title}" to your ${type} shelf.`);
    }
  };

  return (
    <article className="media-card">
      <div className="media-poster-wrap">
        <Link to={href} style={{ display: 'block', width: '100%', height: '100%' }} aria-label={item.title}>
          {item.cover ? (
            <img
              src={coverSrc(item.cover)}
              alt={item.title}
              loading="lazy"
              referrerPolicy="no-referrer"
            />
          ) : (
            <div style={{ width: '100%', height: '100%', display: 'grid', placeItems: 'center', color: 'var(--muted)' }}>
              H
            </div>
          )}
        </Link>
        <div className="media-badge-top">
          {item.format ? <span className="format-badge">{item.format}</span> : <span />}
          {score && (
            <span className="score-badge">
              <Star size={10} fill="currentColor" aria-hidden="true" />
              {score}
            </span>
          )}
        </div>
        <button
          type="button"
          className={`media-quick-add${saved ? ' in-list' : ''}`}
          onClick={handleToggle}
          aria-label={saved ? `Remove ${item.title} from library` : `Add ${item.title} to library`}
          title={saved ? 'In your library (click to remove)' : 'Quick add to library'}
        >
          {saved ? <Check size={15} /> : <Plus size={15} />}
        </button>
      </div>

      <Link to={href} className="media-card-title">
        {item.title}
      </Link>

      <div className="media-card-meta">
        <span>{item.seasonYear || item.year || '—'}</span>
        {item.episodes ? (
          <>
            <span>·</span>
            <span>{item.episodes} ep</span>
          </>
        ) : item.lastChapter ? (
          <>
            <span>·</span>
            <span>Ch. {item.lastChapter}</span>
          </>
        ) : null}
      </div>
    </article>
  );
}
