import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpen,
  Check,
  Eye,
  GitBranch,
  Lock,
  Music,
  Pause,
  Play,
  Plus,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { apiJson, coverSrc, formatScore, formatSeason, mediaUrl } from '../lib/api.js';
import { useApp } from '../lib/library.jsx';

export function WatchOrderTab({ animeId }) {
  const [tree, setTree] = useState(null);
  const [orderMode, setOrderMode] = useState('main'); // main | release
  const { getEntry, upsertLibraryItem, notify } = useApp();

  useEffect(() => {
    let active = true;
    setTree(null);
    apiJson(`/api/anime/${encodeURIComponent(animeId)}/franchise`)
      .then((d) => {
        if (active) setTree(d);
      })
      .catch(() => {
        if (active) setTree({ total: 0, releaseOrder: [], mainOrder: [] });
      });
    return () => {
      active = false;
    };
  }, [animeId]);

  if (!tree) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="skeleton" style={{ height: 74 }} />
        <div className="skeleton" style={{ height: 74 }} />
      </div>
    );
  }

  const list = orderMode === 'release' ? tree.releaseOrder : tree.mainOrder;
  const mainOnly = (tree.mainOrder || []).filter((n) => n.role === 'Main Story' || n.role === 'Movie');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <div className="segmented" role="group" aria-label="Watch order mode">
          <button type="button" className={orderMode === 'main' ? 'active' : ''} onClick={() => setOrderMode('main')}>
            Main Story First
          </button>
          <button type="button" className={orderMode === 'release' ? 'active' : ''} onClick={() => setOrderMode('release')}>
            Release Order
          </button>
        </div>

        {mainOnly.length > 1 && (
          <button
            type="button"
            className="btn btn-sm btn-primary"
            onClick={() => {
              mainOnly.forEach((n) => upsertLibraryItem('anime', n));
              notify(`Added ${mainOnly.length} main franchise entries to your shelf!`);
            }}
          >
            <Plus size={14} /> Track entire main story ({mainOnly.length})
          </button>
        )}
      </div>

      {list.length <= 1 ? (
        <div className="info-card">
          <p style={{ margin: 0, color: 'var(--text-2)' }}>
            Standalone anime — no prequel or sequel chain needed. Just hit play on Episode 1!
          </p>
        </div>
      ) : (
        <ol className="watch-order-list">
          {list.map((node, idx) => {
            const onShelf = Boolean(getEntry('anime', node.id));
            return (
              <li key={node.id} className={`watch-order-item${node.isCurrent ? ' is-current' : ''}`}>
                <span className="watch-order-step">{String(idx + 1).padStart(2, '0')}</span>
                <Link to={mediaUrl({ ...node, mediaType: 'anime' })} className="watch-order-thumb">
                  {node.cover && <img src={coverSrc(node.cover)} alt={node.title} referrerPolicy="no-referrer" />}
                </Link>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
                    <span className={`pill${node.role === 'Main Story' ? ' pill-mint' : node.role === 'Recap' ? '' : ' pill-violet'}`}>
                      {node.role}
                    </span>
                    {node.isCurrent && <span className="pill pill-amber">You are here</span>}
                  </div>
                  <Link to={mediaUrl({ ...node, mediaType: 'anime' })} style={{ display: 'block', fontWeight: 700, fontSize: 15, marginTop: 4 }}>
                    {node.title}
                  </Link>
                  <span className="mono" style={{ fontSize: 12, color: 'var(--muted)' }}>
                    {node.format}
                    {node.episodes ? ` · ${node.episodes} eps` : ''}
                    {node.year ? ` · ${formatSeason(node.season, node.year)}` : ''}
                    {formatScore(node.score) ? ` · ★ ${formatScore(node.score)}` : ''}
                  </span>
                </div>
                <button
                  type="button"
                  className={`btn btn-sm${onShelf ? ' btn-mint' : ''}`}
                  onClick={() => {
                    upsertLibraryItem('anime', node);
                    notify(onShelf ? `"${node.title}" is already on your shelf.` : `Added "${node.title}" to shelf.`);
                  }}
                >
                  {onShelf ? <Check size={13} /> : <Plus size={13} />}
                  {onShelf ? 'Saved' : 'Add'}
                </button>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}

export function ThemesTab({ animeId }) {
  const [data, setData] = useState(null);
  const [playingId, setPlayingId] = useState(null);
  const audioRef = useRef(null);

  useEffect(() => {
    let active = true;
    setData(null);
    setPlayingId(null);
    apiJson(`/api/themes/${encodeURIComponent(animeId)}`)
      .then((d) => {
        if (active) setData(d);
      })
      .catch(() => {
        if (active) setData({ themes: [] });
      });
    return () => {
      active = false;
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, [animeId]);

  const togglePlay = (theme) => {
    if (playingId === theme.id) {
      audioRef.current?.pause();
      setPlayingId(null);
      return;
    }
    if (audioRef.current) {
      audioRef.current.pause();
    }
    const el = new Audio(theme.streamUrl);
    el.volume = 0.65;
    el.onended = () => setPlayingId(null);
    el.onerror = () => setPlayingId(null);
    el.play().catch(() => setPlayingId(null));
    audioRef.current = el;
    setPlayingId(theme.id);
  };

  if (!data) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="skeleton" style={{ height: 64 }} />
        <div className="skeleton" style={{ height: 64 }} />
      </div>
    );
  }

  if (!data.themes?.length) {
    return (
      <div className="info-card">
        <p style={{ margin: 0, color: 'var(--text-2)' }}>
          No OP/ED audio streams were returned from AnimeThemes for this entry yet.
        </p>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <p style={{ margin: '0 0 6px', fontSize: 13, color: 'var(--text-2)' }}>
        Stream official Opening &amp; Ending theme audio powered by the open <strong>AnimeThemes</strong> database.
      </p>
      {data.themes.map((t) => {
        const isPlaying = playingId === t.id;
        return (
          <div key={t.id} className={`theme-row${isPlaying ? ' is-playing' : ''}`}>
            <button
              type="button"
              className={`btn btn-icon${isPlaying ? ' btn-primary' : ''}`}
              aria-label={isPlaying ? `Pause ${t.songTitle}` : `Play ${t.songTitle}`}
              onClick={() => togglePlay(t)}
            >
              {isPlaying ? <Pause size={15} /> : <Play size={15} />}
            </button>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span className={`pill${t.type === 'OP' ? ' pill-mint' : ' pill-violet'}`}>{t.slug}</span>
                <strong style={{ fontSize: 14.5 }}>{t.songTitle}</strong>
              </div>
              <span className="mono" style={{ fontSize: 12, color: 'var(--muted)' }}>
                {t.artists?.length ? t.artists.join(', ') : 'Original Artist'}
                {t.episodes ? ` · Episodes ${t.episodes}` : ''}
              </span>
            </div>
            <Music size={16} color={isPlaying ? 'var(--accent)' : 'var(--muted)'} aria-hidden="true" />
          </div>
        );
      })}
    </div>
  );
}

export function MangaGuideTab({ animeId }) {
  const [guide, setGuide] = useState(null);

  useEffect(() => {
    let active = true;
    setGuide(null);
    apiJson(`/api/anime/${encodeURIComponent(animeId)}/guide`)
      .then((d) => {
        if (active) setGuide(d);
      })
      .catch(() => {
        if (active) setGuide(null);
      });
    return () => {
      active = false;
    };
  }, [animeId]);

  if (!guide) {
    return <div className="skeleton" style={{ height: 180 }} />;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="guide-banner-grid">
        <div className="info-card">
          <span className="mono" style={{ fontSize: 11, color: 'var(--mint)' }}>WHERE TO CONTINUE THE MANGA</span>
          <h3 style={{ fontSize: 22, marginTop: 6 }}>
            {guide.mangaStartChapter
              ? `${guide.mangaStartVolume ? `Vol. ${guide.mangaStartVolume} · ` : ''}Chapter ${guide.mangaStartChapter}`
              : 'Original / Complete or Unmapped'}
          </h3>
          <p style={{ fontSize: 13.5, color: 'var(--text-2)', margin: '8px 0 0' }}>{guide.animeCovers}</p>
        </div>

        <div className="info-card">
          <span className="mono" style={{ fontSize: 11, color: 'var(--amber)' }}>FILLER &amp; CANON RATIO</span>
          <h3 style={{ fontSize: 22, marginTop: 6 }}>
            {guide.fillerPercent === null ? 'Not recorded' : guide.fillerPercent === 0 ? '0% Filler (Pure Canon)' : `${guide.fillerPercent}% Filler`}
          </h3>
          <p style={{ fontSize: 13.5, color: 'var(--text-2)', margin: '8px 0 0' }}>{guide.note}</p>
        </div>
      </div>

      {guide.fillerEpisodes?.length > 0 && (
        <div className="info-card">
          <span className="mono" style={{ fontSize: 11, color: 'var(--danger)' }}>SKIPPABLE FILLER EPISODES</span>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
            {guide.fillerEpisodes.map((ep) => (
              <span key={ep} className="pill">
                Ep {ep}
              </span>
            ))}
          </div>
          {guide.mixedEpisodes?.length > 0 && (
            <>
              <span className="mono" style={{ display: 'block', fontSize: 11, color: 'var(--amber)', marginTop: 14 }}>
                MIXED CANON / FILLER (RECOMMENDED TO WATCH)
              </span>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                {guide.mixedEpisodes.map((ep) => (
                  <span key={ep} className="pill pill-amber">
                    Ep {ep}
                  </span>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {guide.matchedManga && (
        <div className="info-card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 14, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            {guide.matchedManga.cover && (
              <img
                src={coverSrc(guide.matchedManga.cover)}
                alt={guide.matchedManga.title}
                style={{ width: 48, height: 68, objectFit: 'cover', borderRadius: 4 }}
                referrerPolicy="no-referrer"
              />
            )}
            <div>
              <span className="mono" style={{ fontSize: 11, color: 'var(--mint)' }}>READ DIRECTLY IN HEKOMI</span>
              <strong style={{ display: 'block', fontSize: 15 }}>{guide.matchedManga.title}</strong>
              <span style={{ fontSize: 12.5, color: 'var(--text-2)' }}>
                Official MangaDex chapters available inside Hekomi’s Reading Room.
              </span>
            </div>
          </div>
          <Link to={`/manga/${guide.matchedManga.id}`} className="btn btn-mint btn-sm">
            <BookOpen size={14} /> Open Manga Chapters
          </Link>
        </div>
      )}
    </div>
  );
}

export function EpisodeJournalTab({ mediaType, itemId, currentProgress }) {
  const { getJournalNotes, addJournalNote, deleteJournalNote, notify } = useApp();
  const notes = getJournalNotes(mediaType, itemId);
  const [epNum, setEpNum] = useState(Math.max(1, Number(currentProgress || 1)));
  const [text, setText] = useState('');
  const [revealedIds, setRevealedIds] = useState({});

  const unitLabel = mediaType === 'manga' ? 'Chapter' : 'Episode';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="info-card">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
          <ShieldAlert size={16} color="var(--mint)" />
          <strong style={{ fontSize: 15 }}>Spoiler-Shielded {unitLabel} Journal</strong>
        </div>
        <p style={{ margin: '0 0 12px', fontSize: 13, color: 'var(--text-2)' }}>
          Jot down theories, favorite quotes, or reminders for when the next season drops. Notes tagged beyond your current progress (
          <strong>{unitLabel} {currentProgress || 0}</strong>) are automatically blurred to protect against spoilers.
        </p>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!text.trim()) return;
            addJournalNote(mediaType, itemId, epNum, text);
            setText('');
            notify(`Saved ${unitLabel} ${epNum} journal note.`);
          }}
          style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
        >
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, color: 'var(--muted)' }}>
              {unitLabel} #
              <input
                type="number"
                min={1}
                value={epNum}
                onChange={(e) => setEpNum(Math.max(1, Number(e.target.value) || 1))}
                aria-label={`${unitLabel} number`}
                style={{ width: 76, height: 34, padding: '0 8px', borderRadius: 6, border: '1px solid var(--line)', background: 'var(--bg-elevated)', color: 'var(--text)' }}
              />
            </label>
            <input
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={`Write a quick reaction or reminder for ${unitLabel} ${epNum}...`}
              aria-label="Journal note text"
              style={{ flex: '1 1 240px', height: 34, padding: '0 10px', borderRadius: 6, border: '1px solid var(--line)', background: 'var(--bg-elevated)', color: 'var(--text)' }}
            />
            <button type="submit" className="btn btn-primary btn-sm">
              <Plus size={14} /> Save note
            </button>
          </div>
        </form>
      </div>

      {notes.length === 0 ? (
        <div className="info-card" style={{ textAlign: 'center', padding: 28 }}>
          <p style={{ margin: 0, color: 'var(--muted)', fontSize: 13.5 }}>
            No journal notes for this title yet.
          </p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {notes.map((n) => {
            const isSpoiler = Number(n.episode) > Number(currentProgress || 0) && !revealedIds[n.id];
            return (
              <div key={n.id} className="journal-note-card">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <span className="pill pill-mint">
                    {unitLabel} {n.episode}
                  </span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span className="mono" style={{ fontSize: 11, color: 'var(--muted)' }}>
                      {new Date(n.createdAt).toLocaleDateString()}
                    </span>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      aria-label="Delete note"
                      onClick={() => deleteJournalNote(mediaType, itemId, n.id)}
                    >
                      <Trash2 size={13} color="var(--danger)" />
                    </button>
                  </div>
                </div>

                {isSpoiler ? (
                  <button
                    type="button"
                    className="spoiler-shield-btn"
                    onClick={() => setRevealedIds((r) => ({ ...r, [n.id]: true }))}
                  >
                    <Lock size={14} />
                    <span>Spoiler Shield ({unitLabel} {n.episode} &gt; your progress {currentProgress || 0}) — Click to reveal</span>
                    <Eye size={14} />
                  </button>
                ) : (
                  <p style={{ margin: '8px 0 0', fontSize: 14, lineHeight: 1.55, color: 'var(--text)' }}>{n.text}</p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
