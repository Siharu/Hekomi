import React, { Suspense, lazy, useEffect, useState } from 'react';
import { Box, Image as ImageIcon, RotateCw, X } from 'lucide-react';
import { SPRITE_GALLERY, VTUBER_OUTFITS } from './sprites.js';
import Live2DStage from './Live2DStage.jsx';

const Hekomi3DStage = lazy(() => import('./Hekomi3DStage.jsx'));

const PREVIEW_MOODS = [
  { id: 'idle', label: 'Idle' },
  { id: 'happy', label: 'Happy' },
  { id: 'pout', label: 'Pout' },
  { id: 'wink', label: 'Wink' },
  { id: 'read', label: 'Read' },
  { id: 'sleep', label: 'Sleep' },
];

const SHADER_MODES = [
  { id: 'textured', label: 'Textured 3D', engine: '3d' },
  { id: 'clay', label: 'Clay', engine: '3d' },
  { id: 'wireframe', label: 'Wireframe', engine: '3d' },
  { id: 'live2d', label: 'Live2D 2.5D', engine: 'live2d' },
];

const CAMERA_ANGLES = [
  { id: 'front', label: 'Front' },
  { id: 'threeq', label: '3/4' },
  { id: 'side', label: 'Side' },
  { id: 'back', label: 'Back' },
];

export default function WardrobeStudio({
  outfit,
  size,
  roam,
  engine,
  shaderMode,
  onSelectOutfit,
  onChangeSize,
  onToggleRoam,
  onChangeEngine,
  onChangeShaderMode,
  onClose,
}) {
  const [tab, setTab] = useState('rig'); // 'rig' | 'gallery'
  const [previewMood, setPreviewMood] = useState('idle');
  const [cameraView, setCameraView] = useState('threeq');
  const [autoSpin, setAutoSpin] = useState(false);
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

  const activeModeId = engine === '3d' ? shaderMode : 'live2d';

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
            <span className="eyebrow">Hekomi-chan · Sculpted 3D &amp; Multi-View Sprite Studio</span>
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
                <Box size={13} style={{ verticalAlign: '-2px', marginRight: 5 }} />
                3D &amp; Live2D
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
                Sprites &amp; Renders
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
              <div className="hekomi-mode-pills" role="group" aria-label="Render mode">
                {SHADER_MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    data-hekomi-mode={m.id}
                    aria-pressed={activeModeId === m.id}
                    className={`hekomi-mini-btn${activeModeId === m.id ? ' active' : ''}`}
                    onClick={() => {
                      if (m.engine === 'live2d') {
                        onChangeEngine('live2d');
                      } else {
                        onChangeEngine('3d');
                        onChangeShaderMode(m.id);
                      }
                    }}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <div
                className="hekomi-stage-preview"
                title={engine === '3d' ? 'Drag to rotate 360° around sculpted 3D Hekomi-chan' : 'Move cursor over Hekomi-chan to test Live2D eye & hair tracking'}
              >
                {engine === '3d' ? (
                  <Suspense fallback={<div className="hekomi-3d-loading">Loading 3D engine…</div>}>
                    <Hekomi3DStage
                      outfit={outfit}
                      mood={previewMood}
                      shaderMode={shaderMode}
                      cameraView={cameraView}
                      autoSpin={autoSpin}
                      interactivePreview
                      onFallback={() => onChangeEngine('live2d')}
                    />
                  </Suspense>
                ) : (
                  <Live2DStage outfit={outfit} mood={previewMood} interactivePreview />
                )}
              </div>

              {engine === '3d' && (
                <div className="hekomi-angle-row" role="group" aria-label="Camera angle">
                  {CAMERA_ANGLES.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      data-hekomi-angle={a.id}
                      className={`hekomi-mini-btn${cameraView === a.id && !autoSpin ? ' active' : ''}`}
                      onClick={() => {
                        setAutoSpin(false);
                        setCameraView(a.id);
                      }}
                    >
                      {a.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    className={`hekomi-mini-btn${autoSpin ? ' active' : ''}`}
                    aria-label="Toggle auto spin"
                    onClick={() => setAutoSpin((s) => !s)}
                  >
                    <RotateCw size={11} style={{ verticalAlign: '-1px' }} /> Spin
                  </button>
                </div>
              )}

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
            </div>

            <div className="hekomi-studio-picker">
              <div>
                <div className="hekomi-part-label">Outfits &amp; Anatomy Base (6)</div>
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
