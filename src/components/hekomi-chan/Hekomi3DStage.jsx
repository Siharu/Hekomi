import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { resolveSpriteSrc } from './sprites.js';

const GLB_URL = '/hekomi-chan/hekomi-3d.glb';

const OUTFIT_PALETTES = {
  hoodie: {
    tex: '/hekomi-chan/tex-outfit-hoodie.png',
    sleeve: 0x9fd4bd,
    skirt: 0x30364a,
    sock: 0x2e2e40,
    shoe: 0x524878,
  },
  school: {
    tex: '/hekomi-chan/tex-outfit-school.png',
    sleeve: 0xf4f5fb,
    skirt: 0x242f54,
    sock: 0xf2f3f8,
    shoe: 0x4b322a,
  },
  date: {
    tex: '/hekomi-chan/tex-outfit-date.png',
    sleeve: 0xfaf3f5,
    skirt: 0xf2a7be,
    sock: 0xf8f5f6,
    shoe: 0xb95c78,
  },
  cyber: {
    tex: '/hekomi-chan/tex-outfit-cyber.png',
    sleeve: 0x202330,
    skirt: 0x181b26,
    sock: 0x1c202d,
    shoe: 0x242a3a,
  },
};

const FACE_TEXTURES = {
  idle: '/hekomi-chan/tex-face-idle.png',
  happy: '/hekomi-chan/tex-face-happy.png',
  headpat: '/hekomi-chan/tex-face-happy.png',
  pout: '/hekomi-chan/tex-face-pout.png',
  read: '/hekomi-chan/tex-face-read.png',
  sleep: '/hekomi-chan/tex-face-sleep.png',
};

const texLoader = new THREE.TextureLoader();
const textureCache = new Map();

function loadWrappedTexture(url) {
  if (textureCache.has(url)) return textureCache.get(url);
  const tex = texLoader.load(url);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = false; // glTF UV convention
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  textureCache.set(url, tex);
  return tex;
}

function createAnimeToonGradient() {
  const data = new Uint8Array([
    158, 152, 178, 255, // soft cool-lavender cel shadow
    236, 232, 240, 255, // warm midtone
    255, 255, 255, 255, // crisp anime highlight
  ]);
  const grad = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  grad.minFilter = THREE.NearestFilter;
  grad.magFilter = THREE.NearestFilter;
  grad.needsUpdate = true;
  return grad;
}

