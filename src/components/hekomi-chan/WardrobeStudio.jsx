import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { VTUBER_OUTFITS } from './sprites.js';
import Live2DStage from './Live2DStage.jsx';

const PREVIEW_MOODS = [
  { id: 'idle', label: 'Idle' },
  { id: 'happy', label: 'Happy' },
  { id: 'pout', label: 'Pout' },
  { id: 'read', label: 'Reading' },
  { id: 'sleep', label: 'Nap' },
];

export default function WardrobeStudio({
  outfit,
  size,
  roam,
  onSelectOutfit,
  onChangeSize,
  onToggleRoam,
  onClose,
}) {
  const [previewMood, setPreviewMood] = useState('idle');

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="hekomi-studio-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        className="hekomi-studio"
        role="dialog"
        aria-modal="true"
        aria-labelledby="hekomiStudioTitle"
      >
        <header className="hekomi-studio-head">
          <div>
            <span className="eyebrow">Hekomi-chan · Live2D VTuber Wardrobe</span>
            <h2 id="hekomiStudioTitle">Customize Hekomi-chan</h2>
          </div>
          <button type="button" className="btn btn-icon btn-sm" aria-label="Close studio" onClick={onClose}>
            <X size={16} />
          </button>
        </header>

        <div className="hekomi-studio-body">
          <div className="hekomi-studio-stage">
            <div className="hekomi-stage-preview" title="Move cursor over Hekomi-chan to test Live2D eye & hair tracking">
              <Live2DStage outfit={outfit} mood={previewMood} interactivePreview />
            </div>

            <div className="hekomi-pose-row" role="group" aria-label="Preview expression">
              {PREVIEW_MOODS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className={`hekomi-mini-btn${previewMood === m.id ? ' active' : ''}`}
                  onClick={() => setPreviewMood(m.id)}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div className="hekomi-studio-picker">
            <div>
              <div className="hekomi-part-label">Outfits</div>
              <div className="hekomi-outfit-grid">
                {VTUBER_OUTFITS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    data-hekomi-outfit={preset.id}
                    aria-pressed={outfit === preset.id}
                    className={`hekomi-outfit-card${outfit === preset.id ? ' is-selected' : ''}`}
                    onClick={() => {
                      setPreviewMood('idle');
                      onSelectOutfit(preset);
                    }}
                  >
                    <span className="hekomi-outfit-thumb">
                      <img src={preset.src} alt="" />
                    </span>
                    <span>
                      <strong style={{ display: 'block', fontSize: 13 }}>{preset.name}</strong>
                      <small style={{ display: 'block', fontSize: 11, color: 'var(--muted)' }}>{preset.detail}</small>
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }}>
              <div>
                <div className="hekomi-part-label">Companion Size</div>
                <div className="segmented" role="group" aria-label="Companion size">
                  {[
                    { id: 'compact', label: 'S' },
                    { id: 'standard', label: 'M' },
                    { id: 'large', label: 'L' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      className={size === opt.id ? 'active' : ''}
                      onClick={() => onChangeSize(opt.id)}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="hekomi-part-label">Movement</div>
                <div className="segmented" role="group" aria-label="Movement mode">
                  <button type="button" className={roam ? 'active' : ''} onClick={() => onToggleRoam(true)}>
                    Roam
                  </button>
                  <button type="button" className={!roam ? 'active' : ''} onClick={() => onToggleRoam(false)}>
                    Docked
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
