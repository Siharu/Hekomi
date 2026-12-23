import React, { useEffect, useRef, useState } from 'react';
import { RotateCcw, Shuffle, X } from 'lucide-react';
import { DEFAULT_LOOK, EYE_COLORS, HAIR_COLORS, PRESETS, SKIN_TONES } from './palettes.js';
import { HAIR_STYLES } from './parts/hair.js';
import { EYE_STYLES } from './parts/eyes.js';
import { OUTFITS } from './parts/outfits.js';
import { ACCESSORIES } from './parts/accessories.js';
import { PIXEL_H, PIXEL_W, renderHekomiPixel } from './renderer.js';

const TABS = [
  { id: 'presets', label: 'Presets' },
  { id: 'hair', label: 'Hair' },
  { id: 'eyes', label: 'Eyes' },
  { id: 'outfit', label: 'Outfit' },
  { id: 'extras', label: 'Extras' },
];

const PREVIEW_POSES = [
  { id: 'idle', label: 'Idle' },
  { id: 'happy', label: 'Happy' },
  { id: 'walk', label: 'Walk' },
  { id: 'read', label: 'Read' },
  { id: 'eat', label: 'Snack' },
  { id: 'pout', label: 'Pout' },
];

function pickRandom(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

export default function WardrobeStudio({ look, onChangeLook, onSelectPreset, onClose }) {
  const [tab, setTab] = useState('presets');
  const [direction, setDirection] = useState('south');
  const [pose, setPose] = useState('idle');
  const previewRef = useRef(null);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // Live animated pixel preview loop
  useEffect(() => {
    const canvas = previewRef.current;
    if (!canvas) return;
    canvas.width = PIXEL_W;
    canvas.height = PIXEL_H;
    const ctx = canvas.getContext('2d', { alpha: true });
    let raf = 0;

    const render = (now) => {
      const walkFrame = Math.floor(now / 190) % 4;
      const ahogeFrame = Math.floor(now / 360) % 4;
      const blink = Math.floor(now / 2800) % 1 === 0 && (now % 2800) < 120;
      const bob = pose === 'walk' ? (walkFrame % 2 === 1 ? -1 : 0) : Math.sin(now / 700) > 0.4 ? -1 : 0;

      renderHekomiPixel(ctx, look, {
        direction,
        expression:
          pose === 'happy'
            ? 'happy'
            : pose === 'pout'
              ? 'annoyed'
              : pose === 'eat'
                ? 'eating'
                : 'normal',
        blink: pose === 'idle' && blink,
        walking: pose === 'walk',
        walkFrame,
        eating: pose === 'eat',
        reading: pose === 'read',
        ahogeFrame,
        bob,
        emote: pose === 'happy' ? 'heart' : pose === 'pout' ? 'anger' : null,
        emoteProgress: ((now % 1400) / 1400),
        time: now,
      });
      raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [look, direction, pose]);

  const randomize = () => {
    onChangeLook({
      hair: pickRandom(HAIR_STYLES).id,
      hairColor: pickRandom(Object.keys(HAIR_COLORS)),
      eyeStyle: pickRandom(EYE_STYLES).id,
      eyeColor: pickRandom(Object.keys(EYE_COLORS)),
      skin: pickRandom(Object.keys(SKIN_TONES)),
      outfit: pickRandom(OUTFITS).id,
      accessory: pickRandom(ACCESSORIES).id,
    });
  };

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
            <span className="eyebrow">Hekomi-chan / Modular Pixel Studio</span>
            <h2 id="hekomiStudioTitle">Customize Hekomi-chan</h2>
          </div>
          <button type="button" className="btn btn-icon btn-sm" aria-label="Close studio" onClick={onClose}>
            <X size={16} />
          </button>
        </header>

        <div className="hekomi-studio-body">
          {/* Live enlarged pixel stage */}
          <div className="hekomi-studio-stage">
            <div className="hekomi-stage-canvas-box">
              <canvas
                ref={previewRef}
                className={`hekomi-stage-canvas${direction === 'west' ? ' flip' : ''}`}
                aria-label="Live Hekomi-chan pixel preview"
              />
            </div>

            <div className="hekomi-stage-controls">
              <div className="segmented" role="group" aria-label="Preview view angle">
                {[
                  { id: 'south', label: 'Front' },
                  { id: 'east', label: 'Side' },
                  { id: 'north', label: 'Back' },
                ].map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    className={direction === d.id ? 'active' : ''}
                    onClick={() => setDirection(d.id)}
                  >
                    {d.label}
                  </button>
                ))}
              </div>

              <div className="hekomi-pose-row">
                {PREVIEW_POSES.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className={`hekomi-mini-btn${pose === p.id ? ' active' : ''}`}
                    onClick={() => setPose(p.id)}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <div style={{ display: 'flex', gap: 6, width: '100%' }}>
                <button type="button" className="btn btn-sm" style={{ flex: 1 }} onClick={randomize}>
                  <Shuffle size={13} /> Randomize
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => onChangeLook({ ...DEFAULT_LOOK })}
                  title="Reset to Classic Hekomi"
                >
                  <RotateCcw size={13} /> Reset
                </button>
              </div>
            </div>
          </div>

          {/* Modular Part Picker */}
          <div className="hekomi-studio-picker">
            <div className="segmented" role="tablist" aria-label="Customization category" style={{ width: '100%' }}>
              {TABS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={tab === t.id}
                  className={tab === t.id ? 'active' : ''}
                  style={{ flex: 1, padding: '7px 6px' }}
                  onClick={() => setTab(t.id)}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="hekomi-picker-scroll">
              {tab === 'presets' && (
                <div className="hekomi-opt-grid">
                  {PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      data-hekomi-preset={preset.id}
                      className={`hekomi-opt-card${look.outfit === preset.look.outfit && look.hair === preset.look.hair ? ' is-selected' : ''}`}
                      onClick={() => onSelectPreset(preset)}
                    >
                      <strong>{preset.name}</strong>
                      <small>{preset.detail}</small>
                    </button>
                  ))}
                </div>
              )}

              {tab === 'hair' && (
                <>
                  <div className="hekomi-part-label">Hair Color</div>
                  <div className="hekomi-swatch-row">
                    {Object.values(HAIR_COLORS).map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        className={`hekomi-color-chip${look.hairColor === c.id ? ' is-selected' : ''}`}
                        onClick={() => onChangeLook({ ...look, hairColor: c.id })}
                        title={c.name}
                      >
                        <span style={{ background: c.swatch }} />
                        {c.name}
                      </button>
                    ))}
                  </div>
                  <div className="hekomi-part-label">Hairstyle</div>
                  <div className="hekomi-opt-grid">
                    {HAIR_STYLES.map((h) => (
                      <button
                        key={h.id}
                        type="button"
                        data-hekomi-hair={h.id}
                        className={`hekomi-opt-card${look.hair === h.id ? ' is-selected' : ''}`}
                        onClick={() => onChangeLook({ ...look, hair: h.id })}
                      >
                        <strong>{h.name}</strong>
                        <small>{h.detail}</small>
                      </button>
                    ))}
                  </div>
                </>
              )}

              {tab === 'eyes' && (
                <>
                  <div className="hekomi-part-label">Eye Color</div>
                  <div className="hekomi-swatch-row">
                    {Object.values(EYE_COLORS).map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        className={`hekomi-color-chip${look.eyeColor === c.id ? ' is-selected' : ''}`}
                        onClick={() => onChangeLook({ ...look, eyeColor: c.id })}
                        title={c.name}
                      >
                        <span style={{ background: c.swatch }} />
                        {c.name}
                      </button>
                    ))}
                  </div>
                  <div className="hekomi-part-label">Eye Style</div>
                  <div className="hekomi-opt-grid">
                    {EYE_STYLES.map((e) => (
                      <button
                        key={e.id}
                        type="button"
                        data-hekomi-eyes={e.id}
                        className={`hekomi-opt-card${look.eyeStyle === e.id ? ' is-selected' : ''}`}
                        onClick={() => onChangeLook({ ...look, eyeStyle: e.id })}
                      >
                        <strong>{e.name}</strong>
                        <small>{e.detail}</small>
                      </button>
                    ))}
                  </div>
                </>
              )}

              {tab === 'outfit' && (
                <div className="hekomi-opt-grid">
                  {OUTFITS.map((o) => (
                    <button
                      key={o.id}
                      type="button"
                      data-hekomi-outfit={o.id}
                      className={`hekomi-opt-card${look.outfit === o.id ? ' is-selected' : ''}`}
                      onClick={() => onChangeLook({ ...look, outfit: o.id })}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                        <span className="hekomi-outfit-dot" style={{ background: o.swatch }} />
                        <div>
                          <strong>{o.name}</strong>
                          <small>{o.detail}</small>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {tab === 'extras' && (
                <>
                  <div className="hekomi-part-label">Accessory</div>
                  <div className="hekomi-opt-grid">
                    {ACCESSORIES.map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        data-hekomi-accessory={a.id}
                        className={`hekomi-opt-card${look.accessory === a.id ? ' is-selected' : ''}`}
                        onClick={() => onChangeLook({ ...look, accessory: a.id })}
                      >
                        <strong>{a.name}</strong>
                        <small>{a.detail}</small>
                      </button>
                    ))}
                  </div>
                  <div className="hekomi-part-label">Skin Tone</div>
                  <div className="hekomi-swatch-row">
                    {Object.values(SKIN_TONES).map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        className={`hekomi-color-chip${look.skin === s.id ? ' is-selected' : ''}`}
                        onClick={() => onChangeLook({ ...look, skin: s.id })}
                      >
                        <span style={{ background: s.swatch }} />
                        {s.name}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
