import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { FACE_DECAL_TEXTURES } from './sprites.js';

/**
 * Lazy-loaded Interactive 3D Viewer for sculpted Blender Hekomi-chan (hekomi-v2.glb)
 * Supports:
 * - 3 real-time shading modes: 'textured' (wrapped multi-view sprites), 'clay', 'wireframe'
 * - 6 outfits: 'hoodie', 'school', 'date', 'cyber', 'pajama', 'base'
 * - 6 expressions/poses: 'idle', 'happy', 'pout', 'wink', 'read', 'sleep'
 * - 3D Props: Prop_MangaBook (reading), Prop_SleepPillow (sleeping)
 * - Hierarchical pivot animation (cursor tracking, breathing, auto-blink, hair sway, walk, sleep)
 * - Smooth 360° pointer drag-to-orbit + quick camera angles (front, side, back, threeq, spin)
 */

const GLB_URL = '/hekomi-chan/hekomi-v2.glb';

const CAMERA_PRESETS = {
  front: 0,
  threeq: 0.48,
  side: Math.PI / 2,
  back: Math.PI,
};

const OUTFIT_PREFIXES = {
  hoodie: 'Outfit_Hoodie',
  school: 'Outfit_School',
  date: 'Outfit_Date',
  cyber: 'Outfit_Cyber',
  pajama: 'Outfit_Pajama',
};

