import * as THREE from 'three';

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface CookieTextureSet {
  albedoMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  dispose: () => void;
}

/**
 * Creates a neutral-tinted organic cookie dough speckle map (multiplied by material.color)
 * and a soft porous clay/dough bump map for tactile surface realism.
 */
export function createCookieDoughTextures(maxAnisotropy: number): CookieTextureSet {
  const size = 512;
  const rng = mulberry32(20261225);

  // 1. Albedo speckle map (kept near #FFFFFF so material.color remains exact)
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;

  cCtx.fillStyle = '#FFFFFF';
  cCtx.fillRect(0, 0, size, size);

  // Subtle flour & spice specks (cinnamon/vanilla bean dots)
  for (let i = 0; i < 3600; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 0.6 + rng() * 1.9;
    const isDarkSpeck = rng() > 0.65;
    cCtx.fillStyle = isDarkSpeck
      ? `rgba(140, 88, 58, ${0.06 + rng() * 0.12})`
      : `rgba(255, 250, 240, ${0.15 + rng() * 0.25})`;
    cCtx.beginPath();
    cCtx.arc(x, y, r, 0, Math.PI * 2);
    cCtx.fill();
  }

  // Soft cloudy sugar/butter blotches
  for (let i = 0; i < 140; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const rad = 10 + rng() * 28;
    const grad = cCtx.createRadialGradient(x, y, 0, x, y, rad);
    grad.addColorStop(0, 'rgba(248, 240, 228, 0.14)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    cCtx.fillStyle = grad;
    cCtx.beginPath();
    cCtx.arc(x, y, rad, 0, Math.PI * 2);
    cCtx.fill();
  }

  const albedoMap = new THREE.CanvasTexture(colorCanvas);
  albedoMap.colorSpace = THREE.SRGBColorSpace;
  albedoMap.wrapS = THREE.RepeatWrapping;
  albedoMap.wrapT = THREE.RepeatWrapping;
  albedoMap.anisotropy = maxAnisotropy;
  albedoMap.needsUpdate = true;

  // 2. Bump map (data texture, linear space)
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 4200; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 0.7 + rng() * 2.4;
    const bright = rng() > 0.48;
    bCtx.fillStyle = bright
      ? `rgba(210, 210, 210, ${0.08 + rng() * 0.14})`
      : `rgba(55, 55, 55, ${0.08 + rng() * 0.16})`;
    bCtx.beginPath();
    bCtx.arc(x, y, r, 0, Math.PI * 2);
    bCtx.fill();
  }

  for (let i = 0; i < 90; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const rad = 12 + rng() * 26;
    const grad = bCtx.createRadialGradient(x, y, 0, x, y, rad);
    const val = rng() > 0.5 ? 165 : 95;
    grad.addColorStop(0, `rgba(${val}, ${val}, ${val}, 0.18)`);
    grad.addColorStop(1, 'rgba(128, 128, 128, 0)');
    bCtx.fillStyle = grad;
    bCtx.beginPath();
    bCtx.arc(x, y, rad, 0, Math.PI * 2);
    bCtx.fill();
  }

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = maxAnisotropy;
  bumpMap.needsUpdate = true;

  return {
    albedoMap,
    bumpMap,
    dispose: () => {
      albedoMap.dispose();
      bumpMap.dispose();
    },
  };
}

export function createWoodBoardTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const rng = mulberry32(90210);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#B9835C';
  ctx.fillRect(0, 0, size, size);

  // Soft warm wood grain streaks
  for (let i = 0; i < 180; i++) {
    const y = rng() * size;
    const h = 1 + rng() * 3.5;
    const dark = rng() > 0.45;
    ctx.fillStyle = dark
      ? `rgba(118, 70, 42, ${0.06 + rng() * 0.12})`
      : `rgba(222, 178, 138, ${0.06 + rng() * 0.1})`;
    ctx.fillRect(0, y, size, h);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createParchmentTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const rng = mulberry32(77123);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#FFFDF8';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 900; i++) {
    const x = rng() * size;
    const y = rng() * size;
    ctx.fillStyle = `rgba(210, 185, 152, ${0.03 + rng() * 0.06})`;
    ctx.fillRect(x, y, 2 + rng() * 5, 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.08,
    size / 2,
    size / 2,
    size * 0.48,
  );
  grad.addColorStop(0, 'rgba(65, 35, 18, 0.36)');
  grad.addColorStop(0.55, 'rgba(65, 35, 18, 0.14)');
  grad.addColorStop(1, 'rgba(65, 35, 18, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createSnowflakeTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    0,
    size / 2,
    size / 2,
    size * 0.48,
  );
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.45, 'rgba(255, 255, 255, 0.78)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
