import React, { useEffect, useRef, useState } from 'react';
import { resolveSpriteSrc } from './sprites.js';

/**
 * Live2D-style 2.5D WebGL Deformable Mesh Renderer (Zero-dependency, ~5 KB)
 * Renders Hekomi-chan's studio-illustrated anime VTuber sprites onto a subdivided
 * 24x32 vertex mesh with:
 * - Curved 2.5D head/face perspective tracking (like Live2D Cubism)
 * - Isolated organic chest breathing (torso band only; face stays crisp)
 * - Delayed spring-physics hair & ahoge sway
 * - Soft hem/skirt sway while walking or dragging
 * - Smooth cross-fade between expressions and outfits
 */

const VERT_SRC = `
  attribute vec2 aPos;
  attribute vec2 aUv;

  uniform float uTime;
  uniform vec2 uLook;       // normalized cursor look (-1..1)
  uniform vec2 uSpring;     // delayed physics spring for hair/ahoge/hem
  uniform float uBreathe;   // 0..1 breathing cycle
  uniform float uWalk;      // 0..1 walking blend
  uniform float uHop;       // 0..1 hop lift
  uniform float uPout;      // 0..1 pout shake
  uniform float uHeadpat;   // 0..1 headpat squash/nod
  uniform float uSleep;     // 0..1 sleep blend
  uniform float uFlip;      // 1.0 or -1.0
  uniform vec2 uAspectFit;  // (scaleX, scaleY) to preserve sprite aspect ratio cleanly

  varying vec2 vUv;

  void main() {
    vUv = aUv;

    // uv.y = 0 at top of head, 1 at feet
    float v = aUv.y;
    float u = aUv.x;
    float cx = u - 0.5;

    // Region masks for Live2D-style bone weights
    float headMask = smoothstep(0.46, 0.24, v);
    float ahogeMask = smoothstep(0.18, 0.02, v);
    float hairTipMask = smoothstep(0.55, 0.20, v) * smoothstep(0.14, 0.36, abs(cx));
    float chestMask = exp(-pow((v - 0.52) / 0.14, 2.0));
    float hemMask = smoothstep(0.56, 0.80, v) * smoothstep(0.98, 0.82, v);
    float bodyLiftMask = smoothstep(0.95, 0.20, v);

    vec2 p = aPos;

    // 1. Organic chest breathing (gentle ribcage expansion & upper body rise)
    float br = sin(uBreathe) * (1.0 - 0.4 * uSleep);
    p.x += cx * chestMask * br * 0.028;
    p.y += bodyLiftMask * br * 0.014;

    // 2. Curved 2.5D Live2D head turn & tilt toward cursor
    float lx = uLook.x * uFlip * (1.0 - uSleep);
    float ly = uLook.y * (1.0 - uSleep);
    // Subtle cylindrical 2.5D parallax shift so inner face turns faster than silhouette edges
    float depthBulge = cos(clamp(cx * 2.4, -1.5, 1.5));
    p.x += headMask * lx * (0.048 + 0.024 * depthBulge);
    p.y -= headMask * ly * (0.026 + 0.016 * depthBulge);
    // Gentle Live2D head Z-roll when looking side to side
    float roll = -lx * 0.055 + sin(uTime * 1.45) * 0.018 * (1.0 - uSleep);
    float hcy = 0.42; // head pivot in clip-ish Y
    float dx = p.x;
    float dy = p.y - hcy;
    float cr = cos(roll * headMask);
    float sr = sin(roll * headMask);
    p.x = dx * cr - dy * sr;
    p.y = dy * cr + dx * sr + hcy;

    // 3. Delayed spring-physics sway for ahoge, side-hair tips, and skirt hem
    p.x += ahogeMask * (uSpring.x * 0.085 + sin(uTime * 3.8) * 0.014);
    p.y += ahogeMask * (abs(uSpring.x) * 0.02 + cos(uTime * 3.8) * 0.008);
    p.x += hairTipMask * (uSpring.x * 0.055 + sin(uTime * 2.6 + cx * 4.0) * 0.009);
    p.x += hemMask * (-uSpring.x * 0.045 + sin(uTime * 8.5) * 0.022 * uWalk);

    // 4. Walking bounce, elastic hop, headpat squash, and tsundere pout shake
    p.y += abs(sin(uTime * 9.2)) * 0.045 * uWalk * bodyLiftMask;
    p.x += sin(uTime * 9.2) * 0.022 * uWalk * bodyLiftMask;
    p.y += uHop * 0.11;
    p.x += sin(uTime * 36.0) * 0.028 * uPout * headMask;
    p.y -= uHeadpat * (0.024 * (0.5 + 0.5 * sin(uTime * 7.5))) * headMask;
    p.x += uHeadpat * sin(uTime * 4.6) * 0.024 * headMask;

    // Preserve natural sprite aspect ratio with slight safety margin so deformation never clips
    vec2 finalPos = vec2(p.x * uFlip * uAspectFit.x, p.y * uAspectFit.y);
    gl_Position = vec4(finalPos, 0.0, 1.0);
  }
`;

