import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { EyeOff, Shirt, Sparkles, X } from 'lucide-react';
import { apiJson } from '../../lib/api.js';
import { CANVAS_H, CANVAS_W, WARDROBE, drawHekomiChan } from './renderer.js';
import './hekomi-chan.css';

const OUTFIT_KEY = 'hekomi_wardrobe_v2';
const HIDDEN_KEY = 'hekomi_hidden_v2';

function pick(list) {
  return list[Math.floor(Math.random() * list.length)];
}

function getTimeGreeting() {
  const h = new Date().getHours();
  if (h >= 0 && h < 5) return 'Still awake after hours? Let’s watch just one more episode~';
  if (h < 12) return 'Ohayou! Ready to check what aired today?';
  if (h < 18) return 'Afternoon break! Want an anime recommendation?';
  return 'Evening! The night is perfect for anime and manga.';
}

function getPageLines(pathname) {
  if (pathname.startsWith('/discover')) {
    return [
      'Ooh, over 2,700 anime in our own index!',
      'Shall we find a hidden gem together?',
      'Filter by genre and I’ll help you pick~',
    ];
  }
  if (pathname.startsWith('/calendar')) {
    return [
      'Checking tonight’s broadcasts?',
      'Don’t miss your favorite weekly episode!',
      'JST schedule is right here — no waiting on external sites.',
    ];
  }
  if (pathname.startsWith('/library') || pathname.startsWith('/anime') || pathname.startsWith('/manga')) {
    return [
      'Your shelf has great taste, honestly!',
      'Keeping everything tidy? Proud of you~',
      'Psst… click the ✦ button if you want a pick!',
    ];
  }
  return [
    getTimeGreeting(),
    'Heya! You can drag me around or pat my head~',
    'Click the hanger icon to change my outfit!',
    'Stories wait patiently for you here.',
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
  const [outfit, setOutfit] = useState(() => {
    try {
      const saved = localStorage.getItem(OUTFIT_KEY);
      return saved && WARDROBE[saved] ? saved : 'lazy';
    } catch {
      return 'lazy';
    }
  });
  const [wardrobeOpen, setWardrobeOpen] = useState(false);
  const [speech, setSpeech] = useState({ visible: false, text: '', rec: null, kicker: 'HEKOMI-CHAN' });
  const [stageClass, setStageClass] = useState({ sleeping: false, dragging: false, faceLeft: false });

  // Mutable animation & AI brain state kept in a ref for smooth 60fps rendering without React re-renders
  const brainRef = useRef({
    x: 0,
    y: 0,
    target: null,
    state: 'idle', // idle | walk | greet | annoyed | headpat | drag | dizzy | eat | sleep | perch | recommend
    direction: 'south',
    expression: 'normal',
    outfit: 'lazy',
    walkPhase: 0,
    stateUntil: 0,
    nextBlink: 0,
    blinkStart: 0,
    blinkDur: 160,
    gazeX: 0,
    gazeY: 0,
    targetGazeX: 0,
    targetGazeY: 0,
    ahogeAngle: 0,
    ahogeVel: 0,
    hairSway: 0,
    hopY: 0,
    hopVel: 0,
    emote: null,
    emoteStart: 0,
    emoteDur: 1100,
    pokeTimestamps: [],
    headpatHoverMs: 0,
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
    brainRef.current.outfit = outfit;
    try {
      localStorage.setItem(OUTFIT_KEY, outfit);
    } catch {}
  }, [outfit]);

  useEffect(() => {
    brainRef.current.pathname = location.pathname;
  }, [location.pathname]);

  useEffect(() => {
    try {
      localStorage.setItem(HIDDEN_KEY, hidden ? '1' : '0');
    } catch {}
  }, [hidden]);

  // Close wardrobe on Escape
  useEffect(() => {
    if (!wardrobeOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setWardrobeOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [wardrobeOpen]);

  const say = (text, { duration = 5600, rec = null, kicker = 'HEKOMI-CHAN' } = {}) => {
    const now = performance.now();
    brainRef.current.speechUntil = now + duration;
    setSpeech({ visible: true, text, rec, kicker });
  };

  const triggerEmote = (type, impulse = 0.25) => {
    const b = brainRef.current;
    b.emote = type;
    b.emoteStart = performance.now();
    b.ahogeVel += impulse;
  };

  const recommendAnime = async () => {
    const b = brainRef.current;
    b.state = 'recommend';
    b.expression = 'starry';
    b.direction = 'south';
    b.stateUntil = performance.now() + 9000;
    b.hopVel = -260;
    triggerEmote('sparkle', 0.55);
    say('Ooh! Let me pick something good from our catalog…', { duration: 4000, kicker: 'PICKING' });

    try {
      if (!b.airingPool.length) {
        const home = await apiJson('/api/home');
        b.airingPool = [...(home.trendingAnime || []), ...(home.seasonalAnime || [])];
      }
      if (b.airingPool.length) {
        const chosen = pick(b.airingPool);
        say(`Have you tried "${chosen.title}"?`, {
          duration: 8500,
          kicker: 'RECOMMENDATION',
          rec: { title: `Open ${chosen.title} ↗`, href: `/anime/${chosen.id}-${chosen.slug}` },
        });
        return;
      }
    } catch {}
    say('Check out the Discover tab — thousands of titles are waiting!', { duration: 6000 });
  };

  // Main animation & autonomy loop
  useEffect(() => {
    if (hidden || isReadingRoom) return;
    const canvas = canvasRef.current;
    const root = rootRef.current;
    if (!canvas || !root) return;

    const ctx = canvas.getContext('2d', { alpha: true });
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = CANVAS_W * dpr;
    canvas.height = CANVAS_H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const b = brainRef.current;
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const getBounds = () => {
      const mobile = window.innerWidth <= 760;
      const w = mobile ? 132 : 176;
      const h = mobile ? 164 : 212;
      const bottomPad = mobile ? 88 : 16;
      return {
        mobile,
        minX: 12,
        maxX: Math.max(12, window.innerWidth - w - 12),
        minY: 76,
        maxY: Math.max(76, window.innerHeight - h - bottomPad),
        w,
        h,
      };
    };

    const applyPos = () => {
      const bounds = getBounds();
      b.x = Math.max(bounds.minX, Math.min(bounds.maxX, b.x));
      b.y = Math.max(bounds.minY, Math.min(bounds.maxY, b.y));
      root.style.transform = `translate3d(${Math.round(b.x)}px, ${Math.round(b.y)}px, 0)`;
      root.classList.toggle('bubble-right', b.x < 170);
    };

    // Place initially in bottom-right clear corner
    const initBounds = getBounds();
    b.x = initBounds.maxX - (initBounds.mobile ? 4 : 18);
    b.y = initBounds.maxY;
    b.state = 'idle';
    b.expression = 'normal';
    b.direction = 'south';
    b.nextBlink = performance.now() + 2200;
    b.stateUntil = performance.now() + 5500;
    applyPos();

    // Greeting on first mount
    say(getTimeGreeting(), { duration: 5500, kicker: 'HEKOMI-CHAN' });

    const onPointerMove = (e) => {
      const rect = canvas.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.38;
      const dx = e.clientX - cx;
      const dy = e.clientY - cy;
      const dist = Math.hypot(dx, dy) || 1;
      const clamped = Math.min(1, dist / 260);
      const flip = b.direction === 'west' ? -1 : 1;
      b.targetGazeX = (dx / dist) * clamped * flip;
      b.targetGazeY = (dy / dist) * clamped;

      if (b.dragging) {
        b.dragMoved = true;
        b.x = e.clientX - b.dragOffsetX;
        b.y = e.clientY - b.dragOffsetY;
        applyPos();
        return;
      }

      // Head-pat detection: pointer moving gently across the top crown of her head!
      const inCrown =
        e.clientX >= rect.left + rect.width * 0.22 &&
        e.clientX <= rect.right - rect.width * 0.22 &&
        e.clientY >= rect.top + rect.height * 0.06 &&
        e.clientY <= rect.top + rect.height * 0.32;
      if (inCrown && !b.dragging && b.state !== 'sleep' && b.state !== 'walk') {
        b.headpatHoverMs += 24;
        b.ahogeVel += (Math.random() - 0.5) * 0.25;
        if (b.headpatHoverMs > 180) {
          b.state = 'headpat';
          b.expression = 'headpat';
          b.direction = 'south';
          b.stateUntil = performance.now() + 1200;
          if (performance.now() - b.lastHeadpatSpeech > 4500) {
            b.lastHeadpatSpeech = performance.now();
            triggerEmote('heart', 0.4);
            say(pick(['Ehehe~ headpats are the best!', 'Nyaa~ don’t stop…', 'My hair is gonna get messy~ ♡']), {
              duration: 3800,
              kicker: 'HEADPAT ♡',
            });
          }
        }
      } else {
        b.headpatHoverMs = Math.max(0, b.headpatHoverMs - 10);
      }
    };

    const onPointerUp = () => {
      if (!b.dragging) return;
      b.dragging = false;
      setStageClass((s) => ({ ...s, dragging: false }));
      if (b.dragMoved) {
        // Cute dizzy landing after being dropped!
        b.state = 'dizzy';
        b.expression = 'dizzy';
        b.direction = 'south';
        b.hopVel = -160;
        b.ahogeVel += 0.9;
        b.stateUntil = performance.now() + 2100;
        triggerEmote('sweat', 0.6);
        say(pick(['Whoa—! Everything is spinning…', 'Hmph! Give me a warning before lifting me!', 'Oof, safe landing!']), {
          duration: 4200,
          kicker: 'DIZZY',
        });
      }
    };

    const onResize = () => applyPos();

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('resize', onResize, { passive: true });

    // Expose clean test/debug controller on window.hekomiChan
    window.hekomiChan = {
      get outfit() { return b.outfit; },
      get state() { return b.state; },
      get direction() { return b.direction; },
      setOutfit: (name) => {
        if (WARDROBE[name]) {
          setOutfit(name);
          b.outfit = name;
        }
      },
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
        say('Zzz… wake me when the next episode drops…', { duration: 6000, kicker: 'NAPPING' });
      },
      snack: () => {
        b.state = 'eat';
        b.expression = 'eating';
        b.direction = 'south';
        b.stateUntil = performance.now() + 5500;
        setStageClass((s) => ({ ...s, sleeping: false }));
        triggerEmote('note', 0.35);
        say('Onigiri break! Want a bite?', { duration: 5000, kicker: 'SNACKING' });
      },
      recommend: recommendAnime,
      openWardrobe: () => setWardrobeOpen(true),
    };

    let rafId = 0;
    let lastTime = performance.now();

    const pickNextAction = (now) => {
      const bounds = getBounds();
      setStageClass((s) => ({ ...s, sleeping: false }));

      // Stay docked on mobile so we never interfere with touch targets
      if (bounds.mobile) {
        const roll = Math.random();
        if (roll < 0.22) {
          window.hekomiChan.snack();
          return;
        }
        b.state = 'idle';
        b.expression = 'normal';
        b.direction = 'south';
        b.stateUntil = now + 7000 + Math.random() * 5000;
        return;
      }

      const roll = Math.random();
      if (roll < 0.14) {
        window.hekomiChan.nap();
        return;
      }
      if (roll < 0.28) {
        window.hekomiChan.snack();
        return;
      }
      if (roll < 0.46) {
        // Gentle roam along bottom/right safe perimeter
        const targetX = bounds.minX + Math.random() * Math.max(1, bounds.maxX - bounds.minX);
        const targetY = bounds.maxY - Math.random() * Math.min(180, bounds.maxY - bounds.minY);
        b.target = { x: targetX, y: targetY };
        b.state = 'walk';
        b.expression = 'normal';
        const dx = targetX - b.x;
        const dy = targetY - b.y;
        b.direction = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'west' : 'east') : dy < 0 ? 'north' : 'south';
        setStageClass((s) => ({ ...s, faceLeft: b.direction === 'west' }));
        b.stateUntil = now + 10000;
        return;
      }

      // Quiet idle + occasional page-aware remark
      b.state = 'idle';
      b.expression = 'normal';
      b.direction = 'south';
      setStageClass((s) => ({ ...s, faceLeft: false }));
      if (Math.random() < 0.45 && now > b.speechUntil + 6000) {
        say(pick(getPageLines(b.pathname)), { duration: 5400 });
      }
      b.stateUntil = now + 5200 + Math.random() * 4800;
    };

    const tick = (now) => {
      const dt = Math.min(0.05, Math.max(0.004, (now - lastTime) / 1000));
      lastTime = now;

      // Auto-hide expired speech bubble
      if (b.speechUntil > 0 && now > b.speechUntil) {
        b.speechUntil = 0;
        setSpeech((prev) => (prev.visible ? { ...prev, visible: false } : prev));
      }

      // Blinking curve
      let blinkAmount = 0;
      if (now >= b.nextBlink) {
        b.blinkStart = now;
        b.nextBlink = now + 2600 + Math.random() * 3800;
      }
      if (b.blinkStart && now - b.blinkStart < b.blinkDur) {
        const p = (now - b.blinkStart) / b.blinkDur;
        blinkAmount = Math.sin(p * Math.PI);
      }

      // Smooth gaze damping
      b.gazeX += (b.targetGazeX - b.gazeX) * Math.min(1, dt * 10);
      b.gazeY += (b.targetGazeY - b.gazeY) * Math.min(1, dt * 10);

      // Spring physics for the ahoge cowlick!
      const ahogeTarget = Math.sin(now / 700) * 0.08 + (b.state === 'walk' ? Math.sin(b.walkPhase) * 0.16 : 0);
      const springK = 85;
      const damping = 9.5;
      b.ahogeVel += ((ahogeTarget - b.ahogeAngle) * springK - b.ahogeVel * damping) * dt;
      b.ahogeAngle += b.ahogeVel * dt;

      // Hop physics
      if (b.hopY < 0 || b.hopVel < 0) {
        b.hopVel += 1100 * dt;
        b.hopY += b.hopVel * dt;
        if (b.hopY > 0) {
          b.hopY = 0;
          b.hopVel = 0;
          b.ahogeVel += 0.35;
        }
      }

      // Walking movement
      let targetSway = Math.sin(now / 950) * 1.4;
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
          const speed = Math.min(72, Math.max(26, dist * 1.4));
          b.x += (dx / dist) * speed * dt;
          b.y += (dy / dist) * speed * dt;
          b.walkPhase += dt * 7.8;
          targetSway = -(dx / dist) * 5.2;
          applyPos();
        }
      } else if (!reducedMotion && !b.dragging && now >= b.stateUntil) {
        pickNextAction(now);
      }

      b.hairSway += (targetSway - b.hairSway) * Math.min(1, dt * 8);

      const emoteProgress = b.emote ? (now - b.emoteStart) / b.emoteDur : 1;
      if (emoteProgress >= 1) b.emote = null;

      const breathingBob = b.state === 'sleep' ? Math.sin(now / 900) * 1.2 : Math.sin(now / 750) * 2.1;
      const walkBob = b.state === 'walk' ? -Math.abs(Math.sin(b.walkPhase)) * 5 : 0;
      const tilt = b.dragging
        ? Math.sin(now / 110) * 0.09
        : b.state === 'walk'
          ? Math.sin(b.walkPhase) * 0.045
          : b.state === 'headpat'
            ? Math.sin(now / 320) * 0.06
            : 0;

      drawHekomiChan(ctx, {
        direction: b.direction,
        outfit: b.outfit,
        expression: b.dragging ? 'panic' : b.expression,
        blinkAmount: b.state === 'sleep' ? 1 : blinkAmount,
        gazeX: b.gazeX,
        gazeY: b.gazeY,
        ahogeAngle: b.ahogeAngle,
        hairSway: b.hairSway,
        bob: breathingBob + walkBob + b.hopY,
        tilt,
        walking: b.state === 'walk',
        walkPhase: b.walkPhase,
        dangling: b.dragging,
        greeting: b.state === 'greet',
        eating: b.state === 'eat',
        sleeping: b.state === 'sleep',
        sitting: b.state === 'perch',
        emote: b.emote,
        emoteProgress,
        time: now,
      });

      if (!reducedMotion) {
        rafId = requestAnimationFrame(tick);
      }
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
    triggerEmote('sweat', 0.45);
    say(pick(['W-waah! Where are we going?!', 'Hey! Put me down~!', 'Kyaa! I’m floating!']), {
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

    // Wake up if napping
    if (b.state === 'sleep') {
      b.state = 'greet';
      b.expression = 'surprised';
      b.hopVel = -220;
      b.stateUntil = now + 3500;
      triggerEmote('sparkle', 0.6);
      say('Huh?! I wasn’t sleeping! I was resting my eyes!', { duration: 4800, kicker: 'AWAKE' });
      return;
    }

    // Track rapid pokes for cute tsundere pout!
    b.pokeTimestamps = [...b.pokeTimestamps.filter((t) => now - t < 4000), now];
    if (b.pokeTimestamps.length >= 4) {
      b.pokeTimestamps = [];
      b.state = 'annoyed';
      b.expression = 'annoyed';
      b.hopVel = -140;
      b.stateUntil = now + 4200;
      triggerEmote('anger', 0.7);
      say(pick(['Mou~! Stop poking my cheeks!', 'Hey! I’m not a stress ball, hmph!', 'B-baka! One more poke and I’m hiding your snacks!']), {
        duration: 5000,
        kicker: 'POUTING 💢',
      });
      return;
    }

    // Joyful anime greeting hop
    b.state = 'greet';
    b.expression = 'happy';
    b.hopVel = -250;
    b.stateUntil = now + 3400;
    triggerEmote(pick(['heart', 'note', 'sparkle']), 0.55);
    say(
      pick([
        'Yahallo! Need company while browsing?',
        'Hehe, you noticed me~ ♪',
        'Try hovering over my hair for headpats!',
        ...getPageLines(location.pathname),
      ]),
      { duration: 5200, kicker: 'HEKOMI-CHAN ♪' },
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
        <Sparkles size={14} color="var(--violet)" /> Summon Hekomi-chan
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
        aria-label="Hekomi-chan anime companion"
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
            title="Change outfit"
            onClick={() => setWardrobeOpen(true)}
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
            aria-label="Hide Hekomi-chan"
            title="Tuck away Hekomi-chan"
            onClick={() => setHidden(true)}
          >
            <EyeOff size={14} />
          </button>
        </div>
      </div>

      {wardrobeOpen && (
        <div
          className="hekomi-wardrobe-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setWardrobeOpen(false);
          }}
        >
          <section
            className="hekomi-wardrobe-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="hekomiWardrobeTitle"
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
              <div>
                <span className="eyebrow">Hekomi-chan / Closet</span>
                <h2 id="hekomiWardrobeTitle" style={{ fontSize: 24, marginTop: 4 }}>
                  Pick an anime look
                </h2>
                <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-2)' }}>
                  Each outfit swaps her hairstyle, ribbons, and vibe.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-icon btn-sm"
                aria-label="Close wardrobe"
                onClick={() => setWardrobeOpen(false)}
              >
                <X size={16} />
              </button>
            </div>

            <div className="hekomi-wardrobe-grid">
              {Object.values(WARDROBE).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  data-hekomi-outfit={preset.id}
                  className={`hekomi-outfit-card${outfit === preset.id ? ' is-selected' : ''}`}
                  aria-pressed={outfit === preset.id}
                  onClick={() => {
                    setOutfit(preset.id);
                    setWardrobeOpen(false);
                    brainRef.current.hopVel = -220;
                    brainRef.current.expression = 'happy';
                    brainRef.current.state = 'greet';
                    brainRef.current.stateUntil = performance.now() + 3600;
                    triggerEmote('sparkle', 0.6);
                    say(preset.line, { duration: 5600, kicker: preset.name.toUpperCase() });
                  }}
                >
                  <span className="hekomi-outfit-swatch" style={{ background: preset.swatch }} aria-hidden="true" />
                  <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <strong style={{ fontSize: 14 }}>{preset.name}</strong>
                    <small style={{ fontSize: 12, color: 'var(--muted)' }}>{preset.detail}</small>
                  </span>
                </button>
              ))}
            </div>
          </section>
        </div>
      )}
    </>
  );
}
