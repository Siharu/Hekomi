/**
 * Hekomi Web Audio Engine
 * - Lightweight, zero-asset synthesized UI SFX (chime, completion fanfare, manga page turn)
 * - Cute VTuber-style tonal cues for Hekomi-chan (happy, headpat, pout, read, sleep)
 * - After-Hours Ambient Soundscapes (Tokyo Rain, Midnight Vinyl, Cozy Cafe)
 */

const AUDIO_PREFS_KEY = 'hekomi_audio_v1';

let audioCtx = null;
let ambientNodes = null;
let currentMode = 'off';

function loadPrefs() {
  try {
    const raw = JSON.parse(localStorage.getItem(AUDIO_PREFS_KEY) || '{}');
    return {
      sfx: raw.sfx !== false,
      volume: typeof raw.volume === 'number' ? Math.max(0.05, Math.min(1, raw.volume)) : 0.45,
      ambient: ['off', 'rain', 'vinyl', 'cafe'].includes(raw.ambient) ? raw.ambient : 'off',
    };
  } catch {
    return { sfx: true, volume: 0.45, ambient: 'off' };
  }
}

let prefs = typeof window !== 'undefined' ? loadPrefs() : { sfx: true, volume: 0.45, ambient: 'off' };

function savePrefs() {
  try {
    localStorage.setItem(AUDIO_PREFS_KEY, JSON.stringify(prefs));
  } catch {}
}

function getCtx() {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) audioCtx = new Ctx();
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(ctx, freq, startOffset, duration, { type = 'sine', gain = 0.08, slideTo = null } = {}) {
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (slideTo) {
    osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
  }
  amp.gain.setValueAtTime(0.0001, now);
  amp.gain.linearRampToValueAtTime(gain * prefs.volume, now + Math.min(0.02, duration * 0.25));
  amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(amp);
  amp.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

function playNoiseBurst(ctx, duration, { cutoff = 1800, gain = 0.06 } = {}) {
  const sampleRate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * duration));
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.sin((i / length) * Math.PI);
  }
  const src = ctx.createBufferSource();
  src.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = cutoff;
  filter.Q.value = 1.2;

  const amp = ctx.createGain();
  amp.gain.value = gain * prefs.volume;

  src.connect(filter);
  filter.connect(amp);
  amp.connect(ctx.destination);
  src.start();
}

export function playSfx(kind = 'tick') {
  if (!prefs.sfx) return;
  const ctx = getCtx();
  if (!ctx) return;

  switch (kind) {
    case 'tick':
      playTone(ctx, 740, 0, 0.08, { type: 'triangle', gain: 0.09, slideTo: 880 });
      break;
    case 'add':
      playTone(ctx, 587.33, 0, 0.1, { type: 'sine', gain: 0.1 });
      playTone(ctx, 880, 0.06, 0.14, { type: 'sine', gain: 0.1 });
      break;
    case 'complete':
      // Japanese pentatonic completion chime (D5 - F#5 - A5 - D6)
      playTone(ctx, 587.33, 0, 0.18, { type: 'triangle', gain: 0.11 });
      playTone(ctx, 739.99, 0.09, 0.18, { type: 'triangle', gain: 0.11 });
      playTone(ctx, 880, 0.18, 0.2, { type: 'triangle', gain: 0.12 });
      playTone(ctx, 1174.66, 0.28, 0.34, { type: 'sine', gain: 0.13 });
      break;
    case 'page':
      playNoiseBurst(ctx, 0.11, { cutoff: 2400, gain: 0.09 });
      break;
    case 'hekomi_happy':
      playTone(ctx, 698.46, 0, 0.09, { type: 'sine', gain: 0.1, slideTo: 880 });
      playTone(ctx, 987.77, 0.075, 0.13, { type: 'sine', gain: 0.1, slideTo: 1174.66 });
      break;
    case 'hekomi_pat':
      playTone(ctx, 523.25, 0, 0.11, { type: 'sine', gain: 0.08, slideTo: 659.25 });
      playTone(ctx, 783.99, 0.09, 0.16, { type: 'sine', gain: 0.08, slideTo: 880 });
      break;
    case 'hekomi_pout':
      playTone(ctx, 420, 0, 0.1, { type: 'sawtooth', gain: 0.05, slideTo: 310 });
      playTone(ctx, 340, 0.09, 0.13, { type: 'sawtooth', gain: 0.05, slideTo: 240 });
      break;
    case 'hekomi_read':
      playNoiseBurst(ctx, 0.09, { cutoff: 2100, gain: 0.07 });
      playTone(ctx, 659.25, 0.06, 0.12, { type: 'sine', gain: 0.07 });
      break;
    case 'hekomi_sleep':
      playTone(ctx, 523.25, 0, 0.24, { type: 'sine', gain: 0.07, slideTo: 440 });
      playTone(ctx, 392.0, 0.2, 0.35, { type: 'sine', gain: 0.06, slideTo: 329.63 });
      break;
    default:
      playTone(ctx, 660, 0, 0.07, { type: 'sine', gain: 0.07 });
  }
}

export function stopAmbient() {
  if (ambientNodes) {
    try {
      ambientNodes.cleanup();
    } catch {}
    ambientNodes = null;
  }
  currentMode = 'off';
}