const FRAG_SRC = `
  precision mediump float;
  varying vec2 vUv;
  uniform sampler2D uTexA;
  uniform sampler2D uTexB;
  uniform float uBlend;
  uniform float uHeadpat;
  uniform float uTime;

  void main() {
    vec4 ca = texture2D(uTexA, vUv);
    vec4 cb = texture2D(uTexB, vUv);
    vec4 col = mix(ca, cb, uBlend);

    if (col.a < 0.02) discard;

    // Subtle glossy VTuber rim warmth when headpatted
    float rim = smoothstep(0.35, 0.02, vUv.y) * uHeadpat * 0.07 * (0.6 + 0.4 * sin(uTime * 6.0));
    col.rgb += vec3(1.0, 0.84, 0.92) * rim * col.a;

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

function buildGridGeometry(cols = 22, rows = 30) {
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let r = 0; r <= rows; r++) {
    const v = r / rows; // 0 top .. 1 bottom
    const y = 1.0 - v * 2.0; // +1 top .. -1 bottom
    for (let c = 0; c <= cols; c++) {
      const u = c / cols;
      const x = u * 2.0 - 1.0;
      positions.push(x, y);
      uvs.push(u, v);
    }
  }

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i0 = r * (cols + 1) + c;
      const i1 = i0 + 1;
      const i2 = i0 + (cols + 1);
      const i3 = i2 + 1;
      indices.push(i0, i2, i1, i1, i2, i3);
    }
  }

  return {
    positions: new Float32Array(positions),
    uvs: new Float32Array(uvs),
    indices: new Uint16Array(indices),
  };
}

export default function Live2DStage({
  outfit = 'hoodie',
  mood = 'idle',
  walking = false,
  faceLeft = false,
  hopping = false,
  interactivePreview = false,
  lookTargetRef = null,
}) {
  const canvasRef = useRef(null);
  const [fallback2d, setFallback2d] = useState(false);

  const spriteSrc = resolveSpriteSrc(outfit, mood);
  const propsRef = useRef({ spriteSrc, mood, walking, faceLeft, hopping, interactivePreview });
  propsRef.current = { spriteSrc, mood, walking, faceLeft, hopping, interactivePreview };

  const glStateRef = useRef(null);
  const previewLookRef = useRef({ x: 0, y: 0 });

  // Swap texture smoothly with Live2D cross-fade whenever spriteSrc changes
  useEffect(() => {
    const st = glStateRef.current;
    if (!st || st.currentSrc === spriteSrc) return;
    st.loadTexture(spriteSrc);
  }, [spriteSrc]);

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

    const geo = buildGridGeometry(22, 30);

    const posBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
    gl.bufferData(gl.ARRAY_BUFFER, geo.positions, gl.STATIC_DRAW);

    const uvBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, uvBuf);
    gl.bufferData(gl.ARRAY_BUFFER, geo.uvs, gl.STATIC_DRAW);

    const idxBuf = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, geo.indices, gl.STATIC_DRAW);

    const aPos = gl.getAttribLocation(prog, 'aPos');
    const aUv = gl.getAttribLocation(prog, 'aUv');

    const uniforms = {
      uTime: gl.getUniformLocation(prog, 'uTime'),
      uLook: gl.getUniformLocation(prog, 'uLook'),
      uSpring: gl.getUniformLocation(prog, 'uSpring'),
      uBreathe: gl.getUniformLocation(prog, 'uBreathe'),
      uWalk: gl.getUniformLocation(prog, 'uWalk'),
      uHop: gl.getUniformLocation(prog, 'uHop'),
      uPout: gl.getUniformLocation(prog, 'uPout'),
      uHeadpat: gl.getUniformLocation(prog, 'uHeadpat'),
      uSleep: gl.getUniformLocation(prog, 'uSleep'),
      uFlip: gl.getUniformLocation(prog, 'uFlip'),
      uAspectFit: gl.getUniformLocation(prog, 'uAspectFit'),
      uTexA: gl.getUniformLocation(prog, 'uTexA'),
      uTexB: gl.getUniformLocation(prog, 'uTexB'),
      uBlend: gl.getUniformLocation(prog, 'uBlend'),
    };

    const makeTexture = () => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0]));
      return t;
    };

    const texCache = new Map();
    let texA = makeTexture();
    let texB = texA;
    let blend = 1.0;
    let imgAspect = 0.45;
    let disposed = false;

    const loadTexture = (url) => {
      glStateRef.current.currentSrc = url;
      const applyReady = (entry) => {
        if (disposed) return;
        texA = texB;
        texB = entry.tex;
        imgAspect = entry.aspect;
        blend = texA === texB ? 1.0 : 0.0;
      };
      if (texCache.has(url)) {
        applyReady(texCache.get(url));
        return;
      }
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (disposed) return;
        const t = makeTexture();
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        const entry = { tex: t, aspect: img.naturalWidth / Math.max(1, img.naturalHeight) };
        texCache.set(url, entry);
        applyReady(entry);
      };
      img.src = url;
    };

    glStateRef.current = { currentSrc: '', loadTexture };
    loadTexture(propsRef.current.spriteSrc);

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

    // Smoothly damped spring physics state
    const sim = {
      lookX: 0,
      lookY: 0,
      springX: 0,
      springVx: 0,
      walk: 0,
      hop: 0,
      pout: 0,
      headpat: 0,
      sleep: 0,
    };

    let rafId = 0;
    let start = performance.now();
    let prev = start;

    const tick = (now) => {
      if (disposed) return;
      rafId = requestAnimationFrame(tick);

      const dt = Math.min(0.05, Math.max(0.004, (now - prev) / 1000));
      prev = now;
      const t = (now - start) / 1000;

      const { mood: m, walking: w, faceLeft: fl, hopping: hp, interactivePreview: prevMode } = propsRef.current;
      const targetPtr = prevMode ? previewLookRef.current : lookTargetRef?.current || { x: 0, y: 0 };

      // Smooth cursor tracking
      sim.lookX += (targetPtr.x - sim.lookX) * Math.min(1, dt * 8.5);
      sim.lookY += (targetPtr.y - sim.lookY) * Math.min(1, dt * 8.5);

      // Second-order spring pendulum for ahoge/hair physics
      const springTarget = sim.lookX * 0.85 + (w ? Math.sin(t * 9.2) * 0.45 : 0);
      const force = (springTarget - sim.springX) * 42.0 - sim.springVx * 5.8;
      sim.springVx += force * dt;
      sim.springX += sim.springVx * dt;

      sim.walk += ((w ? 1 : 0) - sim.walk) * Math.min(1, dt * 9);
      sim.hop += ((hp ? 1 : 0) - sim.hop) * Math.min(1, dt * 14);
      sim.pout += ((m === 'pout' ? 1 : 0) - sim.pout) * Math.min(1, dt * 10);
      sim.headpat += ((m === 'headpat' || m === 'happy' ? 1 : 0) - sim.headpat) * Math.min(1, dt * 8);
      sim.sleep += ((m === 'sleep' ? 1 : 0) - sim.sleep) * Math.min(1, dt * 6);
      if (blend < 1.0) blend = Math.min(1.0, blend + dt * 6.5);

      // Compute aspect-preserving fit inside canvas with 8% safe margin for spring deformation
      const canvasAspect = canvas.width / Math.max(1, canvas.height);
      const margin = 0.90;
      let sx = margin;
      let sy = margin;
      if (imgAspect > canvasAspect) {
        sy = margin * (canvasAspect / imgAspect);
      } else {
        sx = margin * (imgAspect / canvasAspect);
      }

      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

      gl.useProgram(prog);

      gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
      gl.enableVertexAttribArray(aPos);
      gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

      gl.bindBuffer(gl.ARRAY_BUFFER, uvBuf);
      gl.enableVertexAttribArray(aUv);
      gl.vertexAttribPointer(aUv, 2, gl.FLOAT, false, 0, 0);

      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texA);
      gl.uniform1i(uniforms.uTexA, 0);

      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, texB);
      gl.uniform1i(uniforms.uTexB, 1);

      gl.uniform1f(uniforms.uBlend, blend);
      gl.uniform1f(uniforms.uTime, t);
      gl.uniform2f(uniforms.uLook, sim.lookX, sim.lookY);
      gl.uniform2f(uniforms.uSpring, sim.springX, 0);
      gl.uniform1f(uniforms.uBreathe, t * (m === 'sleep' ? 1.55 : 2.35));
      gl.uniform1f(uniforms.uWalk, sim.walk);
      gl.uniform1f(uniforms.uHop, sim.hop);
      gl.uniform1f(uniforms.uPout, sim.pout);
      gl.uniform1f(uniforms.uHeadpat, sim.headpat);
      gl.uniform1f(uniforms.uSleep, sim.sleep);
      gl.uniform1f(uniforms.uFlip, fl ? -1.0 : 1.0);
      gl.uniform2f(uniforms.uAspectFit, sx, sy);

      gl.drawElements(gl.TRIANGLES, geo.indices.length, gl.UNSIGNED_SHORT, 0);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      ro?.disconnect();
      texCache.forEach((e) => gl.deleteTexture(e.tex));
      gl.deleteBuffer(posBuf);
      gl.deleteBuffer(uvBuf);
      gl.deleteBuffer(idxBuf);
      gl.deleteProgram(prog);
      glStateRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (fallback2d) {
    return (
      <img
        src={spriteSrc}
        alt="Hekomi-chan"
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
      onPointerMove={(e) => {
        if (!interactivePreview) return;
        const rect = e.currentTarget.getBoundingClientRect();
        const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
        const ny = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1;
        previewLookRef.current = { x: Math.max(-1, Math.min(1, nx)), y: Math.max(-1, Math.min(1, ny)) };
      }}
      onPointerLeave={() => {
        if (interactivePreview) previewLookRef.current = { x: 0, y: 0 };
      }}
    />
  );
}
