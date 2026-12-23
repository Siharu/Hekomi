import React, { useEffect, useState } from 'react';
import { RotateCw, X } from 'lucide-react';
import { VTUBER_OUTFITS, resolveSpriteSrc } from './sprites.js';
import Hekomi3DStage from './Hekomi3DStage.jsx';

const PREVIEW_MOODS = [
  { id: 'idle', label: 'Idle' },
  { id: 'happy', label: 'Happy' },
  { id: 'pout', label: 'Pout' },
  { id: 'read', label: 'Reading' },
  { id: 'sleep', label: 'Nap' },
];

const VIEW_ANGLES = [
  { label: 'Front', yaw: 0 },
  { label: '3/4', yaw: 0.62 },
  { label: 'Side', yaw: 1.52 },
  { label: 'Back', yaw: Math.PI },
];

export default function WardrobeStudio({
  outfit,
  size,
  roam,
  renderMode,
  onSelectOutfit,
  onChangeSize,
  onToggleRoam,
  onChangeRenderMode,
  onClose,
}) {
  const [previewMood, setPreviewMood] = useState('idle');
  const [yawOffset, setYawOffset] = useState(0);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const previewSrc = resolveSpriteSrc(outfit, previewMood);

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
            <span className="eyebrow">Hekomi-chan / 3D Blender &amp; 2D Texture Wardrobe</span>
            <h2 id="hekomiStudioTitle">Customize Hekomi-chan</h2>
          </div>
          <button type="button" className="btn btn-icon btn-sm" aria-label="Close studio" onClick={onClose}>
            <X size={16} />
          </button>
        </header>

        <div className="hekomi-studio-body">
          <div className="hekomi-studio-stage">
            <div className="hekomi-stage-preview">
              {renderMode === '3d' ? (
                <Hekomi3DStage
                  outfit={outfit}
                  mood={previewMood}
                  turntable
                  yawOffset={yawOffset}
                />
              ) : (
                <img src={previewSrc} alt="Hekomi-chan 2D VTuber preview" />
              )}
            </div>

            {renderMode === '3d' && (
              <div className="hekomi-angle-row" role="group" aria-label="3D camera angle">
                <span className="mono" style={{ fontSize: 10, color: 'var(--muted)', display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                  <RotateCw size={10} /> 360°
                </span>
                {VIEW_ANGLES.map((a) => (
                  <button
                    key={a.label}
                    type="button"
                    className={`hekomi-mini-btn${Math.abs(yawOffset - a.yaw) < 0.05 ? ' active' : ''}`}
                    onClick={() => setYawOffset(a.yaw)}
                  >
                    {a.label}
                  </button>
                ))}
              </div>
            )}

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
              <div className="hekomi-part-label">Render Engine</div>
              <div className="segmented" role="group" aria-label="Character render engine">
                <button
                  type="button"
                  data-hekomi-mode="3d"
                  className={renderMode === '3d' ? 'active' : ''}
                  onClick={() => onChangeRenderMode('3d')}
                >
                  3D Blender Model
                </button>
                <button
                  type="button"
                  data-hekomi-mode="2d"
                  className={renderMode === '2d' ? 'active' : ''}
                  onClick={() => onChangeRenderMode('2d')}
                >
                  2D Illustrated Sprite
                </button>
              </div>
            </div>

            <div>
              <div className="hekomi-part-label">Outfits &amp; Wrapped 2D Textures</div>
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
