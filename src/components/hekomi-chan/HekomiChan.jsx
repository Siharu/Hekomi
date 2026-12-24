import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { BookOpen, EyeOff, Moon, MoreHorizontal, Shirt, Sparkles } from 'lucide-react';
import { apiJson } from '../../lib/api.js';
import { playSfx } from '../../lib/audio.js';
import { ALL_SPRITE_URLS, VTUBER_OUTFITS } from './sprites.js';
import Live2DStage from './Live2DStage.jsx';
import WardrobeStudio from './WardrobeStudio.jsx';
import './hekomi-chan.css';

const Hekomi3DStage = lazy(() => import('./Hekomi3DStage.jsx'));

const PREFS_KEY = 'hekomi_vtuber_prefs_v3';
const HIDDEN_KEY = 'hekomi_hidden_v2';

function pick(list) {
  return list[Math.floor(Math.random() * list.length)];
}

function loadPrefs() {
  try {
    const raw = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}');
    return {
      outfit: VTUBER_OUTFITS.some((o) => o.id === raw.outfit) ? raw.outfit : 'hoodie',
      size: ['compact', 'standard', 'large'].includes(raw.size) ? raw.size : 'standard',
      roam: typeof raw.roam === 'boolean' ? raw.roam : true,
      engine: raw.engine === '3d' ? '3d' : 'live2d',
      shaderMode: ['textured', 'clay', 'wireframe'].includes(raw.shaderMode) ? raw.shaderMode : 'textured',
    };
  } catch {
    return { outfit: 'hoodie', size: 'standard', roam: true, engine: 'live2d', shaderMode: 'textured' };
  }
}

function getTimeGreeting() {
  const h = new Date().getHours();
  if (h >= 0 && h < 5) return 'Still awake after hours? Let’s watch just one more episode~';
  if (h < 12) return 'Ohayou! Ready to check what aired today?';
  if (h < 18) return 'Afternoon break! Want a recommendation from this season?';
  return 'Evening! Perfect time for anime and manga.';
}

function getPageLines(pathname) {
  if (pathname.startsWith('/discover')) {
    return [
      'Over 2,700 anime right in our own catalog!',
      'Try jumping between Past, Current, and Future seasons~',
      'Let’s find an underrated favorite!',
    ];
  }
  if (pathname.startsWith('/calendar')) {
    return [
      'Weekly JST broadcast grid is right here.',
      'Don’t miss your favorite airing episode tonight!',
    ];
  }
  if (pathname.startsWith('/library') || pathname.startsWith('/anime') || pathname.startsWith('/manga')) {
    return [
      'Your shelf has great taste, honestly!',
      'Hover over my head for headpats, or drag me anywhere~',
    ];
  }
  return [
    getTimeGreeting(),
    'Hover over my head for headpats, or open my wardrobe!',
    'Stories wait patiently for you here.',
  ];
}

