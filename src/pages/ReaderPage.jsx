import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ChevronLeft, ChevronRight, Maximize2, Minimize2 } from 'lucide-react';
import { apiJson } from '../lib/api.js';
import { playSfx } from '../lib/audio.js';
import { usePageSeo } from '../lib/usePageSeo.js';

export default function ReaderPage() {
  const { mangaId, chapterId } = useParams();
  usePageSeo({
    title: 'Manga Reading Room | Hekomi',
    description: 'Read official MangaDex chapters in the Hekomi Reading Room.',
    canonicalPath: `/read/${mangaId}/${chapterId}`,
    robots: 'noindex, follow',
  });
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [quality, setQuality] = useState('data');
  const [mode, setMode] = useState('strip'); // strip | single
  const [fitHeight, setFitHeight] = useState(false);
  const [pageIndex, setPageIndex] = useState(0);

  const flipPage = (delta) => {
    setPageIndex((i) => {
      const max = Math.max(0, (data?.pages?.length || 1) - 1);
      const next = Math.max(0, Math.min(max, i + delta));
      if (next !== i) playSfx('page');
      return next;
    });
  };

  useEffect(() => {
    let active = true;
    setData(null);
    setError('');
    setPageIndex(0);
    apiJson(`/api/mangadex/pages/${encodeURIComponent(chapterId)}?quality=${quality}`)
      .then((d) => {
        if (active) setData(d);
      })
      .catch((e) => {
        if (active) setError(e.message || 'Could not load pages for this chapter.');
      });
    return () => {
      active = false;
    };
  }, [chapterId, quality]);

  useEffect(() => {
    if (mode !== 'single' || !data?.pages?.length) return;
    const onKey = (e) => {
      if (e.key === 'ArrowRight') flipPage(1);
      if (e.key === 'ArrowLeft') flipPage(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode, data?.pages?.length]);

  return (
    <div>
      <div className="reader-bar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Link to={`/manga/${mangaId}`} className="btn btn-sm">
            <ArrowLeft size={14} /> Back to series
          </Link>
          <span className="pill pill-mint">Official MangaDex Reader</span>
          {data && (
            <span className="mono" style={{ fontSize: 12, color: 'var(--muted)' }}>
              {mode === 'single' ? `Page ${pageIndex + 1} / ${data.count}` : `${data.count} pages`}
            </span>
          )}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <div className="segmented">
            <button type="button" className={mode === 'strip' ? 'active' : ''} onClick={() => setMode('strip')}>
              Long strip
            </button>
            <button type="button" className={mode === 'single' ? 'active' : ''} onClick={() => setMode('single')}>
              Single page
            </button>
          </div>

          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setQuality((q) => (q === 'data' ? 'saver' : 'data'))}
          >
            {quality === 'data' ? 'Full quality' : 'Data saver'}
          </button>

          <button type="button" className="btn btn-sm" onClick={() => setFitHeight((v) => !v)}>
            {fitHeight ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
            {fitHeight ? 'Fit width' : 'Fit height'}
          </button>
        </div>
      </div>

      {error ? (
        <div className="info-card" style={{ maxWidth: 520, margin: '40px auto', textAlign: 'center' }}>
          <h3>Chapter unavailable</h3>
          <p style={{ color: 'var(--text-2)' }}>{error}</p>
          <Link to={`/manga/${mangaId}`} className="btn btn-primary" style={{ margin: '10px auto 0' }}>
            Return to chapter list
          </Link>
        </div>
      ) : !data ? (
        <div style={{ maxWidth: 760, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="skeleton" style={{ height: 520 }} />
          <div className="skeleton" style={{ height: 520 }} />
        </div>
      ) : mode === 'single' ? (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
          <div className={`reader-pages${fitHeight ? ' fit-height' : ''}`}>
            <img
              src={data.pages[pageIndex]?.url}
              alt={`Page ${pageIndex + 1}`}
              onClick={() => flipPage(1)}
              style={{ cursor: 'pointer' }}
            />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <button type="button" className="btn" disabled={pageIndex <= 0} onClick={() => flipPage(-1)}>
              <ChevronLeft size={16} /> Previous
            </button>
            <span className="mono">
              {pageIndex + 1} / {data.pages.length}
            </span>
            <button
              type="button"
              className="btn btn-primary"
              disabled={pageIndex >= data.pages.length - 1}
              onClick={() => flipPage(1)}
            >
              Next <ChevronRight size={16} />
            </button>
          </div>
        </div>
      ) : (
        <div className={`reader-pages${fitHeight ? ' fit-height' : ''}`}>
          {data.pages.map((p) => (
            <img key={p.index} src={p.url} alt={`Page ${p.index}`} loading="lazy" />
          ))}
        </div>
      )}
    </div>
  );
}
