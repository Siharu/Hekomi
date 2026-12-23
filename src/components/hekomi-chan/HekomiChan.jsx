import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { BookOpen, EyeOff, Shirt, Sparkles } from 'lucide-react';
import { apiJson } from '../../lib/api.js';
import { DEFAULT_LOOK, PRESETS } from './palettes.js';
import { PIXEL_H, PIXEL_W, renderHekomiPixel } from './renderer.js';
import WardrobeStudio from './WardrobeStudio.jsx';
import './hekomi-chan.css';

const LOOK_KEY = 'hekomi_modular_look_v1';
const HIDDEN_KEY = 'hekomi_hidden_v2';

function pick(list) {
  return list[Math.floor(Math.random() * list.length)];
}

function loadLook() {
  try {
    const raw = JSON.parse(localStorage.getItem(LOOK_KEY) || 'null');
    if (raw && typeof raw === 'object') return { ...DEFAULT_LOOK, ...raw };
  } catch {}
  return { ...DEFAULT_LOOK };
}

function getTimeGreeting() {
  const h = new Date().getHours();
  if (h >= 0 && h < 5) return 'Still up after hours? Just one more episode~';
  if (h < 12) return 'Ohayou! Checking what aired today?';
  if (h < 18) return 'Afternoon break! Try customizing my look in the studio.';
  return 'Evening! Good time to browse this season or next season.';
}

function getPageLines(pathname) {
  if (pathname.startsWith('/discover')) {
    return [
      '2,700+ anime right in our own snapshot!',
      'Try switching between Past, Current, and Future seasons~',
      'Let’s find an underrated gem.',
    ];
  }
  if (pathname.startsWith('/calendar')) {
    return [
      'Weekly JST broadcast grid is ready.',
      'Anything from your shelf airing today?',
    ];
  }
  if (pathname.startsWith('/library') || pathname.startsWith('/anime') || pathname.startsWith('/manga')) {
    return [
      'Your shelf has great taste!',
      'Hover over my hair for headpats, or drag me around~',
    ];
  }
  return [
    getTimeGreeting(),
    'Click the shirt icon to mix & match my hair, eyes, and outfit!',
    'Hover my hair for headpats, or pick me up~',
  ];
}