export default function Hekomi3DStage({
  outfit = 'hoodie',
  mood = 'idle',
  walking = false,
  faceLeft = false,
  hopping = false,
  turntable = false,
  yawOffset = 0,
  className = '',
  lookTargetRef = null,
}) {
  const hostRef = useRef(null);
  const [ready, setReady] = useState(false);
  const [webglFailed, setWebglFailed] = useState(false);

  const propsRef = useRef({ outfit, mood, walking, faceLeft, hopping, turntable, yawOffset });
  propsRef.current = { outfit, mood, walking, faceLeft, hopping, turntable, yawOffset };

  const rigRef = useRef(null);
  const dragYawRef = useRef(0);
  const dragStateRef = useRef({ active: false, lastX: 0 });

  // Apply dynamic wrapped 2D textures & 3D outfit accessories whenever outfit/mood changes
  const syncAppearance = () => {
    const rig = rigRef.current;
    if (!rig) return;
    const { outfit: curOutfit, mood: curMood } = propsRef.current;
    const pal = OUTFIT_PALETTES[curOutfit] || OUTFIT_PALETTES.hoodie;

    // 1. Wrap 2D anime expression texture onto curved 3D FaceMesh
    if (rig.faceMat) {
      const faceUrl = FACE_TEXTURES[curMood] || FACE_TEXTURES.idle;
      rig.faceMat.map = loadWrappedTexture(faceUrl);
      rig.faceMat.needsUpdate = true;
    }

    // 2. Wrap 2D outfit fabric texture onto 3D TorsoMesh
    if (rig.outfitMat) {
      rig.outfitMat.map = loadWrappedTexture(pal.tex);
      rig.outfitMat.needsUpdate = true;
    }

    // 3. Recolor articulated sleeves, skirt, socks, sneakers
    if (rig.sleeveMat) rig.sleeveMat.color.setHex(pal.sleeve);
    if (rig.skirtMat) rig.skirtMat.color.setHex(pal.skirt);
    if (rig.sockMat) rig.sockMat.color.setHex(pal.sock);
    if (rig.shoeMat) rig.shoeMat.color.setHex(pal.shoe);

    // 4. Toggle outfit-specific 3D Blender accessories
    if (rig.accHoodie) rig.accHoodie.visible = curOutfit === 'hoodie';
    if (rig.accSchoolCollar) rig.accSchoolCollar.visible = curOutfit === 'school';
    if (rig.accSchoolHair) rig.accSchoolHair.visible = curOutfit === 'school';
    if (rig.accCyber) rig.accCyber.visible = curOutfit === 'cyber';

    // 5. Toggle 3D props (Manga book & Sleep pillow)
    if (rig.propManga) rig.propManga.visible = curMood === 'read';
    if (rig.propPillow) rig.propPillow.visible = curMood === 'sleep';
  };

  useEffect(() => {
    syncAppearance();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [outfit, mood]);

  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: true,
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.setClearColor(0x000000, 0);

    const canvas = renderer.domElement;
    canvas.className = 'hekomi-3d-canvas';
    canvas.setAttribute('data-hekomi-3d', 'true');
    container.innerHTML = '';
    container.appendChild(canvas);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 25);
    camera.position.set(0, 1.04, 4.15);
    camera.lookAt(0, 0.94, 0);

    // Warm anime key light + cool twilight rim + soft hemisphere fill
    const hemi = new THREE.HemisphereLight(0xfef8ff, 0x4b446e, 1.25);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff7f0, 1.45);
    keyLight.position.set(2.2, 3.6, 3.8);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x9cecd0, 0.65);
    rimLight.position.set(-2.6, 2.2, -2.5);
    scene.add(rimLight);

    const toonGrad = createAnimeToonGradient();
    const loader = new GLTFLoader();
    let disposed = false;
    let rafId = 0;

    const resize = () => {
      if (!container || disposed) return;
      const w = Math.max(80, container.clientWidth || 180);
      const h = Math.max(80, container.clientHeight || 236);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    resize();

    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    ro?.observe(container);

    loader.load(
      GLB_URL,
      (gltf) => {
        if (disposed) return;
        const root = gltf.scene;
        scene.add(root);

        const nodes = {};
        const outlineTargets = [];
        let faceMat = null;
        let outfitMat = null;
        let sleeveMat = null;
        let skirtMat = null;
        let sockMat = null;
        let shoeMat = null;

        root.traverse((obj) => {
          if (obj.name) nodes[obj.name] = obj;
          if (!obj.isMesh) return;

          const oldMat = obj.material;
          const mName = oldMat?.name || '';

          if (obj.name === 'FaceMesh' || mName === 'FaceMat') {
            faceMat = new THREE.MeshBasicMaterial({
              map: loadWrappedTexture(FACE_TEXTURES[propsRef.current.mood] || FACE_TEXTURES.idle),
              transparent: true,
              alphaTest: 0.03,
              depthWrite: false,
              side: THREE.FrontSide,
            });
            obj.material = faceMat;
            obj.renderOrder = 3;
            return;
          }

          // Convert to crisp anime cel-shaded MeshToonMaterial!
          const toon = new THREE.MeshToonMaterial({
            color: oldMat?.color ? oldMat.color.clone() : new THREE.Color(0xffffff),
            map: oldMat?.map || null,
            gradientMap: toonGrad,
          });
          if (toon.map) {
            toon.map.colorSpace = THREE.SRGBColorSpace;
            toon.map.flipY = false;
          }

          if (obj.name === 'TorsoMesh' || mName === 'OutfitMat') {
            outfitMat = toon;
            obj.material = toon;
          } else if (mName === 'SleeveMat') {
            if (!sleeveMat) sleeveMat = toon;
            obj.material = sleeveMat;
          } else if (mName === 'SkirtMat') {
            skirtMat = toon;
            obj.material = toon;
          } else if (mName === 'SockMat') {
            if (!sockMat) sockMat = toon;
            obj.material = sockMat;
          } else if (mName === 'ShoeMat') {
            if (!shoeMat) shoeMat = toon;
            obj.material = shoeMat;
          } else {
            obj.material = toon;
          }

          if (
            obj.name === 'HeadMesh' ||
            obj.name === 'TorsoMesh' ||
            obj.name === 'SkirtMesh' ||
            obj.name === 'HairCrown' ||
            obj.name.startsWith('HairSideLock') ||
            obj.name.startsWith('HairBack_') ||
            obj.name.startsWith('Sleeve_')
          ) {
            outlineTargets.push(obj);
          }
        });

        // Attach subtle BackSide anime ink outline AFTER traverse so material stays BackSide
        const sharedOutlineMat = new THREE.MeshBasicMaterial({
          color: 0x2a2040,
          side: THREE.BackSide,
        });
        outlineTargets.forEach((target) => {
          const outline = new THREE.Mesh(target.geometry, sharedOutlineMat);
          outline.scale.setScalar(1.03);
          target.add(outline);
        });

        rigRef.current = {
          root,
          hekomiRoot: nodes.HekomiRoot || root,
          hips: nodes.HipsPivot,
          torso: nodes.TorsoPivot,
          head: nodes.HeadPivot,
          ahoge: nodes.AhogePivot,
          armL: nodes.ArmLPivot,
          armR: nodes.ArmRPivot,
          legL: nodes.LegLPivot,
          legR: nodes.LegRPivot,
          accHoodie: nodes.OutfitCollar_hoodie,
          accSchoolCollar: nodes.OutfitCollar_school,
          accSchoolHair: nodes.OutfitAcc_school,
          accCyber: nodes.OutfitAcc_cyber,
          propManga: nodes.PropManga,
          propPillow: nodes.PropPillow,
          faceMat,
          outfitMat,
          sleeveMat,
          skirtMat,
          sockMat,
          shoeMat,
        };

        // Preload other expression & outfit textures cleanly
        Object.values(FACE_TEXTURES).forEach(loadWrappedTexture);
        Object.values(OUTFIT_PALETTES).forEach((p) => loadWrappedTexture(p.tex));

        syncAppearance();
        setReady(true);
      },
      undefined,
      () => {
        if (!disposed) setWebglFailed(true);
      },
    );

    const clock = new THREE.Clock();

    const animate = () => {
      if (disposed) return;
      rafId = requestAnimationFrame(animate);

      const t = clock.getElapsedTime();
      const rig = rigRef.current;
      if (rig) {
        const { mood: m, walking: w, faceLeft: fl, hopping: hp, turntable: tt, yawOffset: yOff } = propsRef.current;

        // Smooth 3D root yaw (facing direction or turntable orbit)
        const targetYaw = tt
          ? yOff + dragYawRef.current
          : fl
            ? -0.46
            : w
              ? 0.46
              : 0.08 * Math.sin(t * 0.7);
        rig.hekomiRoot.rotation.y += (targetYaw - rig.hekomiRoot.rotation.y) * 0.14;

        // Breathing & vertical bounce
        const walkBounce = w ? Math.abs(Math.sin(t * 9.0)) * 0.065 : 0;
        const hopLift = hp ? Math.abs(Math.sin(t * 14.0)) * 0.16 : 0;
        const breathe = Math.sin(t * (m === 'sleep' ? 1.8 : 2.6)) * 0.015;

        if (m === 'sleep') {
          rig.hekomiRoot.position.y = 0.06 + breathe * 1.4;
          rig.hekomiRoot.rotation.x += (-0.34 - rig.hekomiRoot.rotation.x) * 0.12;
        } else {
          rig.hekomiRoot.position.y = walkBounce + hopLift + breathe;
          rig.hekomiRoot.rotation.x += (0 - rig.hekomiRoot.rotation.x) * 0.14;
        }

        // Torso subtle sway
        if (rig.torso) {
          const sway = m === 'pout' ? Math.sin(t * 18) * 0.04 : Math.sin(t * 1.6) * 0.03;
          rig.torso.rotation.z = sway;
          rig.torso.scale.y = 1.0 + Math.sin(t * 2.6) * 0.014;
        }

        // Head cursor-tracking + mood expressions
        if (rig.head) {
          const ptr = lookTargetRef?.current || { x: 0, y: 0 };
          let targetHeadY = tt ? 0 : ptr.x * 0.36;
          let targetHeadX = tt ? 0 : -ptr.y * 0.18;
          let targetHeadZ = Math.sin(t * 1.4) * 0.035;

          if (m === 'pout') {
            targetHeadY = Math.sin(t * 16) * 0.14;
            targetHeadZ = -0.07;
          } else if (m === 'headpat' || m === 'happy') {
            targetHeadZ = Math.sin(t * 5.2) * 0.12;
            targetHeadX = -0.06;
          } else if (m === 'read') {
            targetHeadX = 0.22;
            targetHeadY = Math.sin(t * 2.2) * 0.14;
          } else if (m === 'sleep') {
            targetHeadX = 0.16;
            targetHeadZ = 0.22;
            targetHeadY = 0;
          }

          rig.head.rotation.y += (targetHeadY - rig.head.rotation.y) * 0.15;
          rig.head.rotation.x += (targetHeadX - rig.head.rotation.x) * 0.15;
          rig.head.rotation.z += (targetHeadZ - rig.head.rotation.z) * 0.15;
        }

        // Springy 3D Ahoge physics!
        if (rig.ahoge) {
          const energy = m === 'happy' || m === 'headpat' || w ? 0.24 : 0.09;
          const speed = m === 'happy' || m === 'headpat' ? 7.5 : w ? 10.0 : 3.2;
          rig.ahoge.rotation.z = Math.sin(t * speed) * energy;
          rig.ahoge.rotation.x = Math.cos(t * speed * 0.8) * (energy * 0.55);
        }

        // Articulated 3D Arms
        if (rig.armL && rig.armR) {
          if (m === 'read') {
            rig.armL.rotation.x = -1.05;
            rig.armL.rotation.z = -0.28;
            rig.armR.rotation.x = -1.05;
            rig.armR.rotation.z = 0.28;
          } else if (m === 'happy' || m === 'headpat') {
            rig.armL.rotation.x = -0.25;
            rig.armL.rotation.z = -0.55 - Math.sin(t * 8) * 0.16;
            rig.armR.rotation.x = -0.45;
            rig.armR.rotation.z = 1.95 + Math.sin(t * 10) * 0.25; // cheerful wave!
          } else if (m === 'pout') {
            rig.armL.rotation.x = -0.55;
            rig.armL.rotation.z = -0.42;
            rig.armR.rotation.x = -0.55;
            rig.armR.rotation.z = 0.42;
          } else if (m === 'sleep') {
            rig.armL.rotation.x = -0.3;
            rig.armL.rotation.z = -0.18;
            rig.armR.rotation.x = -0.3;
            rig.armR.rotation.z = 0.18;
          } else if (w) {
            const swing = Math.sin(t * 9.0) * 0.58;
            rig.armL.rotation.x = swing;
            rig.armR.rotation.x = -swing;
            rig.armL.rotation.z = -0.16;
            rig.armR.rotation.z = 0.16;
          } else {
            // Subtle lively idle + gentle occasional right-hand wave
            const wavePhase = (t % 7.5) < 2.2 ? Math.sin(t * 8.5) * 0.22 : 0;
            rig.armL.rotation.x = Math.sin(t * 1.9) * 0.06;
            rig.armL.rotation.z = -0.18 - Math.sin(t * 1.4) * 0.03;
            if ((t % 7.5) < 2.2 && !tt) {
              rig.armR.rotation.x = -0.3;
              rig.armR.rotation.z = 1.75 + wavePhase;
            } else {
              rig.armR.rotation.x = -Math.sin(t * 1.9) * 0.06;
              rig.armR.rotation.z = 0.18 + Math.sin(t * 1.4) * 0.03;
            }
          }
        }

        // Articulated 3D Legs
        if (rig.legL && rig.legR) {
          if (w) {
            const swing = Math.sin(t * 9.0) * 0.55;
            rig.legL.rotation.x = -swing;
            rig.legR.rotation.x = swing;
          } else if (m === 'sleep') {
            rig.legL.rotation.x = 0.35;
            rig.legR.rotation.x = 0.22;
          } else {
            rig.legL.rotation.x += (0 - rig.legL.rotation.x) * 0.18;
            rig.legR.rotation.x += (0 - rig.legR.rotation.x) * 0.18;
          }
        }
      }

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      ro?.disconnect();
      toonGrad.dispose();
      renderer.dispose();
      rigRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (webglFailed) {
    return (
      <img
        src={resolveSpriteSrc(outfit, mood)}
        alt="Hekomi-chan"
        className="hekomi-sprite-img"
        draggable={false}
      />
    );
  }

  return (
    <div
      className={`hekomi-3d-wrap${turntable ? ' is-turntable' : ''}${className ? ` ${className}` : ''}`}
      onPointerDown={(e) => {
        if (!turntable) return;
        dragStateRef.current = { active: true, lastX: e.clientX };
        e.currentTarget.setPointerCapture?.(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (!turntable || !dragStateRef.current.active) return;
        const dx = e.clientX - dragStateRef.current.lastX;
        dragStateRef.current.lastX = e.clientX;
        dragYawRef.current += dx * 0.014;
      }}
      onPointerUp={() => {
        dragStateRef.current.active = false;
      }}
      onPointerCancel={() => {
        dragStateRef.current.active = false;
      }}
    >
      <div ref={hostRef} className="hekomi-3d-host" />
      {!ready && (
        <img
          src={resolveSpriteSrc(outfit, mood)}
          alt="Hekomi-chan"
          className="hekomi-sprite-img hekomi-3d-placeholder"
          draggable={false}
        />
      )}
    </div>
  );
}
