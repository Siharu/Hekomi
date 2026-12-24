import React, { useEffect, useRef, useState } from 'react';
import { resolveSpriteSrc } from './sprites.js';

/**
 * Full-Body Articulated Multi-Layer Live2D WebGL VTuber Engine (Zero dependencies, 60fps)
 *
 * Renders Hekomi-chan from amodal separated transparent WebP layers in painter's order:
 *   back_hair → leg_l / leg_r → arm_l / arm_r → torso → side_locks → head_base
 *   → sclera / iris (binocular tracking + micro-saccades) / lashes / eyelids (auto blink)
 *   → brows (local-pivot furrow!) → mouth (lip-sync) → bangs → ahoge
 *
 * Features:
 * - True articulated full-body walking (bipedal leg stride + foot lift + counter-arm swing + bounce)
 * - Playful dangling leg kicks & raised arms while dragging
 * - Cheerful waving right arm on happy / headpat reactions
 * - Exact local-pivot rotation (uLocalRot) for eyebrows + global pivot rotation (uRot) for limbs/head
 * - Locked facial depthZ (0.42) so eyelashes, scleras, irises & brows never detach on head turns
 * - 4-node cascading S-wave hair physics chain + drag/whip spring impulses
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
  uniform float uLocalRot;   // local rotation radians around layer own center (brows!)
  uniform float uRot;        // rotation radians around uPivot (limbs/head/ahoge!)
  uniform vec2 uPivot;       // pivot in normalized 0..1 space
  uniform vec2 uScale;       // local (sx, sy) scale around layer center
  uniform vec4 uWave;        // 4-node cascading S-wave chain (s0, s1, s2, s3)
  uniform float uWaveAmt;    // amplitude of travelling wave deformation
  uniform float uBreathe;    // ribcage breathing cycle (sin wave)
  uniform float uBreatheAmt; // 0 for rigid layers, >0 for torso
  uniform float uWalk;       // 0..1 walking blend
  uniform float uTime;
  uniform float uFlipPivot;  // extra vertical bounce y offset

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
    local.y += abs(chain) * pin * abs(uWaveAmt) * 0.14;

    // 2. Organic ribcage breathing expansion & skirt hem sway on torso layer
    if (uBreatheAmt > 0.0) {
      float chestMask = exp(-pow((v - 0.22) / 0.15, 2.0));
      local.x += (aUv.x - 0.5) * chestMask * uBreathe * uBreatheAmt * 0.052;
      local.y -= smoothstep(0.55, 0.08, v) * uBreathe * uBreatheAmt * 0.012;
      // Subtle pleated skirt sway during walking
      float hem = smoothstep(0.32, 0.56, v) * smoothstep(0.75, 0.52, v);
      local.x += sin(uTime * 7.8) * 0.022 * uWalk * hem;
    }

    // 3. Scale local into canvas units & apply exact local-center rotation (eyebrow furrow, etc.)
    float ar = 500.0 / 860.0;
    vec2 ofs = local * uRect.zw;
    if (abs(uLocalRot) > 0.0001) {
      vec2 ld = vec2(ofs.x * ar, ofs.y);
      float lc = cos(uLocalRot);
      float ls = sin(uLocalRot);
      vec2 lr = vec2(ld.x * lc - ld.y * ls, ld.x * ls + ld.y * lc);
      ofs = vec2(lr.x / ar, lr.y);
    }

    // Place in normalized 0..1 canvas space
    vec2 p = uRect.xy + ofs + uShift;

    // 4. Global pivot rotation (head roll around neck pivot / limb swing around shoulder & hip!)
    if (abs(uRot) > 0.0001) {
      vec2 d = p - uPivot;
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
  uniform float uWireMode;
  uniform vec3 uWireColor;

  void main() {
    if (uWireMode > 0.5) {
      gl_FragColor = vec4(uWireColor, 0.62);
      return;
    }
    vec4 col = texture2D(uTex, vUv);
    col.a *= uAlpha;
    if (col.a < 0.02) discard;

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
  dragging = false,
  speaking = false,
  rigMode = 'normal', // 'normal' | 'wireframe' | 'layers'
  paramsOverride = null,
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
    dragging,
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
    dragging,
    speaking,
    rigMode,
    paramsOverride,
    interactivePreview,
  };

  const previewLookRef = useRef({ x: 0, y: 0 });
  const impulseQueueRef = useRef(0);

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
      uLocalRot: gl.getUniformLocation(prog, 'uLocalRot'),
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
        Object.values(manifest.layers || {}).forEach((l) => getTexture(l.src));
        Object.values(manifest.outfits || {}).forEach((src) => getTexture(src));
        Object.values(manifest.outfitParts || {}).forEach((partMap) => {
          Object.values(partMap).forEach((src) => getTexture(src));
        });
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

    const sim = {
      lookX: 0,
      lookY: 0,
      saccX: 0,
      saccY: 0,
      nextSaccAt: 1.8,
      hair: [0, 0, 0, 0],
      hairV: [0, 0, 0, 0],
      ahoge: 0,
      ahogeV: 0,
      lockL: 0,
      lockLV: 0,
      lockR: 0,
      lockRV: 0,
      blink: 0,
      blinkPhase: 'open',
      nextBlinkAt: 2.8,
      walk: 0,
      walkPhase: 0,
      drag: 0,
      hop: 0,
      pout: 0,
      happy: 0,
      specialBlend: 0,
      explodeBlend: 0,
      lastPoseKey: 'read',
      lipPhase: 0,
      mouthOpenSmooth: 0,
    };

    const drawLayer = (spec, src, opts = {}, sxFit = 1, syFit = 1, wireMode = false) => {
      const texEntry = getTexture(src);
      if (!texEntry) return;

      const mesh = opts.hiMesh ? meshHi : meshLo;
      const explode = sim.explodeBlend;
      const explodeX = explode * (spec.depthZ || 0) * 0.22;
      const explodeY = explode * (spec.depthZ || 0) * -0.02;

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
      gl.uniform1f(u.uLocalRot, opts.localRot || 0);
      gl.uniform1f(u.uRot, opts.rot || 0);
      gl.uniform2f(u.uPivot, opts.pivotX ?? 0.5, opts.pivotY ?? 0.362);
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
        dragging: drg,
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

      // Micro-saccades
      if (t >= sim.nextSaccAt) {
        sim.saccX = (Math.random() - 0.5) * 0.22;
        sim.saccY = (Math.random() - 0.5) * 0.12;
        sim.nextSaccAt = t + 1.4 + Math.random() * 2.2;
      }

      // Physics impulses
      let extImpulse = impulseQueueRef.current;
      impulseQueueRef.current *= Math.max(0, 1 - dt * 10);
      if (Math.abs(impulseQueueRef.current) < 0.05) impulseQueueRef.current = 0;
      if (dragImpulseRef?.current) {
        extImpulse += dragImpulseRef.current * 0.65;
        dragImpulseRef.current *= 0.72;
        if (Math.abs(dragImpulseRef.current) < 0.04) dragImpulseRef.current = 0;
      }

      // ── Action Blends & Walk Stride Phase ──
      sim.walk += ((w ? 1 : 0) - sim.walk) * Math.min(1, dt * 9.0);
      sim.drag += ((drg ? 1 : 0) - sim.drag) * Math.min(1, dt * 12.0);
      sim.hop += ((hp ? 1 : 0) - sim.hop) * Math.min(1, dt * 14.0);
      sim.pout += ((m === 'pout' ? 1 : 0) - sim.pout) * Math.min(1, dt * 10.0);
      sim.happy += ((m === 'happy' || m === 'headpat' ? 1 : 0) - sim.happy) * Math.min(1, dt * 8.0);
      sim.walkPhase += dt * (sim.walk > 0.05 ? 7.8 : 0.0);

      // ── 4-Node Cascading Hair Physics Chain ──
      const headMotion = sim.lookX * 0.85 + Math.sin(t * 1.15) * 0.08 + Math.sin(sim.walkPhase) * 0.35 * sim.walk;
      sim.hairV[0] += ((headMotion * -0.5 + extImpulse * 0.045) - sim.hair[0]) * 52.0 * dt - sim.hairV[0] * 6.0 * dt;
      sim.hair[0] += sim.hairV[0] * dt;
      for (let i = 1; i < 4; i++) {
        const target = sim.hair[i - 1] * 1.14 + Math.sin(t * (2.2 + i * 0.45) + i * 0.9) * 0.05;
        sim.hairV[i] += (target - sim.hair[i]) * (38.0 - i * 4.5) * dt - sim.hairV[i] * (5.4 - i * 0.55) * dt;
        sim.hair[i] += sim.hairV[i] * dt;
      }

      const lockTarget = -sim.lookX * 0.58 + extImpulse * 0.055 + Math.sin(sim.walkPhase) * 0.2 * sim.walk;
      sim.lockLV += (lockTarget - sim.lockL) * 44.0 * dt - sim.lockLV * 5.2 * dt;
      sim.lockL += sim.lockLV * dt;
      sim.lockRV += (lockTarget - sim.lockR) * 38.0 * dt - sim.lockRV * 4.8 * dt;
      sim.lockR += sim.lockRV * dt;

      const ahogeTarget = -sim.lookX * 0.8 + Math.sin(t * 3.1) * 0.14 + extImpulse * 0.12 + (hp ? 0.65 : 0);
      sim.ahogeV += (ahogeTarget - sim.ahoge) * 58.0 * dt - sim.ahogeV * 4.2 * dt;
      sim.ahoge += sim.ahogeV * dt;

      // ── Auto Blink ──
      if (ov && typeof ov.blink === 'number') {
        sim.blink = ov.blink;
      } else {
        if (sim.blinkPhase === 'open' && t >= sim.nextBlinkAt) sim.blinkPhase = 'closing';
        else if (sim.blinkPhase === 'closing') {
          sim.blink += dt * 12.5;
          if (sim.blink >= 1) { sim.blink = 1; sim.blinkPhase = 'opening'; }
        } else if (sim.blinkPhase === 'opening') {
          sim.blink -= dt * 6.5;
          if (sim.blink <= 0) {
            sim.blink = 0;
            sim.blinkPhase = 'open';
            sim.nextBlinkAt = t + 2.8 + Math.random() * 2.8;
          }
        }
      }

      // ── Lip-Sync ──
      sim.lipPhase += dt * 11.5;
      let mouthTarget = 0;
      if (ov && typeof ov.mouthOpen === 'number') mouthTarget = ov.mouthOpen;
      else if (spk && m !== 'sleep') {
        mouthTarget = 0.25 + 0.75 * Math.abs(Math.sin(sim.lipPhase)) * (0.65 + 0.35 * Math.sin(sim.lipPhase * 0.43));
      } else if (m === 'happy' || m === 'headpat') mouthTarget = 0.92;
      sim.mouthOpenSmooth += (mouthTarget - sim.mouthOpenSmooth) * Math.min(1, dt * 16.0);

      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

      const canvasAspect = canvas.width / Math.max(1, canvas.height);
      const wireMode = rm === 'wireframe';

      // ── Non-overlapping dip-switch for Special Full-Body Poses (read / sleep) ──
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

      // ── Articulated Full-Body Multi-Layer Live2D Rig ──
      const rigAlpha = Math.min(1.0, (0.5 - sim.specialBlend) * 2.0);
      if (rigAlpha <= 0.02) return;

      const logicalAspect = rig.canvas.width / rig.canvas.height;
      const margin = rm === 'layers' ? 0.74 : 0.92;
      let sxFit = margin;
      let syFit = margin;
      if (logicalAspect > canvasAspect) syFit = margin * (canvasAspect / logicalAspect);
      else sxFit = margin * (logicalAspect / canvasAspect);

      const L = rig.layers;
      const br = rig.bodyRect || { cx: 0.5, cy: 0.646, w: 0.68, h: 0.64 };
      const parts = rig.outfitParts?.[oId] || null;
      const bp = rig.bodyPivots?.[oId] || {
        armL: { x: 0.364, y: 0.40 },
        armR: { x: 0.636, y: 0.40 },
        legL: { x: 0.435, y: 0.64 },
        legR: { x: 0.565, y: 0.64 },
      };

      const breath = Math.sin(t * 2.25);
      const walkBounce = -Math.abs(Math.sin(sim.walkPhase)) * 0.020 * sim.walk;
      const idleBob = Math.sin(t * 2.25) * 0.004;
      const bodyBobY = -sim.hop * 0.055 + walkBounce + idleBob - sim.happy * Math.abs(Math.sin(t * 5.2)) * 0.009;
      const headBobY = bodyBobY + breath * -0.0025;

      const lx = sim.lookX * (fl ? -1 : 1);
      const ly = sim.lookY;
      const torsoSway = Math.sin(sim.walkPhase) * 0.032 * sim.walk - lx * 0.014;
      const headRot =
        -lx * 0.052 +
        Math.sin(t * 1.35) * 0.014 +
        sim.pout * Math.sin(t * 28.0) * 0.028 +
        (m === 'headpat' ? Math.sin(t * 5.8) * 0.042 : 0) +
        Math.sin(sim.walkPhase) * 0.025 * sim.walk;
      const pivX = rig.headPivot.x;
      const pivY = rig.headPivot.y;
      const blush = Math.min(1, sim.happy * 0.85 + sim.pout * 0.55);

      // Cohesive Live2D Cubism parallax (never tears layers apart at Head X = ±1!)
      const parX = (z) => lx * z * 0.032;
      const parY = (z) => ly * z * 0.018;

      const commonOpts = (z, extra = {}) => ({
        alpha: rigAlpha,
        flip: fl,
        dx: parX(z),
        dy: parY(z),
        rot: z > -0.15 ? headRot : headRot * 0.45,
        pivotX: pivX,
        pivotY: pivY,
        bobY: headBobY,
        time: t,
        ...extra,
      });

      // 1. Back hair (behind body & head, 4-node S-wave chain)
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

      // 2. Articulated Body (Leg L, Leg R, Arm L, Arm R, Torso)
      if (parts) {
        const s = Math.sin(sim.walkPhase);
        const legLiftL = Math.max(0, Math.cos(sim.walkPhase)) * 0.022 * sim.walk;
        const legLiftR = Math.max(0, Math.cos(sim.walkPhase + Math.PI)) * 0.022 * sim.walk;

        // Bipedal front-facing stride (mild natural ±0.16 rad + foot lift squash, zero jumping-jack split!)
        const dragKick = Math.sin(t * 11.5) * 0.18 * sim.drag;
        const legLRot = s * 0.15 * sim.walk + dragKick;
        const legRRot = -s * 0.15 * sim.walk - dragKick;

        // Counter-phase arm swing on walk, playful raised arms on drag, cheerful waving right arm on happy/headpat!
        const idleArm = Math.sin(t * 2.25) * 0.032;
        const walkArmL = Math.max(-0.10, s * 0.34) * sim.walk;
        const walkArmR = Math.min(0.10, s * 0.34) * sim.walk;
        const happyWaveR = sim.happy * (-0.82 + Math.sin(t * 9.5) * 0.26);
        const happyLiftL = sim.happy * 0.16;
        const poutFlare = sim.pout * 0.14;
        const dragArm = sim.drag * 0.44;

        const armLRot = idleArm + walkArmL + happyLiftL + poutFlare + dragArm;
        const armRRot = -idleArm + walkArmR + happyWaveR - poutFlare - dragArm;

        const bodyRect = { cx: br.cx, cy: br.cy, w: br.w, h: br.h, depthZ: -0.06 };
        const legSpec = { cx: br.cx, cy: br.cy, w: br.w, h: br.h, depthZ: -0.10 };
        const armSpec = { cx: br.cx, cy: br.cy, w: br.w, h: br.h, depthZ: -0.08 };

        // Left Leg
        drawLayer(
          legSpec,
          parts.leg_l,
          {
            alpha: rigAlpha,
            flip: fl,
            dx: lx * -0.004,
            dy: -legLiftL,
            sy: 1.0 - legLiftL * 1.4 - sim.hop * 0.04,
            rot: legLRot,
            pivotX: bp.legL.x,
            pivotY: bp.legL.y,
            bobY: bodyBobY * 0.5,
            time: t,
            hiMesh: false,
            wireColor: [0.45, 0.78, 0.96],
          },
          sxFit,
          syFit,
          wireMode,
        );

        // Right Leg
        drawLayer(
          legSpec,
          parts.leg_r,
          {
            alpha: rigAlpha,
            flip: fl,
            dx: lx * -0.004,
            dy: -legLiftR,
            sy: 1.0 - legLiftR * 1.4 - sim.hop * 0.04,
            rot: legRRot,
            pivotX: bp.legR.x,
            pivotY: bp.legR.y,
            bobY: bodyBobY * 0.5,
            time: t,
            hiMesh: false,
            wireColor: [0.45, 0.78, 0.96],
          },
          sxFit,
          syFit,
          wireMode,
        );

        // Left Arm (behind torso shoulder cap!)
        drawLayer(
          armSpec,
          parts.arm_l,
          {
            alpha: rigAlpha,
            flip: fl,
            dx: lx * -0.004,
            dy: 0,
            rot: armLRot + torsoSway * 0.6,
            pivotX: bp.armL.x,
            pivotY: bp.armL.y,
            bobY: bodyBobY,
            time: t,
            hiMesh: false,
            wireColor: [0.96, 0.64, 0.78],
          },
          sxFit,
          syFit,
          wireMode,
        );

        // Right Arm (behind torso shoulder cap!)
        drawLayer(
          armSpec,
          parts.arm_r,
          {
            alpha: rigAlpha,
            flip: fl,
            dx: lx * -0.004,
            dy: 0,
            rot: armRRot + torsoSway * 0.6,
            pivotX: bp.armR.x,
            pivotY: bp.armR.y,
            bobY: bodyBobY,
            time: t,
            hiMesh: false,
            wireColor: [0.96, 0.64, 0.78],
          },
          sxFit,
          syFit,
          wireMode,
        );

        // Torso (neck collar + chest + skirt/shorts)
        drawLayer(
          bodyRect,
          parts.torso,
          {
            alpha: rigAlpha,
            flip: fl,
            dx: lx * -0.004,
            dy: 0,
            rot: torsoSway,
            pivotX: 0.5,
            pivotY: 0.72,
            breathe: breath,
            breatheAmt: 0.95,
            bobY: bodyBobY,
            time: t,
            hiMesh: true,
            wireColor: [0.52, 0.86, 0.82],
          },
          sxFit,
          syFit,
          wireMode,
        );
      } else {
        drawLayer(
          L.body,
          rig.outfits?.[oId] || L.body.src,
          {
            alpha: rigAlpha,
            flip: fl,
            breathe: breath,
            breatheAmt: 0.95,
            bobY: bodyBobY,
            time: t,
            hiMesh: true,
          },
          sxFit,
          syFit,
          wireMode,
        );
      }

      // 3. Side locks (behind head_base, over shoulders!)
      drawLayer(
        L.side_lock_l,
        L.side_lock_l.src,
        commonOpts(L.side_lock_l.depthZ, {
          hiMesh: true,
          wave: [0, sim.lockL * 0.4, sim.lockL * 0.8, sim.lockL * 1.15],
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
          wave: [0, sim.lockR * 0.4, sim.lockR * 0.8, sim.lockR * 1.15],
          waveAmt: 0.14,
          wireColor: [0.68, 0.56, 0.96],
        }),
        sxFit,
        syFit,
        wireMode,
      );

      // 4. Clean Blank Head Base (sits seamlessly in collar!)
      drawLayer(
        L.head_base,
        L.head_base.src,
        commonOpts(L.head_base.depthZ, { blush, hiMesh: true, wireColor: [0.98, 0.72, 0.68] }),
        sxFit,
        syFit,
        wireMode,
      );

      // 5. Eyes (ALL locked at depthZ=0.42 so lashes NEVER detach from sclera!)
      const isHappyEyes = m === 'happy' || m === 'headpat';
      const isWink = m === 'wink';
      const openScaleL = isHappyEyes || isWink ? 0 : Math.max(0.05, 1.0 - sim.blink);
      const openScaleR = isHappyEyes ? 0 : Math.max(0.05, 1.0 - sim.blink);
      const irisOffX = Math.max(-0.008, Math.min(0.008, (lx + sim.saccX) * 0.008));
      const irisOffY = Math.max(-0.0045, Math.min(0.0045, (ly + sim.saccY) * 0.0045));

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

      // 6. Eyebrows (exact uLocalRot around EACH brow's own center!)
      const browDy = -sim.happy * 0.007 + sim.pout * 0.007 - ly * 0.003;
      const browLocalRot = sim.pout * 0.22;
      drawLayer(
        L.brow_l,
        L.brow_l.src,
        commonOpts(L.brow_l.depthZ, { dy: parY(L.brow_l.depthZ) + browDy, localRot: browLocalRot }),
        sxFit,
        syFit,
        wireMode,
      );
      drawLayer(
        L.brow_r,
        L.brow_r.src,
        commonOpts(L.brow_r.depthZ, { dy: parY(L.brow_r.depthZ) + browDy, localRot: -browLocalRot }),
        sxFit,
        syFit,
        wireMode,
      );

      // 7. Mouth (lip-sync A / O / smile / pout)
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

      // 8. Front bangs + mint star hairpin
      drawLayer(
        L.bangs,
        L.bangs.src,
        commonOpts(L.bangs.depthZ, {
          hiMesh: true,
          wave: [0, sim.hair[0] * 0.16, sim.hair[1] * 0.30, sim.hair[2] * 0.44],
          waveAmt: 0.052,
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
          localRot: sim.ahoge * 0.26,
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
