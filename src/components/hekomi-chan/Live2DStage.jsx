import React, { useEffect, useRef, useState } from 'react';
import { resolveSpriteSrc } from './sprites.js';

/**
 * True Multi-Layer Live2D Cubism-Style WebGL VTuber Engine (Zero dependencies, 60fps)
 *
 * Renders Hekomi-chan from 21 amodal separated transparent PNG/WebP layers:
 *   back_hair → body_{outfit} → head_base → sclera → iris (tracked + micro-saccades)
 *   → lashes / eyelids (auto blink) → brows → mouth (lip-sync) → side_locks
 *   → bangs (strong foreground 2.5D parallax) → ahoge (spring whip)
 *
 * Features:
 * - Spherical 2.5D head-turn parallax (back hair shifts opposite to bangs!)
 * - 4-node cascading S-wave travelling-wave hair physics chain
 * - Independent binocular eye tracking with organic micro-saccades & real auto-blink
 * - Real-time mouth lip-sync when speaking or controlled via Studio sliders
 * - Smooth transition to dedicated full-body studio poses for `read` & `sleep`
 * - Inspector modes: `normal`, `wireframe` (Live2D deformer grid), `layers` (exploded Z depth)
 */

const RIG_URL = '/hekomi-chan/live2d/rig.json';

const VERT_SRC = `
  attribute vec2 aPos;
  attribute vec2 aUv;

  uniform vec4 uRect;        // (cx, cy, w, h) in normalized 0..1 canvas space
  uniform vec2 uAspectFit;   // (scaleX, scaleY) preserving logical canvas aspect
  uniform float uFlip;       // 1.0 or -1.0
  uniform float uMirrorUv;   // 0.0 or 1.0

  // Deformer params
  uniform vec2 uShift;       // layer center shift in logical 0..1 space
  uniform float uRot;        // rotation radians around uPivot
  uniform vec2 uPivot;       // local pivot in normalized 0..1 space
  uniform vec2 uScale;       // local (sx, sy) scale around layer center
  uniform vec4 uWave;        // 4-node cascading S-wave chain (s0, s1, s2, s3)
  uniform float uWaveAmt;    // amplitude of travelling wave deformation
  uniform float uBreathe;    // ribcage breathing cycle (sin wave)
  uniform float uBreatheAmt; // 0 for rigid layers, >0 for body/head
  uniform float uWalk;       // 0..1 walking sway blend
  uniform float uTime;
  uniform float uFlipPivot;  // extra head-bob y offset

  varying vec2 vUv;

  void main() {
    vUv = vec2(mix(aUv.x, 1.0 - aUv.x, uMirrorUv), aUv.y);

    // Local coordinates centered at layer middle (-0.5..0.5)
    vec2 local = (aUv - 0.5) * uScale;

    // 1. 4-node cascading travelling S-wave hair/skirt deformation (root pinned at v=0)
    float v = clamp(aUv.y, 0.0, 1.0);
    float s01 = mix(uWave.x, uWave.y, clamp(v * 3.0, 0.0, 1.0));
    float s12 = mix(uWave.y, uWave.z, clamp((v - 0.333) * 3.0, 0.0, 1.0));
    float s23 = mix(uWave.z, uWave.w, clamp((v - 0.666) * 3.0, 0.0, 1.0));
    float chain = v < 0.333 ? s01 : (v < 0.666 ? s12 : s23);
    float pin = smoothstep(0.0, 0.25, v);
    local.x += chain * pin * uWaveAmt;
    // Slight arc droop when whipped far to one side
    local.y += abs(chain) * pin * abs(uWaveAmt) * 0.16;

    // 2. Organic ribcage breathing expansion on body layer
    if (uBreatheAmt > 0.0) {
      float chestMask = exp(-pow((v - 0.26) / 0.16, 2.0));
      local.x += (aUv.x - 0.5) * chestMask * uBreathe * uBreatheAmt * 0.048;
      local.y -= smoothstep(0.92, 0.12, v) * uBreathe * uBreatheAmt * 0.012;
      // Walking hip/leg sway
      float hem = smoothstep(0.28, 0.90, v);
      local.x += sin(uTime * 8.5) * 0.022 * uWalk * hem;
      local.y -= abs(sin(uTime * 8.5)) * 0.018 * uWalk * smoothstep(0.98, 0.20, v);
    }

    // Place in normalized 0..1 canvas space
    vec2 p = uRect.xy + local * uRect.zw + uShift;

    // 3. Pivot rotation (head roll around neck pivot / brow tilt around brow center)
    if (abs(uRot) > 0.0001) {
      vec2 d = p - uPivot;
      // Account for 500x860 logical aspect ratio (approx 0.581)
      float ar = 500.0 / 860.0;
      d.x *= ar;
      float c = cos(uRot);
      float s = sin(uRot);
      vec2 r = vec2(d.x * c - d.y * s, d.x * s + d.y * c);
      r.x /= ar;
      p = uPivot + r;
    }

    p.y += uFlipPivot;

    // Convert normalized 0..1 (top-left origin) to clip-space (-1..1, bottom-left origin)
    vec2 clip = vec2((p.x * 2.0 - 1.0) * uFlip, 1.0 - p.y * 2.0);
    gl_Position = vec4(clip * uAspectFit, 0.0, 1.0);
  }
`;