export default function HekomiChan() {
  const location = useLocation();
  const rootRef = useRef(null);
  const canvasRef = useRef(null);
  const isReadingRoom = location.pathname.startsWith('/read/');

  const [hidden, setHidden] = useState(() => {
    try {
      return localStorage.getItem(HIDDEN_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [look, setLook] = useState(loadLook);
  const [studioOpen, setStudioOpen] = useState(false);
  const [speech, setSpeech] = useState({ visible: false, text: '', rec: null, kicker: 'HEKOMI-CHAN' });
  const [stageClass, setStageClass] = useState({ sleeping: false, dragging: false, faceLeft: false });

  const brainRef = useRef({
    x: 0,
    y: 0,
    target: null,
    state: 'idle', // idle | walk | greet | annoyed | headpat | drag | dizzy | eat | read | sleep | recommend
    direction: 'south',
    expression: 'normal',
    look: loadLook(),
    walkPhase: 0,
    stateUntil: 0,
    nextBlink: 0,
    blinkUntil: 0,
    gazeX: 0,
    gazeY: 0,
    targetGazeX: 0,
    targetGazeY: 0,
    ahogeFrame: 0,
    hairSway: 0,
    hopY: 0,
    hopVel: 0,
    emote: null,
    emoteStart: 0,
    emoteDur: 1200,
    pokeTimestamps: [],
    headpatMs: 0,
    lastHeadpatSpeech: 0,
    speechUntil: 0,
    dragging: false,
    dragOffsetX: 0,
    dragOffsetY: 0,
    dragMoved: false,
    airingPool: [],
    pathname: '/',
  });

  useEffect(() => {
    brainRef.current.look = look;
    try {
      localStorage.setItem(LOOK_KEY, JSON.stringify(look));
    } catch {}
  }, [look]);

  useEffect(() => {
    brainRef.current.pathname = location.pathname;
  }, [location.pathname]);

  useEffect(() => {
    try {
      localStorage.setItem(HIDDEN_KEY, hidden ? '1' : '0');
    } catch {}
  }, [hidden]);

  const say = (text, { duration = 5400, rec = null, kicker = 'HEKOMI-CHAN' } = {}) => {
    brainRef.current.speechUntil = performance.now() + duration;
    setSpeech({ visible: true, text, rec, kicker });
  };

  const triggerEmote = (type) => {
    brainRef.current.emote = type;
    brainRef.current.emoteStart = performance.now();
  };

  const recommendAnime = async () => {
    const b = brainRef.current;
    b.state = 'recommend';
    b.expression = 'starry';
    b.direction = 'south';
    b.stateUntil = performance.now() + 9000;
    b.hopVel = -115;
    triggerEmote('sparkle');
    say('Checking Hekomi’s catalog for a pick…', { duration: 4000, kicker: 'PICKING' });

    try {
      if (!b.airingPool.length) {
        const home = await apiJson('/api/home');
        b.airingPool = [...(home.trendingAnime || []), ...(home.seasonalAnime || [])];
      }
      if (b.airingPool.length) {
        const chosen = pick(b.airingPool);
        say(`Have you watched "${chosen.title}"?`, {
          duration: 8500,
          kicker: 'RECOMMENDATION',
          rec: { title: `Open ${chosen.title} ↗`, href: `/anime/${chosen.id}-${chosen.slug}` },
        });
        return;
      }
    } catch {}
    say('Check the Discover page — thousands of titles are indexed locally!', { duration: 6000 });
  };

  const startReadingManga = () => {
    const b = brainRef.current;
    b.state = 'read';
    b.expression = 'normal';
    b.direction = 'south';
    b.stateUntil = performance.now() + 8000;
    setStageClass((s) => ({ ...s, sleeping: false, faceLeft: false }));
    triggerEmote('note');
    say(pick(['Shh… getting to the best chapter!', 'Just one more volume~', 'Ooh, plot twist!']), {
      duration: 5000,
      kicker: 'READING',
    });
  };

  useEffect(() => {
    if (hidden || isReadingRoom) return;
    const canvas = canvasRef.current;
    const root = rootRef.current;
    if (!canvas || !root) return;

    canvas.width = PIXEL_W;
    canvas.height = PIXEL_H;
    const ctx = canvas.getContext('2d', { alpha: true });
    ctx.imageSmoothingEnabled = false;

    const b = brainRef.current;
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const getBounds = () => {
      const mobile = window.innerWidth <= 760;
      const w = mobile ? 128 : 156;
      const h = mobile ? 162 : 196;
      const bottomPad = mobile ? 66 : 12;
      return {
        mobile,
        minX: 10,
        maxX: Math.max(10, window.innerWidth - w - 10),
        minY: 66,
        maxY: Math.max(66, window.innerHeight - h - bottomPad),
      };
    };

    const applyPos = () => {
      const bounds = getBounds();
      b.x = Math.max(bounds.minX, Math.min(bounds.maxX, b.x));
      b.y = Math.max(bounds.minY, Math.min(bounds.maxY, b.y));
      root.style.transform = `translate3d(${Math.round(b.x)}px, ${Math.round(b.y)}px, 0)`;
      root.classList.toggle('bubble-right', b.x < 170);
    };

    const init = getBounds();
    b.x = init.maxX - (init.mobile ? 2 : 16);
    b.y = init.maxY;
    b.state = 'idle';
    b.expression = 'normal';
    b.direction = 'south';
    b.nextBlink = performance.now() + 2400;
    b.stateUntil = performance.now() + 5800;
    applyPos();

    say(getTimeGreeting(), { duration: 5200, kicker: 'HEKOMI-CHAN' });

    const onPointerMove = (e) => {
      const rect = canvas.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.36;
      const dx = e.clientX - cx;
      const dy = e.clientY - cy;
      const dist = Math.hypot(dx, dy) || 1;
      const flip = b.direction === 'west' ? -1 : 1;
      b.targetGazeX = (dx / dist) * flip;
      b.targetGazeY = dy / dist;

      if (b.dragging) {
        b.dragMoved = true;
        b.x = e.clientX - b.dragOffsetX;
        b.y = e.clientY - b.dragOffsetY;
        applyPos();
        return;
      }

      // Head-pat zone (upper hair crown)
      const inCrown =
        e.clientX >= rect.left + rect.width * 0.22 &&
        e.clientX <= rect.right - rect.width * 0.22 &&
        e.clientY >= rect.top + rect.height * 0.1 &&
        e.clientY <= rect.top + rect.height * 0.34;
      if (inCrown && !b.dragging && b.state !== 'sleep' && b.state !== 'walk') {
        b.headpatMs += 26;
        if (b.headpatMs > 180) {
          b.state = 'headpat';
          b.expression = 'headpat';
          b.direction = 'south';
          b.stateUntil = performance.now() + 1200;
          if (performance.now() - b.lastHeadpatSpeech > 4500) {
            b.lastHeadpatSpeech = performance.now();
            triggerEmote('heart');
            say(pick(['Ehehe~ headpats!', 'Nyaa~ careful with my ahoge!', 'That feels nice~ ♡']), {
              duration: 3800,
              kicker: 'HEADPAT ♡',
            });
          }
        }
      } else {
        b.headpatMs = Math.max(0, b.headpatMs - 10);
      }
    };

    const onPointerUp = () => {
      if (!b.dragging) return;
      b.dragging = false;
      setStageClass((s) => ({ ...s, dragging: false }));
      if (b.dragMoved) {
        b.state = 'dizzy';
        b.expression = 'dizzy';
        b.direction = 'south';
        b.hopVel = -80;
        b.stateUntil = performance.now() + 2000;
        triggerEmote('sweat');
        say(pick(['Whoa—! Everything is spinning…', 'Give me a warning before lifting me!', 'Safe pixel landing!']), {
          duration: 4200,
          kicker: 'DIZZY',
        });
      }
    };

    const onResize = () => applyPos();
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('resize', onResize, { passive: true });

    // Clean API on window.hekomiChan for testing & scripting
    window.hekomiChan = {
      get look() { return b.look; },
      get outfit() { return b.look.outfit; },
      get state() { return b.state; },
      get direction() { return b.direction; },
      setLook: (patch) => {
        setLook((prev) => {
          const next = { ...prev, ...patch };
          b.look = next;
          return next;
        });
      },
      setOutfit: (outfit) => window.hekomiChan.setLook({ outfit }),
      setDirection: (dir) => {
        if (['north', 'south', 'east', 'west'].includes(dir)) {
          b.direction = dir;
          setStageClass((s) => ({ ...s, faceLeft: dir === 'west' }));
        }
      },
      say: (txt) => say(txt, { duration: 6000 }),
      nap: () => {
        b.state = 'sleep';
        b.expression = 'sleepy';
        b.direction = 'south';
        b.stateUntil = performance.now() + 14000;
        setStageClass((s) => ({ ...s, sleeping: true, faceLeft: false }));
        say('Zzz… wake me for the next episode…', { duration: 6000, kicker: 'NAPPING' });
      },
      snack: () => {
        b.state = 'eat';
        b.expression = 'eating';
        b.direction = 'south';
        b.stateUntil = performance.now() + 5500;
        setStageClass((s) => ({ ...s, sleeping: false, faceLeft: false }));
        triggerEmote('note');
        say('Onigiri break! Want a bite?', { duration: 5000, kicker: 'SNACKING' });
      },
      read: startReadingManga,
      recommend: recommendAnime,
      openStudio: () => setStudioOpen(true),
    };

    const pickNextAction = (now) => {
      const bounds = getBounds();
      setStageClass((s) => ({ ...s, sleeping: false }));

      if (bounds.mobile) {
        const roll = Math.random();
        if (roll < 0.25) return startReadingManga();
        if (roll < 0.4) return window.hekomiChan.snack();
        b.state = 'idle';
        b.expression = 'normal';
        b.direction = 'south';
        b.stateUntil = now + 7000 + Math.random() * 5000;
        return;
      }

      const roll = Math.random();
      if (roll < 0.13) return window.hekomiChan.nap();
      if (roll < 0.25) return window.hekomiChan.snack();
      if (roll < 0.39) return startReadingManga();
      if (roll < 0.6) {
        const targetX = bounds.minX + Math.random() * Math.max(1, bounds.maxX - bounds.minX);
        const targetY = bounds.maxY - Math.random() * Math.min(160, bounds.maxY - bounds.minY);
        b.target = { x: targetX, y: targetY };
        b.state = 'walk';
        b.expression = 'normal';
        const dx = targetX - b.x;
        const dy = targetY - b.y;
        b.direction = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'west' : 'east') : dy < 0 ? 'north' : 'south';
        setStageClass((s) => ({ ...s, faceLeft: b.direction === 'west' }));
        b.stateUntil = now + 9500;
        return;
      }

      b.state = 'idle';
      b.expression = 'normal';
      b.direction = 'south';
      setStageClass((s) => ({ ...s, faceLeft: false }));
      if (Math.random() < 0.4 && now > b.speechUntil + 6000) {
        say(pick(getPageLines(b.pathname)), { duration: 5000 });
      }
      b.stateUntil = now + 5200 + Math.random() * 4200;
    };

    let rafId = 0;
    let lastTime = performance.now();

    const tick = (now) => {
      const dt = Math.min(0.05, Math.max(0.004, (now - lastTime) / 1000));
      lastTime = now;

      if (b.speechUntil > 0 && now > b.speechUntil) {
        b.speechUntil = 0;
        setSpeech((prev) => (prev.visible ? { ...prev, visible: false } : prev));
      }

      if (now >= b.nextBlink) {
        b.blinkUntil = now + 130;
        b.nextBlink = now + 2600 + Math.random() * 3800;
      }

      b.gazeX += (b.targetGazeX - b.gazeX) * Math.min(1, dt * 10);
      b.gazeY += (b.targetGazeY - b.gazeY) * Math.min(1, dt * 10);

      if (b.hopY < 0 || b.hopVel < 0) {
        b.hopVel += 520 * dt;
        b.hopY += b.hopVel * dt;
        if (b.hopY > 0) {
          b.hopY = 0;
          b.hopVel = 0;
        }
      }

      let sway = 0;
      if (!reducedMotion && b.state === 'walk' && b.target && !b.dragging) {
        const dx = b.target.x - b.x;
        const dy = b.target.y - b.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 4) {
          b.x = b.target.x;
          b.y = b.target.y;
          b.target = null;
          b.state = 'idle';
          b.direction = 'south';
          setStageClass((s) => ({ ...s, faceLeft: false }));
          b.stateUntil = now + 4500 + Math.random() * 3500;
          applyPos();
        } else {
          const speed = Math.min(68, Math.max(24, dist * 1.3));
          b.x += (dx / dist) * speed * dt;
          b.y += (dy / dist) * speed * dt;
          b.walkPhase += dt * 7;
          sway = dx < 0 ? 1 : -1;
          applyPos();
        }
      } else if (!reducedMotion && !b.dragging && now >= b.stateUntil) {
        pickNextAction(now);
      }

      const walkFrame = Math.floor(b.walkPhase) % 4;
      const ahogeFrame = b.state === 'headpat' ? Math.floor(now / 120) % 4 : Math.floor(now / 420) % 4;
      const emoteProgress = b.emote ? (now - b.emoteStart) / b.emoteDur : 1;
      if (emoteProgress >= 1) b.emote = null;

      const idleBob = Math.sin(now / 750) > 0.45 ? -1 : 0;
      const walkBob = b.state === 'walk' && walkFrame % 2 === 1 ? -1 : 0;

      renderHekomiPixel(ctx, b.look, {
        direction: b.direction,
        expression: b.dragging ? 'panic' : b.expression,
        blink: b.state === 'sleep' || now < b.blinkUntil,
        gazeX: b.gazeX,
        gazeY: b.gazeY,
        hairSway: sway,
        ahogeFrame,
        bob: Math.round(b.hopY) + (b.state === 'walk' ? walkBob : idleBob),
        walking: b.state === 'walk',
        walkFrame,
        dangling: b.dragging,
        greeting: b.state === 'greet',
        eating: b.state === 'eat',
        reading: b.state === 'read',
        sleeping: b.state === 'sleep',
        emote: b.emote,
        emoteProgress,
        time: now,
      });

      if (!reducedMotion) rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('resize', onResize);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hidden, isReadingRoom]);

  const handlePointerDown = (e) => {
    if (e.button !== 0) return;
    const b = brainRef.current;
    b.dragging = true;
    b.dragMoved = false;
    b.dragOffsetX = e.clientX - b.x;
    b.dragOffsetY = e.clientY - b.y;
    b.target = null;
    setStageClass((s) => ({ ...s, dragging: true, sleeping: false }));
    triggerEmote('sweat');
    say(pick(['W-waah! Where are we going?!', 'Put me down~!', 'Kyaa! I’m floating!']), {
      duration: 3000,
      kicker: 'PICKED UP',
    });
  };

  const handleClick = () => {
    const b = brainRef.current;
    if (b.dragMoved) {
      b.dragMoved = false;
      return;
    }
    const now = performance.now();
    setStageClass((s) => ({ ...s, sleeping: false, faceLeft: false }));
    b.direction = 'south';
    b.target = null;

    if (b.state === 'sleep') {
      b.state = 'greet';
      b.expression = 'panic';
      b.hopVel = -100;
      b.stateUntil = now + 3500;
      triggerEmote('sparkle');
      say('Huh?! I wasn’t sleeping! Just resting my pixels!', { duration: 4800, kicker: 'AWAKE' });
      return;
    }

    b.pokeTimestamps = [...b.pokeTimestamps.filter((t) => now - t < 4000), now];
    if (b.pokeTimestamps.length >= 4) {
      b.pokeTimestamps = [];
      b.state = 'annoyed';
      b.expression = 'annoyed';
      b.hopVel = -75;
      b.stateUntil = now + 4200;
      triggerEmote('anger');
      say(pick(['Mou~! Stop poking my cheeks!', 'Hmph! I’m not a button!', 'B-baka! One more poke and I’m hiding!']), {
        duration: 5000,
        kicker: 'POUTING 💢',
      });
      return;
    }

    b.state = 'greet';
    b.expression = 'happy';
    b.hopVel = -110;
    b.stateUntil = now + 3400;
    triggerEmote(pick(['heart', 'note', 'sparkle']));
    say(
      pick([
        'Yahallo! Open the studio to mix & match my pixel parts~',
        'Hehe, you noticed me ♪',
        ...getPageLines(location.pathname),
      ]),
      { duration: 5000, kicker: 'HEKOMI-CHAN ♪' },
    );
  };

  if (isReadingRoom) return null;

  if (hidden) {
    return (
      <button
        type="button"
        className="hekomi-summon-pill"
        onClick={() => setHidden(false)}
        aria-label="Summon Hekomi-chan"
      >
        <Sparkles size={13} color="var(--accent)" /> Summon Hekomi-chan
      </button>
    );
  }

  return (
    <>
      <div
        ref={rootRef}
        id="hekomiCompanion"
        className={[
          stageClass.sleeping ? 'is-sleeping' : '',
          stageClass.dragging ? 'is-dragging' : '',
          stageClass.faceLeft ? 'face-left' : '',
        ]
          .filter(Boolean)
          .join(' ')}
        aria-label="Hekomi-chan pixel companion"
      >
        <div className={`hekomi-bubble${speech.visible ? ' is-visible' : ''}`}>
          <span className="hekomi-bubble-kicker">{speech.kicker}</span>
          <span id="hekomiChanMessage" className="hekomi-bubble-text" aria-live="polite">
            {speech.text}
          </span>
          {speech.rec && (
            <Link to={speech.rec.href} className="hekomi-rec-link">
              {speech.rec.title}
            </Link>
          )}
        </div>

        <div className="hekomi-bed" aria-hidden="true">
          <span className="hekomi-bed-mattress" />
          <span className="hekomi-bed-pillow" />
          <span className="hekomi-bed-blanket" />
        </div>
        <span className="hekomi-zzz" aria-hidden="true">
          Z z z
        </span>

        <canvas
          ref={canvasRef}
          id="hekomiChanCanvas"
          className="hekomi-canvas"
          role="button"
          tabIndex={0}
          aria-label="Hekomi-chan. Click to say hi, drag to pick up, or hover her hair for headpats."
          title="Click, head-pat, or drag Hekomi-chan!"
          onPointerDown={handlePointerDown}
          onClick={handleClick}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              handleClick();
            }
          }}
        />

        <div className="hekomi-controls">
          <button
            type="button"
            className="hekomi-ctrl-btn"
            aria-label="Open Hekomi-chan wardrobe"
            title="Modular Pixel Studio"
            onClick={() => setStudioOpen(true)}
          >
            <Shirt size={14} />
          </button>
          <button
            type="button"
            className="hekomi-ctrl-btn"
            aria-label="Ask Hekomi-chan for an anime recommendation"
            title="Recommend an anime"
            onClick={recommendAnime}
          >
            <Sparkles size={14} />
          </button>
          <button
            type="button"
            className="hekomi-ctrl-btn"
            aria-label="Have Hekomi-chan read manga"
            title="Read manga"
            onClick={startReadingManga}
          >
            <BookOpen size={13} />
          </button>
          <button
            type="button"
            className="hekomi-ctrl-btn"
            aria-label="Hide Hekomi-chan"
            title="Tuck away Hekomi-chan"
            onClick={() => setHidden(true)}
          >
            <EyeOff size={14} />
          </button>
        </div>
      </div>

      {studioOpen && (
        <WardrobeStudio
          look={look}
          onChangeLook={(next) => setLook(next)}
          onSelectPreset={(preset) => {
            setLook({ ...preset.look });
            brainRef.current.hopVel = -105;
            brainRef.current.expression = 'happy';
            brainRef.current.state = 'greet';
            brainRef.current.stateUntil = performance.now() + 3600;
            triggerEmote('sparkle');
            say(preset.line, { duration: 5400, kicker: preset.name.toUpperCase() });
          }}
          onClose={() => setStudioOpen(false)}
        />
      )}
    </>
  );
}