export function startAmbient(mode) {
  stopAmbient();
  if (!mode || mode === 'off') {
    prefs.ambient = 'off';
    savePrefs();
    return 'off';
  }
  const ctx = getCtx();
  if (!ctx) return 'off';

  const master = ctx.createGain();
  master.gain.setValueAtTime(0.0001, ctx.currentTime);
  master.gain.linearRampToValueAtTime(0.28 * prefs.volume, ctx.currentTime + 0.8);
  master.connect(ctx.destination);

  const stops = [];
  const intervals = [];

  // Shared looping pink-ish noise buffer (3 seconds)
  const makeNoiseSource = () => {
    const len = ctx.sampleRate * 3;
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const out = buf.getChannelData(ch);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.95 * b2 + white * 0.048;
        out[i] = (b0 + b1 + b2 + white * 0.06) * 0.65;
      }
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    return src;
  };

  if (mode === 'rain') {
    // Tokyo Night Rain: stereo filtered pink noise + distant low city hum
    const rain = makeNoiseSource();
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 340;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2600;
    const rainGain = ctx.createGain();
    rainGain.gain.value = 0.55;
    rain.connect(hp);
    hp.connect(lp);
    lp.connect(rainGain);
    rainGain.connect(master);
    rain.start();
    stops.push(() => rain.stop());

    const sub = makeNoiseSource();
    const subLp = ctx.createBiquadFilter();
    subLp.type = 'lowpass';
    subLp.frequency.value = 180;
    const subGain = ctx.createGain();
    subGain.gain.value = 0.45;
    sub.connect(subLp);
    subLp.connect(subGain);
    subGain.connect(master);
    sub.start();
    stops.push(() => sub.stop());
  } else if (mode === 'vinyl') {
    // Midnight Lo-Fi Chord Pad + warm vinyl hiss & crackle
    const hiss = makeNoiseSource();
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 3200;
    bp.Q.value = 0.9;
    const hissGain = ctx.createGain();
    hissGain.gain.value = 0.16;
    hiss.connect(bp);
    bp.connect(hissGain);
    hissGain.connect(master);
    hiss.start();
    stops.push(() => hiss.stop());

    // Gentle lo-fi maj7 chord progression (Dm9 -> G13 -> Cmaj9 -> A7b9)
    const chords = [
      [146.83, 174.61, 220.0, 261.63, 329.63],
      [196.0, 246.94, 293.66, 329.63, 349.23],
      [130.81, 164.81, 196.0, 246.94, 293.66],
      [110.0, 164.81, 196.0, 220.0, 261.63],
    ];
    let step = 0;
    const triggerChord = () => {
      const notes = chords[step % chords.length];
      step += 1;
      const now = ctx.currentTime;
      notes.forEach((freq) => {
        const osc = ctx.createOscillator();
        const lp = ctx.createBiquadFilter();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.value = freq;
        lp.type = 'lowpass';
        lp.frequency.value = 680;
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.055, now + 0.6);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 3.7);
        osc.connect(lp);
        lp.connect(g);
        g.connect(master);
        osc.start(now);
        osc.stop(now + 3.8);
      });
    };
    triggerChord();
    intervals.push(setInterval(triggerChord, 3800));
  } else if (mode === 'cafe') {
    // After-Hours Cozy Cafe: warm room murmur + soft bell shimmer
    const room = makeNoiseSource();
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 540;
    const roomGain = ctx.createGain();
    roomGain.gain.value = 0.36;
    room.connect(lp);
    lp.connect(roomGain);
    roomGain.connect(master);
    room.start();
    stops.push(() => room.stop());

    const pentatonic = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25];
    const chime = () => {
      const freq = pentatonic[Math.floor(Math.random() * pentatonic.length)];
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.05, now + 0.12);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 2.4);
      osc.connect(g);
      g.connect(master);
      osc.start(now);
      osc.stop(now + 2.5);
    };
    chime();
    intervals.push(setInterval(chime, 2900));
  }

  ambientNodes = {
    master,
    cleanup: () => {
      intervals.forEach((id) => clearInterval(id));
      try {
        master.gain.setValueAtTime(master.gain.value, ctx.currentTime);
        master.gain.linearRampToValueAtTime(0.0001, ctx.currentTime + 0.15);
      } catch {}
      setTimeout(() => {
        stops.forEach((fn) => {
          try { fn(); } catch {}
        });
        try { master.disconnect(); } catch {}
      }, 180);
    },
  };

  currentMode = mode;
  prefs.ambient = mode;
  savePrefs();
  return mode;
}

export function getAudioPrefs() {
  return { ...prefs, activeAmbient: currentMode };
}

export function setSfxEnabled(enabled) {
  prefs.sfx = Boolean(enabled);
  savePrefs();
  if (prefs.sfx) playSfx('tick');
  return getAudioPrefs();
}

export function setAudioVolume(vol) {
  prefs.volume = Math.max(0.05, Math.min(1, Number(vol) || 0.45));
  savePrefs();
  if (ambientNodes?.master && audioCtx) {
    ambientNodes.master.gain.setTargetAtTime(0.28 * prefs.volume, audioCtx.currentTime, 0.08);
  }
  return getAudioPrefs();
}