const FRAG_SRC = `
  precision mediump float;
  varying vec2 vUv;
  uniform sampler2D uTex;
  uniform float uAlpha;
  uniform float uBlush;
  uniform float uWireMode;   // 1.0 when rendering wireframe overlay lines
  uniform vec3 uWireColor;

  void main() {
    if (uWireMode > 0.5) {
      gl_FragColor = vec4(uWireColor, 0.62);
      return;
    }
    vec4 col = texture2D(uTex, vUv);
    col.a *= uAlpha;
    if (col.a < 0.02) discard;

    // Soft warm rosy tint during headpats or happy reactions
    if (uBlush > 0.01) {
      col.rgb = mix(col.rgb, vec3(1.0, 0.80, 0.88), uBlush * 0.14);
    }
    gl_FragColor = col;
  }
`;

function compileShader(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    gl.deleteShader(s);
    return null;
  }
  return s;
}

function buildGridBuffers(gl, cols, rows) {
  const positions = [];
  const uvs = [];
  const triIndices = [];
  const lineIndices = [];

  for (let r = 0; r <= rows; r++) {
    const v = r / rows;
    for (let c = 0; c <= cols; c++) {
      const u = c / cols;
      positions.push(u * 2 - 1, 1 - v * 2);
      uvs.push(u, v);
    }
  }

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i0 = r * (cols + 1) + c;
      const i1 = i0 + 1;
      const i2 = i0 + (cols + 1);
      const i3 = i2 + 1;
      triIndices.push(i0, i2, i1, i1, i2, i3);
      lineIndices.push(i0, i1, i0, i2, i1, i2);
    }
  }

  const posBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(positions), gl.STATIC_DRAW);

  const uvBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, uvBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(uvs), gl.STATIC_DRAW);

  const triBuf = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, triBuf);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(triIndices), gl.STATIC_DRAW);

  const lineBuf = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, lineBuf);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(lineIndices), gl.STATIC_DRAW);

  return {
    posBuf,
    uvBuf,
    triBuf,
    triCount: triIndices.length,
    lineBuf,
    lineCount: lineIndices.length,
  };
}

let rigPromiseCache = null;
function fetchRigManifest() {
  if (!rigPromiseCache) {
    rigPromiseCache = fetch(RIG_URL)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('Failed to load rig.json'))))
      .catch((err) => {
        rigPromiseCache = null;
        throw err;
      });
  }
  return rigPromiseCache;
}