export default function HekomiChan() {
  const location = useLocation();
  const rootRef = useRef(null);
  const rigRef = useRef(null);
  const isReadingRoom = location.pathname.startsWith('/read/');

  const [hidden, setHidden] = useState(() => {
    try {
      return localStorage.getItem(HIDDEN_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [prefs, setPrefs] = useState(loadPrefs);
  const [studioOpen, setStudioOpen] = useState(false);
  const [controlsOpen, setControlsOpen] = useState(false);
  const [mood, setMood] = useState('idle'); // idle | happy | headpat | pout | read | sleep
  const [walking, setWalking] = useState(false);
  const [hopping, setHopping] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [faceLeft, setFaceLeft] = useState(false);
  const [emote, setEmote] = useState(null);
  const [speech, setSpeech] = useState({ visible: false, text: '', rec: null, kicker: 'HEKOMI-CHAN' });

  const lookTargetRef = useRef({ x: 0, y: 0 });
  const stateRef = useRef({
    x: 0,
    y: 0,
    target: null,
    mood: 'idle',
    stateUntil: 0,
    speechUntil: 0,
    dragging: false,
    dragMoved: false,
    dragOffsetX: 0,
    dragOffsetY: 0,
    lastDragX: 0,
    pokeTimes: [],
    headpatUntil: 0,
    lastHeadpatLine: 0,
    airingPool: [],
    roam: prefs.roam,
    outfit: prefs.outfit,
    engine: prefs.engine,
    shaderMode: prefs.shaderMode,
    pathname: location.pathname,
  });

  // Preload all WebP sprites once for instant zero-flicker swaps
  useEffect(() => {
    ALL_SPRITE_URLS.forEach((src) => {
      const img = new Image();
      img.src = src;
    });
  }, []);

  useEffect(() => {
    stateRef.current.roam = prefs.roam;
    stateRef.current.outfit = prefs.outfit;
    stateRef.current.engine = prefs.engine;
    stateRef.current.shaderMode = prefs.shaderMode;
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {}
  }, [prefs]);

  useEffect(() => {
    stateRef.current.pathname = location.pathname;
  }, [location.pathname]);

  useEffect(() => {
    try {
      localStorage.setItem(HIDDEN_KEY, hidden ? '1' : '0');
    } catch {}
  }, [hidden]);

  const say = (text, { duration = 5200, rec = null, kicker = 'HEKOMI-CHAN' } = {}) => {
    stateRef.current.speechUntil = performance.now() + duration;
    setSpeech({ visible: true, text, rec, kicker });
  };

  const popEmote = (symbol) => {
    setEmote({ id: Date.now() + Math.random(), symbol });
  };

  const triggerHop = () => {
    setHopping(false);
    requestAnimationFrame(() => setHopping(true));
    setTimeout(() => setHopping(false), 480);
  };

  const enterMood = (nextMood, durationMs = 5000) => {
    stateRef.current.mood = nextMood;
    stateRef.current.stateUntil = performance.now() + durationMs;
    stateRef.current.target = null;
    setWalking(false);
    setMood(nextMood);
    if (nextMood === 'sleep' || nextMood === 'read' || nextMood === 'pout' || nextMood === 'happy') {
      setFaceLeft(false);
    }
  };

  const startReading = () => {
    enterMood('read', 8500);
    popEmote('✨');
    playSfx('hekomi_read');
    say(pick(['Shh… getting to the best chapter!', 'Ooh, this panel is amazing!', 'Just one more volume~']), {
      duration: 5000,
      kicker: 'READING MANGA',
    });
  };

  const startNap = () => {
    enterMood('sleep', 14000);
    playSfx('hekomi_sleep');
    say(pick(['Zzz… wake me when the next episode drops…', 'Five more minutes…', 'Cozy nap time~']), {
      duration: 5800,
      kicker: 'NAPPING',
    });
  };

  const recommendAnime = async () => {
    enterMood('happy', 8500);
    triggerHop();
    popEmote('✦');
    playSfx('hekomi_happy');
    say('Checking Hekomi’s catalog for a pick…', { duration: 4000, kicker: 'PICKING' });
    try {
      if (!stateRef.current.airingPool.length) {
        const home = await apiJson('/api/home');
        stateRef.current.airingPool = [...(home.trendingAnime || []), ...(home.seasonalAnime || [])];
      }
      if (stateRef.current.airingPool.length) {
        const chosen = pick(stateRef.current.airingPool);
        say(`Have you watched "${chosen.title}"?`, {
          duration: 8500,
          kicker: 'RECOMMENDATION',
          rec: { title: `Open ${chosen.title} ↗`, href: `/anime/${chosen.id}-${chosen.slug}` },
        });
        return;
      }
    } catch {}
    say('Explore Discover — over 2,700 anime are indexed right here!', { duration: 5500 });
  };

  // Positioning, 3D cursor-parallax tilt, roaming & idle loop
  useEffect(() => {
    if (hidden || isReadingRoom) return;
    const root = rootRef.current;
    if (!root) return;

    const s = stateRef.current;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const getBounds = () => {
      const mobile = window.innerWidth <= 760;
      const w = root.offsetWidth || (mobile ? 118 : 170);
      const h = root.offsetHeight || (mobile ? 160 : 226);
      const bottomPad = mobile ? 66 : 12;
      return {
        mobile,
        minX: 12,
        maxX: Math.max(12, window.innerWidth - w - 16),
        minY: 66,
        maxY: Math.max(66, window.innerHeight - h - bottomPad),
      };
    };

    const applyPos = () => {
      const b = getBounds();
      s.x = Math.max(b.minX, Math.min(b.maxX, s.x));
      s.y = Math.max(b.minY, Math.min(b.maxY, s.y));
      root.style.transform = `translate3d(${Math.round(s.x)}px, ${Math.round(s.y)}px, 0)`;
      root.classList.toggle('bubble-right', s.x < 180);
    };

    const init = getBounds();
    s.x = init.maxX - (init.mobile ? 2 : 14);
    s.y = init.maxY;
    s.stateUntil = performance.now() + 6500;
    applyPos();

    say(getTimeGreeting(), { duration: 5200, kicker: 'HEKOMI-CHAN' });

    const onPointerMove = (e) => {
      const rect = root.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.42;

      if (s.dragging) {
        s.dragMoved = true;
        const vx = Math.max(-18, Math.min(18, e.clientX - s.lastDragX));
        s.lastDragX = e.clientX;
        s.x = e.clientX - s.dragOffsetX;
        s.y = e.clientY - s.dragOffsetY;
        applyPos();
        if (rigRef.current) {
          rigRef.current.style.transform = `rotate(${(-vx * 0.85).toFixed(1)}deg) scale(1.03)`;
        }
        return;
      }

      // Feed Live2D 2.5D head-tracking cursor target
      const nx = Math.max(-1, Math.min(1, (e.clientX - cx) / 420));
      const ny = Math.max(-1, Math.min(1, (e.clientY - cy) / 420));
      lookTargetRef.current = { x: nx, y: ny };

      // Head-pat zone (upper 36% of character)
      const inCrown =
        e.clientX >= rect.left + rect.width * 0.16 &&
        e.clientX <= rect.right - rect.width * 0.16 &&
        e.clientY >= rect.top + rect.height * 0.04 &&
        e.clientY <= rect.top + rect.height * 0.36;

      if (inCrown && s.mood !== 'sleep' && !s.target) {
        const now = performance.now();
        s.headpatUntil = now + 900;
        if (s.mood !== 'headpat') {
          s.mood = 'headpat';
          setMood('headpat');
        }
        if (now - s.lastHeadpatLine > 4800) {
          s.lastHeadpatLine = now;
          popEmote('♡');
          playSfx('hekomi_pat');
          say(pick(['Ehehe~ headpats are the best!', 'Nyaa~ careful with my ahoge~', 'Don’t stop~ ♡']), {
            duration: 3800,
            kicker: 'HEADPAT ♡',
          });
        }
      }
    };

    const onPointerUp = () => {
      if (!s.dragging) return;
      s.dragging = false;
      setDragging(false);
      if (rigRef.current) rigRef.current.style.transform = '';
      if (s.dragMoved) {
        triggerHop();
        enterMood('happy', 3200);
        popEmote('♪');
        say(pick(['Ooh, nice new spot!', 'Safe landing~', 'I can see the whole page from here!']), {
          duration: 3800,
          kicker: 'HEKOMI-CHAN',
        });
      }
    };

    const onResize = () => applyPos();
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('resize', onResize, { passive: true });

    // Expose clean test/debug API on window.hekomiChan
    window.hekomiChan = {
      get outfit() { return s.outfit; },
      get mood() { return s.mood; },
      get engine() { return s.engine; },
      get shaderMode() { return s.shaderMode; },
      setOutfit: (id) => {
        if (VTUBER_OUTFITS.some((o) => o.id === id)) {
          setPrefs((p) => ({ ...p, outfit: id }));
        }
      },
      setEngine: (engine) => {
        if (engine === 'live2d' || engine === '3d') {
          setPrefs((p) => ({ ...p, engine }));
        }
      },
      setShaderMode: (shaderMode) => {
        if (['textured', 'clay', 'wireframe'].includes(shaderMode)) {
          setPrefs((p) => ({ ...p, shaderMode }));
        }
      },
      setMood: (m) => enterMood(m, 8000),
      read: startReading,
      nap: startNap,
      recommend: recommendAnime,
      openStudio: () => setStudioOpen(true),
    };

    let rafId = 0;
    let lastTime = performance.now();

    const tick = (now) => {
      const dt = Math.min(0.05, Math.max(0.005, (now - lastTime) / 1000));
      lastTime = now;

      if (s.speechUntil > 0 && now > s.speechUntil) {
        s.speechUntil = 0;
        setSpeech((prev) => (prev.visible ? { ...prev, visible: false } : prev));
      }

      if (s.mood === 'headpat' && now > s.headpatUntil) {
        s.mood = 'idle';
        setMood('idle');
        s.stateUntil = now + 5000;
      }

      if (!reduced && s.target && !s.dragging) {
        const dx = s.target.x - s.x;
        const dy = s.target.y - s.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 4) {
          s.x = s.target.x;
          s.y = s.target.y;
          s.target = null;
          setWalking(false);
          setFaceLeft(false);
          s.stateUntil = now + 6000 + Math.random() * 4500;
          applyPos();
        } else {
          const speed = Math.min(72, Math.max(28, dist * 1.2));
          s.x += (dx / dist) * speed * dt;
          s.y += (dy / dist) * speed * dt;
          applyPos();
        }
      } else if (!reduced && !s.dragging && s.mood !== 'headpat' && now >= s.stateUntil) {
        const bounds = getBounds();
        const roll = Math.random();
        if (roll < 0.16) {
          startNap();
        } else if (roll < 0.34) {
          startReading();
        } else if (!bounds.mobile && s.roam && roll < 0.56) {
          const tx = bounds.minX + Math.random() * Math.max(1, bounds.maxX - bounds.minX);
          const ty = bounds.maxY - Math.random() * Math.min(140, bounds.maxY - bounds.minY);
          s.mood = 'idle';
          setMood('idle');
          s.target = { x: tx, y: ty };
          setFaceLeft(tx < s.x);
          setWalking(true);
          s.stateUntil = now + 9000;
        } else {
          s.mood = 'idle';
          setMood('idle');
          setWalking(false);
          setFaceLeft(false);
          if (Math.random() < 0.38 && now > s.speechUntil + 6000) {
            say(pick(getPageLines(s.pathname)), { duration: 4800 });
          }
          s.stateUntil = now + 6500 + Math.random() * 5000;
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('resize', onResize);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hidden, isReadingRoom, prefs.size]);

  const handlePointerDown = (e) => {
    if (e.button !== 0) return;
    const s = stateRef.current;
    s.dragging = true;
    s.dragMoved = false;
    s.dragOffsetX = e.clientX - s.x;
    s.dragOffsetY = e.clientY - s.y;
    s.lastDragX = e.clientX;
    s.target = null;
    setWalking(false);
    setDragging(true);
  };

  const handleClick = () => {
    const s = stateRef.current;
    if (s.dragMoved) {
      s.dragMoved = false;
      return;
    }
    const now = performance.now();

    if (s.mood === 'sleep') {
      enterMood('happy', 3800);
      triggerHop();
      popEmote('✦');
      playSfx('hekomi_happy');
      say('Huh?! I wasn’t sleeping! I was resting my eyes~', { duration: 4800, kicker: 'AWAKE' });
      return;
    }

    s.pokeTimes = [...s.pokeTimes.filter((t) => now - t < 4000), now];
    if (s.pokeTimes.length >= 4) {
      s.pokeTimes = [];
      enterMood('pout', 4500);
      popEmote('💢');
      playSfx('hekomi_pout');
      say(pick(['Mou~! Stop poking my cheeks!', 'Hmph! I’m not a stress ball!', 'B-baka! One more poke and I’m taking a nap!']), {
        duration: 5000,
        kicker: 'POUTING',
      });
      return;
    }

    enterMood('happy', 3400);
    triggerHop();
    popEmote(pick(['♡', '♪', '✦']));
    playSfx('hekomi_happy');
    say(
      pick([
        'Yahallo! Need company while browsing?',
        'Hehe, you noticed me~ ♪',
        ...getPageLines(location.pathname),
      ]),
      { duration: 4800, kicker: 'HEKOMI-CHAN ♪' },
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
          'mode-live2d',
          `size-${prefs.size}`,
          `mood-${mood}`,
          mood === 'sleep' ? 'is-sleeping' : '',
          walking ? 'is-walking' : '',
          hopping ? 'is-hopping' : '',
          dragging ? 'is-dragging' : '',
          faceLeft ? 'face-left' : '',
          controlsOpen ? 'controls-open' : '',
        ]
          .filter(Boolean)
          .join(' ')}
        aria-label="Hekomi-chan Live2D anime companion"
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

        {mood === 'sleep' && (
          <span className="hekomi-zzz" aria-hidden="true">
            Z z z
          </span>
        )}

        {emote && (
          <span key={emote.id} className="hekomi-emote" aria-hidden="true">
            {emote.symbol}
          </span>
        )}

        <button
          type="button"
          id="hekomiChanSprite"
          className="hekomi-rig-btn"
          aria-label="Hekomi-chan. Click to say hi, hover her head for headpats, or drag to move."
          title="Click, head-pat, or drag Hekomi-chan!"
          onPointerDown={handlePointerDown}
          onClick={handleClick}
        >
          <span ref={rigRef} className="hekomi-rig-motion">
            {prefs.engine === '3d' ? (
              <Suspense
                fallback={
                  <Live2DStage
                    outfit={prefs.outfit}
                    mood={mood}
                    walking={walking}
                    faceLeft={faceLeft}
                    hopping={hopping}
                    lookTargetRef={lookTargetRef}
                  />
                }
              >
                <Hekomi3DStage
                  outfit={prefs.outfit}
                  mood={mood}
                  shaderMode={prefs.shaderMode}
                  cameraView="front"
                  walking={walking}
                  hopping={hopping}
                  lookTargetRef={lookTargetRef}
                  onFallback={() => setPrefs((p) => ({ ...p, engine: 'live2d' }))}
                />
              </Suspense>
            ) : (
              <Live2DStage
                outfit={prefs.outfit}
                mood={mood}
                walking={walking}
                faceLeft={faceLeft}
                hopping={hopping}
                lookTargetRef={lookTargetRef}
              />
            )}
          </span>
        </button>

        <button
          type="button"
          className="hekomi-mobile-menu-btn"
          aria-label={controlsOpen ? 'Close Hekomi-chan menu' : 'Open Hekomi-chan actions'}
          aria-expanded={controlsOpen}
          onClick={() => setControlsOpen((v) => !v)}
        >
          <MoreHorizontal size={14} />
        </button>

        <div className="hekomi-controls">
          <button
            type="button"
            className="hekomi-ctrl-btn"
            aria-label="Open Hekomi-chan wardrobe"
            title="Outfits & Settings"
            onClick={() => {
              setControlsOpen(false);
              setStudioOpen(true);
            }}
          >
            <Shirt size={14} />
          </button>
          <button
            type="button"
            className="hekomi-ctrl-btn"
            aria-label="Ask Hekomi-chan for an anime recommendation"
            title="Recommend an anime"
            onClick={() => {
              setControlsOpen(false);
              recommendAnime();
            }}
          >
            <Sparkles size={14} />
          </button>
          <button
            type="button"
            className="hekomi-ctrl-btn"
            aria-label="Have Hekomi-chan read manga"
            title="Read manga"
            onClick={() => {
              setControlsOpen(false);
              startReading();
            }}
          >
            <BookOpen size={13} />
          </button>
          <button
            type="button"
            className="hekomi-ctrl-btn"
            aria-label="Let Hekomi-chan take a nap"
            title="Cozy nap"
            onClick={() => {
              setControlsOpen(false);
              startNap();
            }}
          >
            <Moon size={13} />
          </button>
          <button
            type="button"
            className="hekomi-ctrl-btn"
            aria-label="Hide Hekomi-chan"
            title="Hide Hekomi-chan"
            onClick={() => {
              setControlsOpen(false);
              setHidden(true);
            }}
          >
            <EyeOff size={14} />
          </button>
        </div>
      </div>

      {studioOpen && (
        <WardrobeStudio
          outfit={prefs.outfit}
          size={prefs.size}
          roam={prefs.roam}
          engine={prefs.engine}
          shaderMode={prefs.shaderMode}
          onSelectOutfit={(preset) => {
            setPrefs((p) => ({ ...p, outfit: preset.id }));
            enterMood(preset.id === 'pajama' ? 'sleep' : 'idle', 5000);
            triggerHop();
            popEmote('✦');
            say(preset.line, { duration: 5200, kicker: preset.name.toUpperCase() });
          }}
          onChangeSize={(size) => setPrefs((p) => ({ ...p, size }))}
          onToggleRoam={(roam) => setPrefs((p) => ({ ...p, roam }))}
          onChangeEngine={(engine) => setPrefs((p) => ({ ...p, engine }))}
          onChangeShaderMode={(shaderMode) => setPrefs((p) => ({ ...p, shaderMode }))}
          onClose={() => setStudioOpen(false)}
        />
      )}
    </>
  );
}
