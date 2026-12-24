import React, { useEffect, useState } from 'react';
import { Image as ImageIcon, Layers, RotateCcw, Wind, X } from 'lucide-react';
import { SPRITE_GALLERY, VTUBER_OUTFITS } from './sprites.js';
import Live2DStage from './Live2DStage.jsx';

const PREVIEW_MOODS = [
  { id: 'idle', label: 'Idle' },
  { id: 'walk', label: 'Walk' },
  { id: 'happy', label: 'Happy' },
  { id: 'pout', label: 'Pout' },
  { id: 'wink', label: 'Wink' },
  { id: 'read', label: 'Read' },
  { id: 'sleep', label: 'Sleep' },
];

const RIG_MODES = [
  { id: 'normal', label: 'Live2D Rig' },
  { id: 'wireframe', label: 'Mesh Wireframe' },
  { id: 'layers', label: 'Layer Depth' },
];

export default function WardrobeStudio({
  outfit,
  size,
  roam,
  rigMode,
  onSelectOutfit,
  onChangeSize,
  onToggleRoam,
  onChangeRigMode,
  onClose,
}) {
  const [tab, setTab] = useState('rig'); // 'rig' | 'gallery'
  const [previewMood, setPreviewMood] = useState('idle');
  const [manualActive, setManualActive] = useState(false);
  const [manual, setManual] = useState({ headX: 0, headY: 0, blink: 0, mouthOpen: 0 });
  const [impulseNonce, setImpulseNonce] = useState(0);
  const [lightbox, setLightbox] = useState(null);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        if (lightbox) setLightbox(null);
        else onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, lightbox]);

  const setParam = (key, val) => {
    setManualActive(true);
    setManual((prev) => ({ ...prev, [key]: val }));
  };

  const resetParams = () => {
    setManualActive(false);
    setManual({ headX: 0, headY: 0, blink: 0, mouthOpen: 0 });
  };

  return (
    <div
      className="hekomi-studio-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        className="hekomi-studio hekomi-studio-wide"
        role="dialog"
        aria-modal="true"
        aria-labelledby="hekomiStudioTitle"
      >
        <header className="hekomi-studio-head">
          <div>
            <span className="eyebrow">Hekomi-chan · Multi-Layer Live2D VTuber Studio</span>
            <h2 id="hekomiStudioTitle">Customize Hekomi-chan</h2>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className="segmented" role="tablist" aria-label="Studio section">
              <button
                type="button"
                role="tab"
                data-studio-tab="rig"
                aria-selected={tab === 'rig'}
                className={tab === 'rig' ? 'active' : ''}
                onClick={() => setTab('rig')}
              >
                <Layers size={13} style={{ verticalAlign: '-2px', marginRight: 5 }} />
                Live2D Rig
              </button>
              <button
                type="button"
                role="tab"
                data-studio-tab="gallery"
                aria-selected={tab === 'gallery'}
                className={tab === 'gallery' ? 'active' : ''}
                onClick={() => setTab('gallery')}
              >
                <ImageIcon size={13} style={{ verticalAlign: '-2px', marginRight: 5 }} />
                Sprites &amp; Parts
              </button>
            </div>
            <button type="button" className="btn btn-icon btn-sm" aria-label="Close studio" onClick={onClose}>
              <X size={16} />
            </button>
          </div>
        </header>

        {tab === 'rig' ? (
          <div className="hekomi-studio-body">
            <div className="hekomi-studio-stage">
              <div className="hekomi-mode-pills hekomi-mode-pills-3" role="group" aria-label="Live2D inspector mode">
                {RIG_MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    data-hekomi-mode={m.id}
                    aria-pressed={rigMode === m.id}
                    className={`hekomi-mini-btn${rigMode === m.id ? ' active' : ''}`}
                    onClick={() => onChangeRigMode(m.id)}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <div
                className="hekomi-stage-preview"
                title="Move cursor over Hekomi-chan to test Live2D eye tracking, 2.5D head parallax & flowing hair physics"
              >
                <Live2DStage
                  outfit={outfit}
                  mood={previewMood === 'walk' ? 'idle' : previewMood}
                  walking={previewMood === 'walk'}
                  rigMode={rigMode}
                  speaking={manualActive && manual.mouthOpen > 0.25}
                  paramsOverride={manualActive ? manual : null}
                  impulseNonce={impulseNonce}
                  interactivePreview={!manualActive}
                />
              </div>

              <div className="hekomi-pose-row" role="group" aria-label="Preview expression">
                {PREVIEW_MOODS.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    data-hekomi-mood={m.id}
                    className={`hekomi-mini-btn${previewMood === m.id ? ' active' : ''}`}
                    onClick={() => setPreviewMood(m.id)}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <div className="hekomi-param-panel" aria-label="Live2D parameter sliders">
                <div className="hekomi-param-head">
                  <span>{manualActive ? 'Manual Parameters' : 'Auto Tracking + Blink'}</span>
                  <div style={{ display: 'flex', gap: 5 }}>
                    <button
                      type="button"
                      data-hekomi-whip="true"
                      className="hekomi-mini-btn"
                      onClick={() => setImpulseNonce((n) => n + 1)}
                      title="Send a travelling-wave spring impulse through her hair"
                    >
                      <Wind size={11} style={{ verticalAlign: '-1px', marginRight: 3 }} />
                      Whip Hair
                    </button>
                    <button
                      type="button"
                      className="hekomi-mini-btn"
                      onClick={resetParams}
                      title="Return to automatic cursor tracking and blinking"
                    >
                      <RotateCcw size={11} style={{ verticalAlign: '-1px', marginRight: 3 }} />
                      Auto
                    </button>
                  </div>
                </div>

                <label className="hekomi-slider-row">
                  <span>Head X</span>
                  <input
                    type="range"
                    min="-1"
                    max="1"
                    step="0.05"
                    data-hekomi-param="headX"
                    aria-label="Head X turn"
                    value={manual.headX}
                    onChange={(e) => setParam('headX', Number(e.target.value))}
                  />
                </label>
                <label className="hekomi-slider-row">
                  <span>Head Y</span>
                  <input
                    type="range"
                    min="-1"
                    max="1"
                    step="0.05"
                    data-hekomi-param="headY"
                    aria-label="Head Y tilt"
                    value={manual.headY}
                    onChange={(e) => setParam('headY', Number(e.target.value))}
                  />
                </label>
                <label className="hekomi-slider-row">
                  <span>Blink</span>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    data-hekomi-param="blink"
                    aria-label="Eyelid blink"
                    value={manual.blink}
                    onChange={(e) => setParam('blink', Number(e.target.value))}
                  />
                </label>
                <label className="hekomi-slider-row">
                  <span>Mouth</span>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    data-hekomi-param="mouthOpen"
                    aria-label="Mouth open lip-sync"
                    value={manual.mouthOpen}
                    onChange={(e) => setParam('mouthOpen', Number(e.target.value))}
                  />
                </label>
              </div>
            </div>

            <div className="hekomi-studio-picker">
              <div>
                <div className="hekomi-part-label">Live2D Outfits (5)</div>
                <div className="hekomi-outfit-grid">
                  {VTUBER_OUTFITS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      data-hekomi-outfit={preset.id}
                      aria-pressed={outfit === preset.id}
                      className={`hekomi-outfit-card${outfit === preset.id ? ' is-selected' : ''}`}
                      onClick={() => {
                        if (preset.id === 'pajama' && previewMood === 'idle') {
                          setPreviewMood('sleep');
                        } else if (preset.id !== 'pajama' && previewMood === 'sleep') {
                          setPreviewMood('idle');
                        }
                        onSelectOutfit(preset);
                      }}
                    >
                      <span className="hekomi-outfit-thumb">
                        <img src={preset.thumb || preset.src} alt="" loading="lazy" />
                      </span>
                      <span>
                        <strong style={{ display: 'block', fontSize: 13 }}>{preset.name}</strong>
                        <small style={{ display: 'block', fontSize: 11, color: 'var(--muted)' }}>{preset.detail}</small>
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="hekomi-rig-notes">
                <div className="hekomi-part-label">Rig Architecture</div>
                <p style={{ margin: 0, fontSize: 12, color: 'var(--text-2)', lineHeight: 1.55 }}>
                  21 amodal separated WebP layers rendered in painter&apos;s order with spherical 2.5D head-turn parallax,
                  binocular iris tracking &amp; micro-saccades, asymmetric auto-blinking, live mouth lip-sync, and a
                  4-node cascading S-wave hair physics chain.
                </p>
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
        ) : (
          <div className="hekomi-gallery-body">
            {SPRITE_GALLERY.map((section) => (
              <div key={section.category} className="hekomi-gallery-section">
                <div className="hekomi-part-label">{section.category}</div>
                <div className="hekomi-gallery-grid">
                  {section.items.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className="hekomi-gallery-card"
                      onClick={() => setLightbox(item)}
                    >
                      <img src={item.src} alt={item.title} loading="lazy" />
                      <div className="hekomi-gallery-meta">
                        <strong>{item.title}</strong>
                        <span>{item.desc}</span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {lightbox && (
        <div className="hekomi-lightbox" onClick={() => setLightbox(null)} role="dialog" aria-label={lightbox.title}>
          <div className="hekomi-lightbox-inner" onClick={(e) => e.stopPropagation()}>
            <div className="hekomi-lightbox-head">
              <div>
                <strong>{lightbox.title}</strong>
                <span style={{ display: 'block', fontSize: 12, color: 'var(--muted)' }}>{lightbox.desc}</span>
              </div>
              <button type="button" className="btn btn-icon btn-sm" aria-label="Close preview" onClick={() => setLightbox(null)}>
                <X size={16} />
              </button>
            </div>
            <img src={lightbox.src} alt={lightbox.title} />
          </div>
        </div>
      )}
    </div>
  );
}