export default function Live2DStage({
  outfit = 'hoodie',
  mood = 'idle',
  walking = false,
  faceLeft = false,
  hopping = false,
  speaking = false,
  rigMode = 'normal', // 'normal' | 'wireframe' | 'layers'
  paramsOverride = null, // optional { headX, headY, blink, mouthOpen }
  impulseNonce = 0,
  dragImpulseRef = null,
  interactivePreview = false,
  lookTargetRef = null,
}) {
  const canvasRef = useRef(null);
  const [fallback2d, setFallback2d] = useState(false);

  const propsRef = useRef({
    outfit,
    mood,
    walking,
    faceLeft,
    hopping,
    speaking,
    rigMode,
    paramsOverride,
    interactivePreview,
  });
  propsRef.current = {
    outfit,
    mood,
    walking,
    faceLeft,
    hopping,
    speaking,
    rigMode,
    paramsOverride,
    interactivePreview,
  };

  const previewLookRef = useRef({ x: 0, y: 0 });
  const impulseQueueRef = useRef(0);

  // Trigger hair-whip spring impulse whenever user clicks Physics Whip
  useEffect(() => {
    if (impulseNonce > 0) {
      impulseQueueRef.current += (impulseNonce % 2 === 0 ? -1 : 1) * 9.5;
    }
  }, [impulseNonce]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: false, antialias: true });
    if (!gl) {
      setFallback2d(true);
      return;
    }

    const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
    if (!vs || !fs) {
      setFallback2d(true);
      return;
    }

    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      setFallback2d(true);
      return;
    }

    const meshHi = buildGridBuffers(gl, 10, 14);
    const meshLo = buildGridBuffers(gl, 4, 4);

    const aPos = gl.getAttribLocation(prog, 'aPos');
    const aUv = gl.getAttribLocation(prog, 'aUv');

    const u = {
      uRect: gl.getUniformLocation(prog, 'uRect'),
      uAspectFit: gl.getUniformLocation(prog, 'uAspectFit'),
      uFlip: gl.getUniformLocation(prog, 'uFlip'),
      uMirrorUv: gl.getUniformLocation(prog, 'uMirrorUv'),
      uShift: gl.getUniformLocation(prog, 'uShift'),
      uRot: gl.getUniformLocation(prog, 'uRot'),
      uPivot: gl.getUniformLocation(prog, 'uPivot'),
      uScale: gl.getUniformLocation(prog, 'uScale'),
      uWave: gl.getUniformLocation(prog, 'uWave'),
      uWaveAmt: gl.getUniformLocation(prog, 'uWaveAmt'),
      uBreathe: gl.getUniformLocation(prog, 'uBreathe'),
      uBreatheAmt: gl.getUniformLocation(prog, 'uBreatheAmt'),
      uWalk: gl.getUniformLocation(prog, 'uWalk'),
      uTime: gl.getUniformLocation(prog, 'uTime'),
      uFlipPivot: gl.getUniformLocation(prog, 'uFlipPivot'),
      uTex: gl.getUniformLocation(prog, 'uTex'),
      uAlpha: gl.getUniformLocation(prog, 'uAlpha'),
      uBlush: gl.getUniformLocation(prog, 'uBlush'),
      uWireMode: gl.getUniformLocation(prog, 'uWireMode'),
      uWireColor: gl.getUniformLocation(prog, 'uWireColor'),
    };

    const texMap = new Map();
    const loadingSet = new Set();
    let disposed = false;
    let rig = null;

    const getTexture = (src) => {
      if (!src) return null;
      if (texMap.has(src)) return texMap.get(src);
      if (!loadingSet.has(src)) {
        loadingSet.add(src);
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          if (disposed) return;
          const tex = gl.createTexture();
          gl.bindTexture(gl.TEXTURE_2D, tex);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
          texMap.set(src, { tex, aspect: img.naturalWidth / Math.max(1, img.naturalHeight) });
        };
        img.src = src;
      }
      return null;
    };

    fetchRigManifest()
      .then((manifest) => {
        if (disposed) return;
        rig = manifest;
        // Kick off eager texture loads for all layers, outfits, and special poses
        Object.values(manifest.layers || {}).forEach((l) => getTexture(l.src));
        Object.values(manifest.outfits || {}).forEach((src) => getTexture(src));
        Object.values(manifest.specialPoses || {}).forEach((src) => getTexture(src));
      })
      .catch(() => {
        if (!disposed) setFallback2d(true);
      });

    const resize = () => {
      if (disposed) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(80, canvas.clientWidth || 170);
      const h = Math.max(80, canvas.clientHeight || 226);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      gl.viewport(0, 0, canvas.width, canvas.height);
    };
    resize();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    ro?.observe(canvas);

    // Physics simulation state
    const sim = {
      lookX: 0,
      lookY: 0,
      saccX: 0,
      saccY: 0,
      nextSaccAt: 1.8,
      // 4-node cascading S-wave hair chain + velocities
      hair: [0, 0, 0, 0],
      hairV: [0, 0, 0, 0],
      // Ahoge independent spring pendulum
      ahoge: 0,
      ahogeV: 0,
      // Side locks spring pendulums
      lockL: 0,
      lockLV: 0,
      lockR: 0,
      lockRV: 0,
      // Auto blink state machine (0 open .. 1 closed)
      blink: 0,
      blinkPhase: 'open', // 'open' | 'closing' | 'opening'
      nextBlinkAt: 2.8,
      // Smooth behavioral blends
      walk: 0,
      hop: 0,
      pout: 0,
      happy: 0,
      specialBlend: 0, // 0 = Live2D rig, 1 = special full pose (read/sleep)
      explodeBlend: 0, // 0 = normal, 1 = exploded Z layer view
      lastPoseKey: 'read',
      lipPhase: 0,
      mouthOpenSmooth: 0,
    };

    const drawLayer = (spec, src, opts = {}, sxFit = 1, syFit = 1, wireMode = false) => {
      const texEntry = getTexture(src);
      if (!texEntry) return;

      const mesh = opts.hiMesh ? meshHi : meshLo;
      const explode = sim.explodeBlend;
      const explodeX = explode * (spec.depthZ || 0) * 0.165;
      const explodeY = explode * (spec.depthZ || 0) * -0.022;

      gl.useProgram(prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.posBuf);
      gl.enableVertexAttribArray(aPos);
      gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.uvBuf);
      gl.enableVertexAttribArray(aUv);
      gl.vertexAttribPointer(aUv, 2, gl.FLOAT, false, 0, 0);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texEntry.tex);
      gl.uniform1i(u.uTex, 0);

      gl.uniform4f(u.uRect, spec.cx, spec.cy, spec.w, spec.h);
      gl.uniform2f(u.uAspectFit, sxFit, syFit);
      gl.uniform1f(u.uFlip, opts.flip ? -1.0 : 1.0);
      gl.uniform1f(u.uMirrorUv, opts.mirror ? 1.0 : 0.0);
      gl.uniform2f(u.uShift, (opts.dx || 0) + explodeX, (opts.dy || 0) + explodeY);
      gl.uniform1f(u.uRot, opts.rot || 0);
      gl.uniform2f(u.uPivot, opts.pivotX ?? 0.5, opts.pivotY ?? 0.352);
      gl.uniform2f(u.uScale, opts.sx ?? 1.0, opts.sy ?? 1.0);
      const wv = opts.wave || [0, 0, 0, 0];
      gl.uniform4f(u.uWave, wv[0], wv[1], wv[2], wv[3]);
      gl.uniform1f(u.uWaveAmt, opts.waveAmt || 0);
      gl.uniform1f(u.uBreathe, opts.breathe || 0);
      gl.uniform1f(u.uBreatheAmt, opts.breatheAmt || 0);
      gl.uniform1f(u.uWalk, sim.walk);
      gl.uniform1f(u.uTime, opts.time || 0);
      gl.uniform1f(u.uFlipPivot, opts.bobY || 0);
      gl.uniform1f(u.uAlpha, opts.alpha ?? 1.0);
      gl.uniform1f(u.uBlush, opts.blush || 0);
      gl.uniform1f(u.uWireMode, 0.0);
      gl.uniform3f(u.uWireColor, 0.55, 0.90, 0.85);

      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.triBuf);
      gl.drawElements(gl.TRIANGLES, mesh.triCount, gl.UNSIGNED_SHORT, 0);

      if (wireMode) {
        gl.uniform1f(u.uWireMode, 1.0);
        const wc = opts.wireColor || [0.55, 0.90, 0.85];
        gl.uniform3f(u.uWireColor, wc[0], wc[1], wc[2]);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.lineBuf);
        gl.drawElements(gl.LINES, mesh.lineCount, gl.UNSIGNED_SHORT, 0);
      }
    };

    let rafId = 0;
    const start = performance.now();
    let prev = start;

    const tick = (now) => {
      if (disposed) return;
      rafId = requestAnimationFrame(tick);
      if (!rig) return;

      const dt = Math.min(0.045, Math.max(0.004, (now - prev) / 1000));
      prev = now;
      const t = (now - start) / 1000;

      const {
        outfit: oId,
        mood: m,
        walking: w,
        faceLeft: fl,
        hopping: hp,
        speaking: spk,
        rigMode: rm,
        paramsOverride: ov,
        interactivePreview: prevMode,
      } = propsRef.current;

      const isSpecialPose = m === 'read' || m === 'sleep';
      if (isSpecialPose) sim.lastPoseKey = m;
      sim.specialBlend += ((isSpecialPose ? 1 : 0) - sim.specialBlend) * Math.min(1, dt * 18.0);
      if (isSpecialPose && sim.specialBlend > 0.96) sim.specialBlend = 1.0;
      if (!isSpecialPose && sim.specialBlend < 0.04) sim.specialBlend = 0.0;
      sim.explodeBlend += ((rm === 'layers' ? 1 : 0) - sim.explodeBlend) * Math.min(1, dt * 7.0);

      // ── Gaze & Head Target ──
      const rawPtr = prevMode ? previewLookRef.current : lookTargetRef?.current || { x: 0, y: 0 };
      const tgtX = ov && typeof ov.headX === 'number' ? ov.headX : rawPtr.x;
      const tgtY = ov && typeof ov.headY === 'number' ? ov.headY : rawPtr.y;

      sim.lookX += (tgtX - sim.lookX) * Math.min(1, dt * 9.0);
      sim.lookY += (tgtY - sim.lookY) * Math.min(1, dt * 9.0);

      // Organic micro-saccades when idle
      if (t >= sim.nextSaccAt) {
        sim.saccX = (Math.random() - 0.5) * 0.24;
        sim.saccY = (Math.random() - 0.5) * 0.14;
        sim.nextSaccAt = t + 1.4 + Math.random() * 2.2;
      }

      // ── Consume physics impulses (button whip or drag velocity) ──
      let extImpulse = impulseQueueRef.current;
      impulseQueueRef.current *= Math.max(0, 1 - dt * 10);
      if (Math.abs(impulseQueueRef.current) < 0.05) impulseQueueRef.current = 0;
      if (dragImpulseRef?.current) {
        extImpulse += dragImpulseRef.current * 0.65;
        dragImpulseRef.current *= 0.72;
        if (Math.abs(dragImpulseRef.current) < 0.04) dragImpulseRef.current = 0;
      }

      // ── 4-Node Cascading Travelling-Wave Spring Physics for Back Hair ──
      const headMotion = sim.lookX * 0.9 + Math.sin(t * 1.15) * 0.08 + (w ? Math.sin(t * 8.5) * 0.45 : 0);
      sim.hairV[0] += ((headMotion * -0.55 + extImpulse * 0.045) - sim.hair[0]) * 52.0 * dt - sim.hairV[0] * 6.0 * dt;
      sim.hair[0] += sim.hairV[0] * dt;
      for (let i = 1; i < 4; i++) {
        const target = sim.hair[i - 1] * 1.16 + Math.sin(t * (2.2 + i * 0.45) + i * 0.9) * 0.055;
        const k = 38.0 - i * 4.5;
        const damp = 5.4 - i * 0.55;
        sim.hairV[i] += (target - sim.hair[i]) * k * dt - sim.hairV[i] * damp * dt;
        sim.hair[i] += sim.hairV[i] * dt;
      }

      // Side locks spring pendulum (trailing head turn softly)
      const lockTarget = -sim.lookX * 0.68 + extImpulse * 0.06;
      sim.lockLV += (lockTarget - sim.lockL) * 44.0 * dt - sim.lockLV * 5.2 * dt;
      sim.lockL += sim.lockLV * dt;
      sim.lockRV += (lockTarget - sim.lockR) * 38.0 * dt - sim.lockRV * 4.8 * dt;
      sim.lockR += sim.lockRV * dt;

      // Ahoge bouncy cowlick spring
      const ahogeTarget = -sim.lookX * 0.85 + Math.sin(t * 3.1) * 0.14 + extImpulse * 0.12 + (hp ? 0.65 : 0);
      sim.ahogeV += (ahogeTarget - sim.ahoge) * 58.0 * dt - sim.ahogeV * 4.2 * dt;
      sim.ahoge += sim.ahogeV * dt;

      // ── Asymmetric Automatic Blinking ──
      if (ov && typeof ov.blink === 'number') {
        sim.blink = ov.blink;
      } else {
        if (sim.blinkPhase === 'open' && t >= sim.nextBlinkAt) {
          sim.blinkPhase = 'closing';
        } else if (sim.blinkPhase === 'closing') {
          sim.blink += dt * 12.5;
          if (sim.blink >= 1) {
            sim.blink = 1;
            sim.blinkPhase = 'opening';
          }
        } else if (sim.blinkPhase === 'opening') {
          sim.blink -= dt * 6.5;
          if (sim.blink <= 0) {
            sim.blink = 0;
            sim.blinkPhase = 'open';
            sim.nextBlinkAt = t + 2.8 + Math.random() * 2.8;
          }
        }
      }

      // ── Lip-sync animation ──
      sim.lipPhase += dt * 11.5;
      let mouthTarget = 0;
      if (ov && typeof ov.mouthOpen === 'number') {
        mouthTarget = ov.mouthOpen;
      } else if (spk && m !== 'sleep') {
        mouthTarget = 0.25 + 0.75 * Math.abs(Math.sin(sim.lipPhase)) * (0.65 + 0.35 * Math.sin(sim.lipPhase * 0.43));
      } else if (m === 'happy' || m === 'headpat') {
        mouthTarget = 0.92;
      }
      sim.mouthOpenSmooth += (mouthTarget - sim.mouthOpenSmooth) * Math.min(1, dt * 16.0);

      // ── Smooth action blends ──
      sim.walk += ((w ? 1 : 0) - sim.walk) * Math.min(1, dt * 8.5);
      sim.hop += ((hp ? 1 : 0) - sim.hop) * Math.min(1, dt * 14.0);
      sim.pout += ((m === 'pout' ? 1 : 0) - sim.pout) * Math.min(1, dt * 10.0);
      sim.happy += ((m === 'happy' || m === 'headpat' ? 1 : 0) - sim.happy) * Math.min(1, dt * 8.0);

      // Clear & blend state
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

      const canvasAspect = canvas.width / Math.max(1, canvas.height);
      const wireMode = rm === 'wireframe';

      // ── Non-overlapping dip-switch between Special Pose (read/sleep) and Standing Live2D Rig ──
      if (sim.specialBlend >= 0.5) {
        const poseAlpha = Math.min(1.0, (sim.specialBlend - 0.5) * 2.0);
        const poseUrl = rig.specialPoses?.[sim.lastPoseKey] || resolveSpriteSrc(oId, sim.lastPoseKey);
        const poseTex = getTexture(poseUrl);
        const pAsp = poseTex ? poseTex.aspect : sim.lastPoseKey === 'sleep' ? 1.45 : 0.46;
        const margin = 0.90;
        let psx = margin;
        let psy = margin;
        if (pAsp > canvasAspect) psy = margin * (canvasAspect / pAsp);
        else psx = margin * (pAsp / canvasAspect);

        const poseBreathe = Math.sin(t * (sim.lastPoseKey === 'sleep' ? 1.6 : 2.3));
        drawLayer(
          { cx: 0.5, cy: 0.5, w: 1.0, h: 1.0, depthZ: 0 },
          poseUrl,
          {
            hiMesh: true,
            alpha: poseAlpha,
            breathe: poseBreathe,
            breatheAmt: 0.65,
            wave: [0, poseBreathe * 0.08, poseBreathe * 0.14, poseBreathe * 0.2],
            waveAmt: 0.02,
            time: t,
            wireColor: [0.55, 0.90, 0.85],
          },
          psx,
          psy,
          wireMode,
        );
        return;
      }

      // ── Render True Multi-Layer Live2D Rig ──
      const rigAlpha = Math.min(1.0, (0.5 - sim.specialBlend) * 2.0);
      if (rigAlpha <= 0.02) return;

      const logicalAspect = rig.canvas.width / rig.canvas.height;
      const margin = rm === 'layers' ? 0.74 : 0.92;
      let sxFit = margin;
      let syFit = margin;
      if (logicalAspect > canvasAspect) syFit = margin * (canvasAspect / logicalAspect);
      else sxFit = margin * (logicalAspect / canvasAspect);

      const L = rig.layers;
      const bodySrc = rig.outfits?.[oId] || L.body.src;
      const breath = Math.sin(t * 2.25);
      const bobY =
        -sim.hop * 0.055 +
        Math.sin(t * 2.25) * 0.0055 -
        sim.happy * Math.abs(Math.sin(t * 5.2)) * 0.009;
      const lx = sim.lookX * (fl ? -1 : 1);
      const ly = sim.lookY;
      const headRot =
        -lx * 0.058 +
        Math.sin(t * 1.35) * 0.016 +
        sim.pout * Math.sin(t * 28.0) * 0.032 +
        (m === 'headpat' ? Math.sin(t * 5.8) * 0.045 : 0);
      const pivX = rig.headPivot.x;
      const pivY = rig.headPivot.y;
      const blush = Math.min(1, sim.happy * 0.85 + sim.pout * 0.55);

      const parX = (z) => lx * z * 0.038;
      const parY = (z) => ly * z * 0.022;

      const commonOpts = (z, extra = {}) => ({
        alpha: rigAlpha,
        flip: fl,
        dx: parX(z),
        dy: parY(z) + breath * -0.004 * (z > 0.1 ? 1.0 : 0.4),
        rot: z > -0.2 ? headRot * (z < 0.0 ? 0.25 : 1.0) : headRot * 0.45,
        pivotX: pivX,
        pivotY: pivY,
        bobY,
        time: t,
        ...extra,
      });

      // 1. Back hair (behind body & head, negative Z parallax + 4-node S-wave chain!)
      drawLayer(
        L.back_hair,
        L.back_hair.src,
        commonOpts(L.back_hair.depthZ, {
          hiMesh: true,
          wave: sim.hair,
          waveAmt: 0.145,
          wireColor: [0.68, 0.56, 0.96],
        }),
        sxFit,
        syFit,
        wireMode,
      );

      // 2. Headless Outfit Body (independent breathing + hip sway)
      drawLayer(
        L.body,
        bodySrc,
        {
          alpha: rigAlpha,
          flip: fl,
          dx: lx * -0.005,
          dy: 0,
          rot: -lx * 0.012,
          pivotX: 0.5,
          pivotY: 0.92,
          breathe: breath,
          breatheAmt: 0.95,
          bobY: bobY * 0.55,
          time: t,
          hiMesh: true,
          wireColor: [0.52, 0.86, 0.82],
        },
        sxFit,
        syFit,
        wireMode,
      );

      // 3. Clean Blank Head Base (neck-pivoted sphere with rosy blush)
      drawLayer(
        L.head_base,
        L.head_base.src,
        commonOpts(L.head_base.depthZ, { blush, hiMesh: true, wireColor: [0.98, 0.72, 0.68] }),
        sxFit,
        syFit,
        wireMode,
      );

      // 4. Eyes (real auto-blink squash, binocular iris tracking + micro-saccades, happy/wink/sleep lids)
      const isHappyEyes = m === 'happy' || m === 'headpat';
      const isWink = m === 'wink';
      const openScaleL = isHappyEyes || isWink ? 0 : Math.max(0.05, 1.0 - sim.blink);
      const openScaleR = isHappyEyes ? 0 : Math.max(0.05, 1.0 - sim.blink);
      const irisOffX = Math.max(-0.012, Math.min(0.012, (lx + sim.saccX) * 0.012));
      const irisOffY = Math.max(-0.007, Math.min(0.007, (ly + sim.saccY) * 0.007));

      // Left Eye
      if (isHappyEyes || isWink) {
        drawLayer(L.eyelid_happy, L.eyelid_happy.src, commonOpts(L.eyelid_happy.depthZ), sxFit, syFit, wireMode);
      } else if (sim.blink > 0.86) {
        drawLayer(L.eyelid_sleep, L.eyelid_sleep.src, commonOpts(L.eyelid_sleep.depthZ), sxFit, syFit, wireMode);
      } else {
        drawLayer(L.sclera_l, L.sclera_l.src, commonOpts(L.sclera_l.depthZ, { sy: openScaleL }), sxFit, syFit, wireMode);
        drawLayer(
          L.iris_l,
          L.iris_l.src,
          commonOpts(L.iris_l.depthZ, {
            dx: parX(L.iris_l.depthZ) + irisOffX,
            dy: parY(L.iris_l.depthZ) + irisOffY,
            sy: Math.max(0.08, openScaleL),
          }),
          sxFit,
          syFit,
          wireMode,
        );
        drawLayer(L.lashes_l, L.lashes_l.src, commonOpts(L.lashes_l.depthZ, { sy: Math.max(0.28, openScaleL) }), sxFit, syFit, wireMode);
      }

      // Right Eye
      if (isHappyEyes) {
        drawLayer(
          { ...L.eyelid_happy, cx: 0.578 },
          L.eyelid_happy.src,
          commonOpts(L.eyelid_happy.depthZ, { mirror: true }),
          sxFit,
          syFit,
          wireMode,
        );
      } else if (sim.blink > 0.86) {
        drawLayer(
          { ...L.eyelid_sleep, cx: 0.578 },
          L.eyelid_sleep.src,
          commonOpts(L.eyelid_sleep.depthZ, { mirror: true }),
          sxFit,
          syFit,
          wireMode,
        );
      } else {
        drawLayer(L.sclera_r, L.sclera_r.src, commonOpts(L.sclera_r.depthZ, { sy: openScaleR }), sxFit, syFit, wireMode);
        drawLayer(
          L.iris_r,
          L.iris_r.src,
          commonOpts(L.iris_r.depthZ, {
            dx: parX(L.iris_r.depthZ) + irisOffX,
            dy: parY(L.iris_r.depthZ) + irisOffY,
            sy: Math.max(0.08, openScaleR),
          }),
          sxFit,
          syFit,
          wireMode,
        );
        drawLayer(L.lashes_r, L.lashes_r.src, commonOpts(L.lashes_r.depthZ, { sy: Math.max(0.28, openScaleR) }), sxFit, syFit, wireMode);
      }

      // 5. Eyebrows (lift on happy/wink, furrow inward on tsundere pout!)
      const browDy = -sim.happy * 0.008 + sim.pout * 0.007 - ly * 0.004;
      const browRot = sim.pout * 0.22;
      drawLayer(
        L.brow_l,
        L.brow_l.src,
        commonOpts(L.brow_l.depthZ, { dy: parY(L.brow_l.depthZ) + browDy, rot: headRot + browRot }),
        sxFit,
        syFit,
        wireMode,
      );
      drawLayer(
        L.brow_r,
        L.brow_r.src,
        commonOpts(L.brow_r.depthZ, { dy: parY(L.brow_r.depthZ) + browDy, rot: headRot - browRot }),
        sxFit,
        syFit,
        wireMode,
      );

      // 6. Mouth (real-time talking lip-sync A / O / smile, or tsundere pout!)
      if (m === 'pout' && sim.mouthOpenSmooth < 0.25) {
        drawLayer(L.mouth_pout, L.mouth_pout.src, commonOpts(L.mouth_pout.depthZ), sxFit, syFit, wireMode);
      } else if (sim.mouthOpenSmooth > 0.56) {
        drawLayer(
          L.mouth_open_a,
          L.mouth_open_a.src,
          commonOpts(L.mouth_open_a.depthZ, { sy: 0.72 + 0.34 * sim.mouthOpenSmooth }),
          sxFit,
          syFit,
          wireMode,
        );
      } else if (sim.mouthOpenSmooth > 0.20) {
        drawLayer(
          L.mouth_open_o,
          L.mouth_open_o.src,
          commonOpts(L.mouth_open_o.depthZ, { sy: 0.70 + 0.42 * sim.mouthOpenSmooth }),
          sxFit,
          syFit,
          wireMode,
        );
      } else {
        drawLayer(L.mouth_smile, L.mouth_smile.src, commonOpts(L.mouth_smile.depthZ), sxFit, syFit, wireMode);
      }

      // 7. Side locks (tucked tightly directly BEHIND bangs so roots never float!)
      drawLayer(
        L.side_lock_l,
        L.side_lock_l.src,
        commonOpts(L.side_lock_l.depthZ, {
          hiMesh: true,
          wave: [0, sim.lockL * 0.4, sim.lockL * 0.85, sim.lockL * 1.25],
          waveAmt: 0.14,
          wireColor: [0.68, 0.56, 0.96],
        }),
        sxFit,
        syFit,
        wireMode,
      );
      drawLayer(
        L.side_lock_r,
        L.side_lock_r.src,
        commonOpts(L.side_lock_r.depthZ, {
          hiMesh: true,
          wave: [0, sim.lockR * 0.4, sim.lockR * 0.85, sim.lockR * 1.25],
          waveAmt: 0.14,
          wireColor: [0.68, 0.56, 0.96],
        }),
        sxFit,
        syFit,
        wireMode,
      );

      // 8. Front bangs + mint star hairpin (strongest foreground depth parallax!)
      drawLayer(
        L.bangs,
        L.bangs.src,
        commonOpts(L.bangs.depthZ, {
          hiMesh: true,
          wave: [0, sim.hair[0] * 0.18, sim.hair[1] * 0.34, sim.hair[2] * 0.48],
          waveAmt: 0.055,
          wireColor: [0.46, 0.96, 0.84],
        }),
        sxFit,
        syFit,
        wireMode,
      );

      // 9. Bouncy crown-pinned Ahoge cowlick
      drawLayer(
        L.ahoge,
        L.ahoge.src,
        commonOpts(L.ahoge.depthZ, {
          hiMesh: true,
          rot: headRot + sim.ahoge * 0.28,
          pivotX: L.ahoge.cx,
          pivotY: L.ahoge.cy + L.ahoge.h * 0.42,
          wireColor: [0.98, 0.84, 0.46],
        }),
        sxFit,
        syFit,
        wireMode,
      );
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      ro?.disconnect();
      texMap.forEach(({ tex }) => gl.deleteTexture(tex));
      [meshHi, meshLo].forEach((m) => {
        gl.deleteBuffer(m.posBuf);
        gl.deleteBuffer(m.uvBuf);
        gl.deleteBuffer(m.triBuf);
        gl.deleteBuffer(m.lineBuf);
      });
      gl.deleteProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, [lookTargetRef, dragImpulseRef]);

  if (fallback2d) {
    return (
      <img
        src={resolveSpriteSrc(outfit, mood)}
        alt="Hekomi-chan anime VTuber companion"
        className="hekomi-sprite-img"
        draggable={false}
      />
    );
  }

  return (
    <canvas
      ref={canvasRef}
      className="hekomi-live2d-canvas"
      data-hekomi-live2d="true"
      data-hekomi-rig-mode={rigMode}
      onPointerMove={
        interactivePreview
          ? (e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              previewLookRef.current = {
                x: Math.max(-1, Math.min(1, ((e.clientX - rect.left) / rect.width) * 2 - 1)),
                y: Math.max(-1, Math.min(1, ((e.clientY - rect.top) / rect.height) * 2 - 1)),
              };
            }
          : undefined
      }
      onPointerLeave={
        interactivePreview
          ? () => {
              previewLookRef.current = { x: 0, y: 0 };
            }
          : undefined
      }
    />
  );
}