export default function Hekomi3DStage({
  outfit = 'hoodie',
  mood = 'idle',
  shaderMode = 'textured', // 'textured' | 'clay' | 'wireframe'
  cameraView = 'threeq', // 'front' | 'threeq' | 'side' | 'back'
  autoSpin = false,
  walking = false,
  hopping = false,
  interactivePreview = false,
  lookTargetRef = null,
  onFallback = null,
}) {
  const hostRef = useRef(null);
  const [status, setStatus] = useState('loading'); // loading | ready | error
  const propsRef = useRef({ outfit, mood, shaderMode, cameraView, autoSpin, walking, hopping, interactivePreview });
  propsRef.current = { outfit, mood, shaderMode, cameraView, autoSpin, walking, hopping, interactivePreview };

  const orbitRef = useRef({ yaw: CAMERA_PRESETS[cameraView] ?? 0.48, targetYaw: CAMERA_PRESETS[cameraView] ?? 0.48, pitch: 0.08, dragging: false, lastX: 0, lastY: 0 });
  const previewLookRef = useRef({ x: 0, y: 0 });

  useEffect(() => {
    if (cameraView in CAMERA_PRESETS) {
      orbitRef.current.targetYaw = CAMERA_PRESETS[cameraView];
    }
  }, [cameraView]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'default' });
    } catch {
      setStatus('error');
      onFallback?.();
      return undefined;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;
    renderer.domElement.className = 'hekomi-3d-canvas';
    renderer.domElement.setAttribute('data-hekomi-3d', 'true');
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 20);
    camera.position.set(0, 0.84, 3.55);

    // Soft studio 3-point lighting matching Blender Cycles setup
    const hemi = new THREE.HemisphereLight(0xf6f8ff, 0x3a344c, 1.05);
    scene.add(hemi);
    const keyLight = new THREE.DirectionalLight(0xfff5ec, 1.25);
    keyLight.position.set(2.2, 2.8, 3.0);
    scene.add(keyLight);
    const fillLight = new THREE.DirectionalLight(0xd9e8ff, 0.65);
    fillLight.position.set(-2.6, 1.4, 2.0);
    scene.add(fillLight);
    const rimLight = new THREE.DirectionalLight(0x9ff2df, 0.92);
    rimLight.position.set(0.2, 2.2, -2.8);
    scene.add(rimLight);

    const stageGroup = new THREE.Group();
    scene.add(stageGroup);

    const resize = () => {
      const w = Math.max(80, host.clientWidth || 220);
      const h = Math.max(80, host.clientHeight || 280);
      renderer.setSize(w, h, false);
      renderer.domElement.style.width = `${w}px`;
      renderer.domElement.style.height = `${h}px`;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    ro?.observe(host);

    // Reusable studio Clay + Wireframe materials
    const clayMat = new THREE.MeshStandardMaterial({
      color: 0xe2dbd3,
      roughness: 0.78,
      metalness: 0.02,
      side: THREE.FrontSide,
    });
    const wireBaseMat = new THREE.MeshStandardMaterial({
      color: 0x1e2234,
      roughness: 0.85,
      metalness: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });
    const wireLineMat = new THREE.MeshBasicMaterial({
      color: 0x5cd6b3,
      wireframe: true,
      transparent: true,
      opacity: 0.78,
    });

    const texLoader = new THREE.TextureLoader();
    const faceTexCache = new Map();
    const getFaceTex = (expr) => {
      const key = FACE_DECAL_TEXTURES[expr] ? expr : 'idle';
      if (!faceTexCache.has(key)) {
        const tex = texLoader.load(FACE_DECAL_TEXTURES[key]);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.flipY = false; // glTF already flips V (v=0 top -> v=1 bottom)
        faceTexCache.set(key, tex);
      }
      return faceTexCache.get(key);
    };
    // Preload all 6 face expression decals
    Object.keys(FACE_DECAL_TEXTURES).forEach(getFaceTex);

    const rig = {};
    const origMaterials = new Map();
    const wireOverlays = [];
    let faceMesh = null;
    let modelRoot = null;
    let disposed = false;
    let lastAppliedOutfit = '';
    let lastAppliedShader = '';
    let lastAppliedFace = '';

    const applyOutfitVisibility = (activeOutfit, activeMood) => {
      if (!modelRoot) return;
      modelRoot.traverse((obj) => {
        if (!obj.isMesh && !obj.name.startsWith('Outfit_') && !obj.name.startsWith('Prop_')) return;
        for (const [oid, prefix] of Object.entries(OUTFIT_PREFIXES)) {
          if (obj.name.startsWith(prefix)) {
            obj.visible = oid === activeOutfit;
            return;
          }
        }
        if (obj.name === 'Prop_MangaBook') obj.visible = activeMood === 'read';
        if (obj.name === 'Prop_SleepPillow') obj.visible = activeMood === 'sleep';
      });
    };

    const applyShaderMode = (mode) => {
      if (!modelRoot) return;
      // Clear previous wire overlays
      while (wireOverlays.length) {
        const w = wireOverlays.pop();
        w.parent?.remove(w);
      }

      modelRoot.traverse((obj) => {
        if (!obj.isMesh) return;
        const orig = origMaterials.get(obj.uuid);
        if (!orig) return;

        if (obj.name === 'FaceOverlayMesh') {
          obj.visible = mode === 'textured';
          if (mode === 'textured') obj.material = orig;
          return;
        }

        if (mode === 'clay') {
          obj.material = clayMat;
        } else if (mode === 'wireframe') {
          obj.material = wireBaseMat;
          const overlay = new THREE.Mesh(obj.geometry, wireLineMat);
          overlay.name = '__wire_overlay';
          overlay.visible = obj.visible;
          obj.add(overlay);
          wireOverlays.push(overlay);
        } else {
          obj.material = orig;
        }
      });
    };

    const loader = new GLTFLoader();
    loader.load(
      GLB_URL,
      (gltf) => {
        if (disposed) return;
        modelRoot = gltf.scene;

        // Collect rig pivots + preserve original GLTF materials + fix face decal transparency
        modelRoot.traverse((obj) => {
          if (obj.name.endsWith('Pivot') || obj.name === 'HekomiRoot') {
            rig[obj.name] = obj;
          }
          if (obj.isMesh) {
            if (obj.name === 'FaceOverlayMesh') {
              faceMesh = obj;
              obj.position.z += 0.012;
              obj.renderOrder = 3;
              const fm = new THREE.MeshBasicMaterial({
                map: getFaceTex('idle'),
                transparent: true,
                alphaTest: 0.01,
                depthWrite: false,
                toneMapped: false,
                polygonOffset: true,
                polygonOffsetFactor: -4,
                polygonOffsetUnits: -4,
                side: THREE.DoubleSide,
              });
              obj.material = fm;
              origMaterials.set(obj.uuid, fm);
            } else if (obj.name === 'HeadMesh') {
              // Match exact #FEECE2 anime porcelain face skin so FaceOverlayMesh blends seamlessly with ZERO muddy chin shadow!
              const headSkinMat = new THREE.MeshStandardMaterial({
                color: 0xfdece2,
                emissive: 0xfdece2,
                emissiveIntensity: 0.52,
                roughness: 0.95,
                metalness: 0.0,
                toneMapped: false,
              });
              obj.material = headSkinMat;
              origMaterials.set(obj.uuid, headSkinMat);
            } else if (
              obj.name.startsWith('Ear') ||
              obj.name.startsWith('UpperArm_') ||
              obj.name.startsWith('Forearm_') ||
              obj.name.startsWith('Hand_') ||
              obj.name.startsWith('Thigh_') ||
              obj.name.startsWith('Shin_') ||
              obj.name.startsWith('Foot_')
            ) {
              const skinMat = new THREE.MeshStandardMaterial({
                color: 0xfdece2,
                emissive: 0xfdece2,
                emissiveIntensity: 0.34,
                roughness: 0.88,
                metalness: 0.0,
                toneMapped: false,
              });
              obj.material = skinMat;
              origMaterials.set(obj.uuid, skinMat);
            } else {
              // Ensure crisp sRGB color handling & slight anime warmth
              const mat = obj.material;
              if (mat && mat.map) {
                mat.map.colorSpace = THREE.SRGBColorSpace;
              }
              origMaterials.set(obj.uuid, mat);
            }
            if (obj.name === 'StarHairpin') {
              // Ensure hairpin sits cleanly proud of front bangs
              obj.position.z += 0.012;
            }
          }
        });

        stageGroup.add(modelRoot);
        applyOutfitVisibility(propsRef.current.outfit, propsRef.current.mood);
        applyShaderMode(propsRef.current.shaderMode);
        lastAppliedOutfit = `${propsRef.current.outfit}|${propsRef.current.mood}`;
        lastAppliedShader = propsRef.current.shaderMode;
        setStatus('ready');
      },
      undefined,
      () => {
        if (disposed) return;
        setStatus('error');
        onFallback?.();
      },
    );

    // Sync wireframe overlay visibility when outfits toggle
    const syncWireVis = () => {
      for (const w of wireOverlays) {
        if (w.parent) w.visible = w.parent.visible;
      }
    };

    const startTime = performance.now();
    let prevTime = startTime;
    let rafId = 0;
    let blinkTimer = 3.2;

    const tick = (now) => {
      if (disposed) return;
      rafId = requestAnimationFrame(tick);
      const dt = Math.min(0.05, Math.max(0.005, (now - prevTime) / 1000));
      prevTime = now;
      const t = (now - startTime) / 1000;

      const { outfit: o, mood: m, shaderMode: sm, autoSpin: spin, walking: wk, hopping: hp, interactivePreview: prev } = propsRef.current;

      if (modelRoot) {
        const key = `${o}|${m}`;
        if (key !== lastAppliedOutfit) {
          applyOutfitVisibility(o, m);
          syncWireVis();
          lastAppliedOutfit = key;
        }
        if (sm !== lastAppliedShader) {
          applyShaderMode(sm);
          lastAppliedShader = sm;
        }

        // Auto-blink when awake
        blinkTimer -= dt;
        const isBlinking = m !== 'sleep' && m !== 'happy' && blinkTimer <= 0 && blinkTimer > -0.14;
        if (blinkTimer <= -0.14) blinkTimer = 3.0 + Math.random() * 2.8;

        const exprKey = m === 'headpat' ? 'happy' : m === 'sleep' ? 'sleep' : isBlinking ? 'sleep' : m;
        if (faceMesh && exprKey !== lastAppliedFace && sm === 'textured') {
          const fm = origMaterials.get(faceMesh.uuid);
          if (fm) {
            fm.map = getFaceTex(exprKey);
            fm.needsUpdate = true;
          }
          lastAppliedFace = exprKey;
        }

        // Smooth camera orbit / auto-spin
        const orb = orbitRef.current;
        if (spin && !orb.dragging) {
          orb.targetYaw += dt * 0.72;
        }
        orb.yaw += (orb.targetYaw - orb.yaw) * Math.min(1, dt * 7);
        stageGroup.rotation.y = orb.yaw;
        stageGroup.rotation.x = prev ? orb.pitch : 0;

        // Hierarchical anime rig animations!
        const ptr = prev ? previewLookRef.current : lookTargetRef?.current || { x: 0, y: 0 };
        const isSleep = m === 'sleep';
        const isRead = m === 'read';
        const isPout = m === 'pout';
        const isHappy = m === 'happy' || m === 'headpat';

        if (rig.ChestPivot) {
          const br = Math.sin(t * (isSleep ? 1.6 : 2.35)) * (isSleep ? 0.025 : 0.018);
          rig.ChestPivot.rotation.x = br;
          rig.ChestPivot.scale.set(1 + br * 0.35, 1 + br * 0.15, 1 + br * 0.35);
        }
        if (rig.HeadPivot) {
          if (isSleep) {
            rig.HeadPivot.rotation.set(0.24, -0.16, 0.12 + Math.sin(t * 1.4) * 0.02);
          } else if (isRead) {
            rig.HeadPivot.rotation.set(0.22, Math.sin(t * 1.2) * 0.06, 0);
          } else if (isPout) {
            rig.HeadPivot.rotation.set(0.06, Math.sin(t * 22) * 0.08, -0.06);
          } else {
            const lookY = Math.max(-0.35, Math.min(0.35, ptr.x * 0.28));
            const lookX = Math.max(-0.22, Math.min(0.22, ptr.y * 0.18));
            rig.HeadPivot.rotation.set(
              lookX + (isHappy ? -0.05 : 0),
              lookY,
              -lookY * 0.22 + (isHappy ? Math.sin(t * 4.2) * 0.06 : Math.sin(t * 1.3) * 0.025),
            );
          }
        }
        if (rig.AhogePivot) {
          rig.AhogePivot.rotation.z = Math.sin(t * 3.4) * 0.14 + (isHappy ? Math.sin(t * 9) * 0.12 : 0);
        }
        for (const hName of ['HairBackLPivot', 'HairBackCPivot', 'HairBackRPivot']) {
          if (rig[hName]) {
            rig[hName].rotation.x = Math.sin(t * 2.1 + hName.length) * 0.04 + (wk ? 0.14 : 0);
          }
        }

        // Arms & Forearms pose
        const lArm = rig.ArmLPivot;
        const rArm = rig.ArmRPivot;
        const lFore = rig.ForearmLPivot;
        const rFore = rig.ForearmRPivot;
        if (lArm && rArm) {
          if (isSleep) {
            // Cozy pillow hug!
            lArm.rotation.set(-0.88, 0.0, -0.45);
            rArm.rotation.set(-0.88, 0.0, 0.45);
            if (lFore) lFore.rotation.set(-0.62, 0, 0);
            if (rFore) rFore.rotation.set(-0.62, 0, 0);
          } else if (isRead) {
            lArm.rotation.set(-0.68, 0, -0.25);
            rArm.rotation.set(-0.68, 0, 0.25);
            if (lFore) lFore.rotation.set(-0.55, 0, 0);
            if (rFore) rFore.rotation.set(-0.55, 0, 0);
          } else if (wk) {
            const sw = Math.sin(t * 7.5) * 0.34;
            lArm.rotation.set(sw, 0, 0);
            rArm.rotation.set(-sw, 0, 0);
            if (lFore) lFore.rotation.set(-0.18, 0, 0);
            if (rFore) rFore.rotation.set(-0.18, 0, 0);
          } else if (isHappy) {
            lArm.rotation.set(0, 0, 0.16 + Math.sin(t * 6) * 0.08);
            rArm.rotation.set(0, 0, -0.16 - Math.sin(t * 6) * 0.08);
            if (lFore) lFore.rotation.set(0, 0, 0);
            if (rFore) rFore.rotation.set(0, 0, 0);
          } else {
            lArm.rotation.set(0, 0, Math.sin(t * 1.9) * 0.025);
            rArm.rotation.set(0, 0, -Math.sin(t * 1.9) * 0.025);
            if (lFore) lFore.rotation.set(0, 0, 0);
            if (rFore) rFore.rotation.set(0, 0, 0);
          }
        }

        // Legs walk / gentle sleep curl
        const lThigh = rig.ThighLPivot;
        const rThigh = rig.ThighRPivot;
        if (lThigh && rThigh) {
          if (wk) {
            const sw = Math.sin(t * 7.5) * 0.32;
            lThigh.rotation.x = -sw;
            rThigh.rotation.x = sw;
          } else {
            lThigh.rotation.x = isSleep ? -0.22 : 0;
            rThigh.rotation.x = isSleep ? -0.18 : 0;
          }
        }

        // Subtle root float / hop / sleep sway
        stageGroup.position.y = (hp ? 0.12 : 0) + (wk ? Math.abs(Math.sin(t * 7.5)) * 0.03 : 0);
      }

      renderer.render(scene, camera);
    };
    rafId = requestAnimationFrame(tick);

    // Drag-to-orbit on interactive Studio stage
    const dom = renderer.domElement;
    const onDown = (e) => {
      if (!propsRef.current.interactivePreview) return;
      orbitRef.current.dragging = true;
      orbitRef.current.lastX = e.clientX;
      orbitRef.current.lastY = e.clientY;
      dom.setPointerCapture?.(e.pointerId);
    };
    const onMove = (e) => {
      if (!propsRef.current.interactivePreview) return;
      const rect = dom.getBoundingClientRect();
      previewLookRef.current = {
        x: Math.max(-1, Math.min(1, ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1)),
        y: Math.max(-1, Math.min(1, ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1)),
      };
      if (!orbitRef.current.dragging) return;
      const dx = e.clientX - orbitRef.current.lastX;
      const dy = e.clientY - orbitRef.current.lastY;
      orbitRef.current.lastX = e.clientX;
      orbitRef.current.lastY = e.clientY;
      orbitRef.current.targetYaw += dx * 0.012;
      orbitRef.current.pitch = Math.max(-0.35, Math.min(0.45, orbitRef.current.pitch + dy * 0.008));
    };
    const onUp = () => {
      orbitRef.current.dragging = false;
    };
    dom.addEventListener('pointerdown', onDown);
    dom.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      ro?.disconnect();
      dom.removeEventListener('pointerdown', onDown);
      dom.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      faceTexCache.forEach((tex) => tex.dispose());
      clayMat.dispose();
      wireBaseMat.dispose();
      wireLineMat.dispose();
      renderer.dispose();
      dom.parentNode?.removeChild(dom);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div ref={hostRef} className="hekomi-3d-host" style={{ width: '100%', height: '100%', position: 'relative' }}>
      {status === 'loading' && (
        <div className="hekomi-3d-loading" role="status">
          Loading 3D rig…
        </div>
      )}
    </div>
  );
}
