import * as THREE from 'three';
import { heightDataToNormalRgba } from './materials';

function configureColorTex(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function configureDataTex(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function heightCanvasToNormalTex(
  heightCanvas: HTMLCanvasElement,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
  strength = 2.2,
): THREE.CanvasTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const hctx = heightCanvas.getContext('2d')!;
  const src = hctx.getImageData(0, 0, w, h).data;
  const heights = new Uint8ClampedArray(w * h);
  for (let i = 0; i < w * h; i++) {
    heights[i] = src[i * 4];
  }
  const rgba = heightDataToNormalRgba(heights, w, h, strength);

  const nc = document.createElement('canvas');
  nc.width = w;
  nc.height = h;
  const nctx = nc.getContext('2d')!;
  const imgData = nctx.createImageData(w, h);
  imgData.data.set(rgba);
  nctx.putImageData(imgData, 0, 0);
  return configureDataTex(nc, anisotropy, repeatX, repeatY);
}

export interface AsphaltTextureSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  dryRoughnessMap: THREE.CanvasTexture;
  wetRoughnessMap: THREE.CanvasTexture;
}

export function createAsphaltTextures(anisotropy: number): AsphaltTextureSet {
  const S = 1024;
  const H = 512;

  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d')!;

  const hc = document.createElement('canvas');
  hc.width = H;
  hc.height = H;
  const hctx = hc.getContext('2d')!;

  const drc = document.createElement('canvas');
  drc.width = H;
  drc.height = H;
  const drctx = drc.getContext('2d')!;

  const wrc = document.createElement('canvas');
  wrc.width = H;
  wrc.height = H;
  const wrctx = wrc.getContext('2d')!;

  // Base weathered Indian asphalt (calibrated mid-charcoal tarmac per REF-01 / REF-18)
  ctx.fillStyle = '#40444d';
  ctx.fillRect(0, 0, S, S);
  hctx.fillStyle = '#808080';
  hctx.fillRect(0, 0, H, H);

  // Dry roughness: matte 0.855 (218/255) with ZERO puddles
  drctx.fillStyle = '#dadada';
  drctx.fillRect(0, 0, H, H);

  // Wet roughness: damp 0.34 (86/255) base
  wrctx.fillStyle = '#565656';
  wrctx.fillRect(0, 0, H, H);

  // Gravel / dust shoulder edges (left and right 46px)
  const leftGravel = ctx.createLinearGradient(0, 0, 48, 0);
  leftGravel.addColorStop(0, '#6a6257');
  leftGravel.addColorStop(0.55, '#4b4c53');
  leftGravel.addColorStop(1, 'rgba(64,68,77,0)');
  ctx.fillStyle = leftGravel;
  ctx.fillRect(0, 0, 48, S);

  const rightGravel = ctx.createLinearGradient(S - 48, 0, S, 0);
  rightGravel.addColorStop(0, 'rgba(64,68,77,0)');
  rightGravel.addColorStop(0.45, '#4b4c53');
  rightGravel.addColorStop(1, '#6a6257');
  ctx.fillStyle = rightGravel;
  ctx.fillRect(S - 48, 0, 48, S);

  // Dusty shoulders stay rougher even in light dampness
  drctx.fillStyle = '#ebebeb';
  drctx.fillRect(0, 0, 22, H);
  drctx.fillRect(H - 22, 0, 22, H);
  wrctx.fillStyle = '#929292';
  wrctx.fillRect(0, 0, 18, H);
  wrctx.fillRect(H - 18, 0, 18, H);

  // Subtle repaired tarmac patches
  const patches = [
    { x: 130, y: 180, w: 96, h: 150 },
    { x: 640, y: 520, w: 120, h: 110 },
    { x: 320, y: 790, w: 84, h: 130 },
  ];
  for (const p of patches) {
    ctx.fillStyle = 'rgba(34, 37, 44, 0.38)';
    ctx.fillRect(p.x, p.y, p.w, p.h);
    ctx.strokeStyle = 'rgba(20, 22, 27, 0.58)';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(p.x, p.y, p.w, p.h);

    hctx.fillStyle = '#848484';
    hctx.fillRect(p.x * 0.5, p.y * 0.5, p.w * 0.5, p.h * 0.5);
    drctx.fillStyle = '#c8c8c8';
    drctx.fillRect(p.x * 0.5, p.y * 0.5, p.w * 0.5, p.h * 0.5);
  }

  // Fine mineral aggregate grain across color, subtle height, and dry roughness
  for (let i = 0; i < 16000; i++) {
    const px = Math.abs((Math.sin(i * 12.9898) * 43758.5453) % 1) * S;
    const py = Math.abs((Math.sin(i * 78.233) * 43758.5453) % 1) * S;
    const shade = 48 + ((i * 17) % 30);
    const warm = i % 7 === 0 ? 5 : 0;
    ctx.fillStyle = `rgb(${shade + warm},${shade + 2},${shade + 5})`;
    const sz = i % 6 === 0 ? 2.1 : 1.4;
    ctx.fillRect(px, py, sz, sz);

    const hShade = 122 + ((i * 23) % 13);
    hctx.fillStyle = `rgb(${hShade},${hShade},${hShade})`;
    hctx.fillRect(px * 0.5, py * 0.5, 1.2, 1.2);

    if (i % 3 === 0) {
      const rShade = 204 + ((i * 13) % 34);
      drctx.fillStyle = `rgb(${rShade},${rShade},${rShade})`;
      drctx.fillRect(px * 0.5, py * 0.5, 2, 2);
    }
  }

  // Longitudinal tire wear tracks in 4 lanes (slightly smoother on dry, recessed in wet)
  const laneXs = [155, 385, 639, 869];
  for (const lx of laneXs) {
    for (const wheelOff of [-44, 44]) {
      const wx = lx + wheelOff;
      const grad = ctx.createLinearGradient(wx - 22, 0, wx + 22, 0);
      grad.addColorStop(0, 'rgba(14,16,20,0)');
      grad.addColorStop(0.5, 'rgba(14,16,20,0.34)');
      grad.addColorStop(1, 'rgba(14,16,20,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(wx - 22, 0, 44, S);

      const drGrad = drctx.createLinearGradient((wx - 22) * 0.5, 0, (wx + 22) * 0.5, 0);
      drGrad.addColorStop(0, 'rgba(182,182,182,0)');
      drGrad.addColorStop(0.5, 'rgba(172,172,172,0.72)');
      drGrad.addColorStop(1, 'rgba(182,182,182,0)');
      drctx.fillStyle = drGrad;
      drctx.fillRect((wx - 22) * 0.5, 0, 22, H);

      const wrGrad = wrctx.createLinearGradient((wx - 22) * 0.5, 0, (wx + 22) * 0.5, 0);
      wrGrad.addColorStop(0, 'rgba(54,54,54,0)');
      wrGrad.addColorStop(0.5, 'rgba(38,38,38,0.78)');
      wrGrad.addColorStop(1, 'rgba(54,54,54,0)');
      wrctx.fillStyle = wrGrad;
      wrctx.fillRect((wx - 22) * 0.5, 0, 22, H);
    }
  }

  // Subtle asphalt cracks & tar repairs
  ctx.strokeStyle = 'rgba(11, 13, 17, 0.76)';
  hctx.strokeStyle = 'rgb(44, 44, 44)';
  for (let cIdx = 0; cIdx < 18; cIdx++) {
    let cx = 80 + ((cIdx * 173) % (S - 160));
    let cy = (cIdx * 251) % S;
    ctx.lineWidth = 1.8;
    hctx.lineWidth = 1.6;
    ctx.beginPath();
    hctx.beginPath();
    ctx.moveTo(cx, cy);
    hctx.moveTo(cx * 0.5, cy * 0.5);
    for (let seg = 0; seg < 6; seg++) {
      cx += Math.sin(cIdx * 3.1 + seg * 1.9) * 18;
      cy += 16 + (seg % 3) * 8;
      ctx.lineTo(cx, cy);
      hctx.lineTo(cx * 0.5, cy * 0.5);
    }
    ctx.stroke();
    hctx.stroke();
  }

  // Outer edge white markings
  ctx.fillStyle = 'rgba(229, 231, 235, 0.86)';
  ctx.fillRect(34, 0, 12, S);
  ctx.fillRect(S - 46, 0, 12, S);
  hctx.fillStyle = '#929292';
  hctx.fillRect(17, 0, 6, H);
  hctx.fillRect(H - 23, 0, 6, H);

  // Center double yellow Indian highway divider lines
  ctx.fillStyle = 'rgba(250, 204, 21, 0.92)';
  ctx.fillRect(S / 2 - 14, 0, 10, S);
  ctx.fillRect(S / 2 + 4, 0, 10, S);
  hctx.fillRect(H / 2 - 7, 0, 5, H);
  hctx.fillRect(H / 2 + 2, 0, 5, H);

  // Weathered white dashed lane dividers
  ctx.fillStyle = 'rgba(241, 245, 249, 0.84)';
  for (let y = 24; y < S; y += 170) {
    ctx.fillRect(270, y, 10, 90);
    ctx.fillRect(744, y, 10, 90);
    hctx.fillRect(135, y * 0.5, 5, 45);
    hctx.fillRect(372, y * 0.5, 5, 45);
  }

  // Organic rain mirror puddles ONLY in wetRoughnessMap (0.06 roughness centers)
  for (let i = 0; i < 40; i++) {
    const px = ((i * 71) % 456) + 28;
    const py = ((i * 113) % 456) + 28;
    const rw = 16 + (i % 4) * 11;
    const rh = 36 + (i % 5) * 20;
    const grad = wrctx.createRadialGradient(px, py, 2, px, py, rh);
    grad.addColorStop(0, 'rgba(15,15,15,0.92)');
    grad.addColorStop(0.65, 'rgba(34,34,34,0.68)');
    grad.addColorStop(1, 'rgba(86,86,86,0)');
    wrctx.save();
    wrctx.translate(px, py);
    wrctx.scale(rw / rh, 1);
    wrctx.translate(-px, -py);
    wrctx.fillStyle = grad;
    wrctx.beginPath();
    wrctx.arc(px, py, rh, 0, Math.PI * 2);
    wrctx.fill();
    wrctx.restore();
  }

  return {
    map: configureColorTex(c, anisotropy, 1, 1),
    normalMap: heightCanvasToNormalTex(hc, anisotropy, 1, 1, 0.85),
    dryRoughnessMap: configureDataTex(drc, anisotropy, 1, 1),
    wetRoughnessMap: configureDataTex(wrc, anisotropy, 1, 1),
  };
}

export function createIntersectionApronTextures(anisotropy: number): AsphaltTextureSet {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d')!;

  const hc = document.createElement('canvas');
  hc.width = S;
  hc.height = S;
  const hctx = hc.getContext('2d')!;

  const drc = document.createElement('canvas');
  drc.width = S;
  drc.height = S;
  const drctx = drc.getContext('2d')!;

  const wrc = document.createElement('canvas');
  wrc.width = S;
  wrc.height = S;
  const wrctx = wrc.getContext('2d')!;

  ctx.fillStyle = '#3f434c';
  ctx.fillRect(0, 0, S, S);
  hctx.fillStyle = '#808080';
  hctx.fillRect(0, 0, S, S);
  drctx.fillStyle = '#d6d6d6';
  drctx.fillRect(0, 0, S, S);
  wrctx.fillStyle = '#525252';
  wrctx.fillRect(0, 0, S, S);

  // Subtle cross-turning tire scuff arcs & bitumen seam
  ctx.strokeStyle = 'rgba(20, 22, 27, 0.25)';
  ctx.lineWidth = 14;
  for (const corner of [
    [0, 0],
    [S, 0],
    [0, S],
    [S, S],
  ]) {
    ctx.beginPath();
    ctx.arc(corner[0], corner[1], S * 0.42, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Fine mineral aggregate speckle + dry roughness texture
  for (let i = 0; i < 6500; i++) {
    const px = Math.abs((Math.sin(i * 17.13) * 43758.5453) % 1) * S;
    const py = Math.abs((Math.sin(i * 63.91) * 43758.5453) % 1) * S;
    const shade = 48 + ((i * 19) % 28);
    ctx.fillStyle = `rgb(${shade},${shade + 2},${shade + 5})`;
    ctx.fillRect(px, py, 1.8, 1.8);

    const hs = 122 + ((i * 29) % 12);
    hctx.fillStyle = `rgb(${hs},${hs},${hs})`;
    hctx.fillRect(px, py, 1.5, 1.5);

    if (i % 3 === 0) {
      const rs = 200 + ((i * 11) % 34);
      drctx.fillStyle = `rgb(${rs},${rs},${rs})`;
      drctx.fillRect(px, py, 2, 2);
    }
  }

  // Subtle central box-junction weathered paint square
  ctx.strokeStyle = 'rgba(250, 204, 21, 0.22)';
  ctx.lineWidth = 4;
  ctx.strokeRect(48, 48, S - 96, S - 96);

  // Rain puddles in intersection depressions
  for (let i = 0; i < 18; i++) {
    const px = 44 + ((i * 89) % (S - 88));
    const py = 44 + ((i * 131) % (S - 88));
    const rad = 24 + (i % 4) * 14;
    const grad = wrctx.createRadialGradient(px, py, 3, px, py, rad);
    grad.addColorStop(0, 'rgba(15,15,15,0.9)');
    grad.addColorStop(1, 'rgba(82,82,82,0)');
    wrctx.fillStyle = grad;
    wrctx.beginPath();
    wrctx.arc(px, py, rad, 0, Math.PI * 2);
    wrctx.fill();
  }

  return {
    map: configureColorTex(c, anisotropy, 1, 1),
    normalMap: heightCanvasToNormalTex(hc, anisotropy, 1, 1, 0.75),
    dryRoughnessMap: configureDataTex(drc, anisotropy, 1, 1),
    wetRoughnessMap: configureDataTex(wrc, anisotropy, 1, 1),
  };
}

export function createSecondaryRoadTexture(anisotropy: number): AsphaltTextureSet {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d')!;

  const hc = document.createElement('canvas');
  hc.width = S;
  hc.height = S;
  const hctx = hc.getContext('2d')!;

  const drc = document.createElement('canvas');
  drc.width = S;
  drc.height = S;
  const drctx = drc.getContext('2d')!;

  const wrc = document.createElement('canvas');
  wrc.width = S;
  wrc.height = S;
  const wrctx = wrc.getContext('2d')!;

  ctx.fillStyle = '#454952';
  ctx.fillRect(0, 0, S, S);
  hctx.fillStyle = '#808080';
  hctx.fillRect(0, 0, S, S);
  drctx.fillStyle = '#dcdcdc';
  drctx.fillRect(0, 0, S, S);
  wrctx.fillStyle = '#5a5a5a';
  wrctx.fillRect(0, 0, S, S);

  // Warm Bengaluru red-dust / gravel shoulder blend
  const lDust = ctx.createLinearGradient(0, 0, 26, 0);
  lDust.addColorStop(0, '#78685a');
  lDust.addColorStop(1, 'rgba(69,73,82,0)');
  ctx.fillStyle = lDust;
  ctx.fillRect(0, 0, 26, S);

  const rDust = ctx.createLinearGradient(S - 26, 0, S, 0);
  rDust.addColorStop(0, 'rgba(69,73,82,0)');
  rDust.addColorStop(1, '#78685a');
  ctx.fillStyle = rDust;
  ctx.fillRect(S - 26, 0, 26, S);

  // Fine aggregate grain + subtle height + dry roughness
  for (let i = 0; i < 6500; i++) {
    const px = (i * 67) % S;
    const py = (i * 113) % S;
    const shade = 52 + ((i * 19) % 28);
    ctx.fillStyle = `rgb(${shade},${shade + 2},${shade + 5})`;
    ctx.fillRect(px, py, 1.8, 1.8);

    const hs = 122 + ((i * 23) % 12);
    hctx.fillStyle = `rgb(${hs},${hs},${hs})`;
    hctx.fillRect(px, py, 1.5, 1.5);

    if (i % 3 === 0) {
      const rs = 205 + ((i * 17) % 32);
      drctx.fillStyle = `rgb(${rs},${rs},${rs})`;
      drctx.fillRect(px, py, 2, 2);
    }
  }

  // Subtle tire wear ruts
  for (const wx of [150, 362]) {
    const grad = ctx.createLinearGradient(wx - 24, 0, wx + 24, 0);
    grad.addColorStop(0, 'rgba(15,17,20,0)');
    grad.addColorStop(0.5, 'rgba(15,17,20,0.28)');
    grad.addColorStop(1, 'rgba(15,17,20,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(wx - 24, 0, 48, S);

    const wGrad = wrctx.createLinearGradient(wx - 20, 0, wx + 20, 0);
    wGrad.addColorStop(0, 'rgba(90,90,90,0)');
    wGrad.addColorStop(0.5, 'rgba(26,26,26,0.8)');
    wGrad.addColorStop(1, 'rgba(90,90,90,0)');
    wrctx.fillStyle = wGrad;
    wrctx.fillRect(wx - 20, 0, 40, S);
  }

  // Outer white curb stripes & dashed yellow center
  ctx.fillStyle = 'rgba(226, 232, 240, 0.78)';
  ctx.fillRect(16, 0, 8, S);
  ctx.fillRect(S - 24, 0, 8, S);
  ctx.fillStyle = 'rgba(250, 204, 21, 0.88)';
  for (let y = 16; y < S; y += 96) {
    ctx.fillRect(S / 2 - 4, y, 8, 52);
  }

  // Rain puddles along shoulder edges
  for (let i = 0; i < 16; i++) {
    const px = i % 2 === 0 ? 52 + (i * 13) % 80 : S - 52 - ((i * 17) % 80);
    const py = (i * 97) % S;
    const rad = 18 + (i % 3) * 10;
    const grad = wrctx.createRadialGradient(px, py, 2, px, py, rad);
    grad.addColorStop(0, 'rgba(16,16,16,0.9)');
    grad.addColorStop(1, 'rgba(90,90,90,0)');
    wrctx.fillStyle = grad;
    wrctx.beginPath();
    wrctx.arc(px, py, rad, 0, Math.PI * 2);
    wrctx.fill();
  }

  return {
    map: configureColorTex(c, anisotropy, 1, 1),
    normalMap: heightCanvasToNormalTex(hc, anisotropy, 1, 1, 0.75),
    dryRoughnessMap: configureDataTex(drc, anisotropy, 1, 1),
    wetRoughnessMap: configureDataTex(wrc, anisotropy, 1, 1),
  };
}

export function createConcreteDrainSlabTexture(anisotropy: number): {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d')!;

  const hc = document.createElement('canvas');
  hc.width = 256;
  hc.height = 256;
  const hctx = hc.getContext('2d')!;

  const rc = document.createElement('canvas');
  rc.width = 256;
  rc.height = 256;
  const rctx = rc.getContext('2d')!;

  ctx.fillStyle = '#a3a8b0';
  ctx.fillRect(0, 0, S, S);
  hctx.fillStyle = '#a8a8a8';
  hctx.fillRect(0, 0, 256, 256);
  rctx.fillStyle = '#e0e0e0';
  rctx.fillRect(0, 0, 256, 256);

  // Subtle slab tint variation + concrete expansion joints + storm drain grates
  for (let y = 0; y < S; y += 128) {
    const tint = ((y / 128) % 2) * 8;
    ctx.fillStyle = `rgb(${156 + tint},${160 + tint},${166 + tint})`;
    ctx.fillRect(0, y + 6, S, 122);

    ctx.fillStyle = '#52525b';
    ctx.fillRect(0, y, S, 6);
    hctx.fillStyle = '#363636';
    hctx.fillRect(0, y * 0.5, 256, 4);

    // Chamfered highlight beside slab joint
    hctx.fillStyle = '#c4c4c4';
    hctx.fillRect(0, y * 0.5 + 4, 256, 2);

    // Drainage grate slots near curb edge
    ctx.fillStyle = '#27272a';
    hctx.fillStyle = '#202020';
    rctx.fillStyle = '#787878';
    for (let slot = 0; slot < 4; slot++) {
      ctx.fillRect(28 + slot * 16, y + 48, 8, 32);
      hctx.fillRect(14 + slot * 8, (y + 48) * 0.5, 4, 16);
      rctx.fillRect(14 + slot * 8, (y + 48) * 0.5, 4, 16);
    }
  }

  // Concrete aggregate speckle & mild dust wear
  for (let i = 0; i < 3600; i++) {
    const px = (i * 37) % S;
    const py = (i * 91) % S;
    const s = 135 + (i % 45);
    ctx.fillStyle = `rgb(${s},${s},${s + 2})`;
    ctx.fillRect(px, py, 2, 2);

    const hs = 148 + (i % 34);
    hctx.fillStyle = `rgb(${hs},${hs},${hs})`;
    hctx.fillRect(px * 0.5, py * 0.5, 1.5, 1.5);
  }

  return {
    map: configureColorTex(c, anisotropy, 1, 4),
    normalMap: heightCanvasToNormalTex(hc, anisotropy, 1, 4, 2.3),
    roughnessMap: configureDataTex(rc, anisotropy, 1, 4),
  };
}

export function createHazardStripeTexture(anisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#eab308';
  ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = '#18181b';
  for (let x = -128; x < 640; x += 96) {
    ctx.beginPath();
    ctx.moveTo(x, 128);
    ctx.lineTo(x + 48, 128);
    ctx.lineTo(x + 112, 0);
    ctx.lineTo(x + 64, 0);
    ctx.closePath();
    ctx.fill();
  }
  for (let i = 0; i < 1200; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.06)';
    ctx.fillRect((i * 43) % 512, (i * 29) % 128, 3, 2);
  }
  return configureColorTex(c, anisotropy, 2, 1);
}

export function createLicensePlateTexture(
  plateNumber: string,
  isCommercial: boolean,
  anisotropy: number,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = isCommercial ? '#facc15' : '#f8fafc';
  ctx.fillRect(0, 0, 256, 64);

  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(4, 4, 24, 56);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('IND', 16, 46);

  ctx.strokeStyle = '#18181b';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 252, 60);

  ctx.fillStyle = '#09090b';
  ctx.font = 'bold 26px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(plateNumber, 140, 34);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

export function createZebraTexture(anisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 128);
  ctx.fillStyle = 'rgba(248, 250, 252, 0.88)';
  for (let x = 22; x < 490; x += 44) {
    ctx.fillRect(x, 10, 24, 108);
    // Subtle tire scuff weathering across crossings
    ctx.fillStyle = 'rgba(38, 41, 48, 0.14)';
    ctx.fillRect(x + 4, 28, 7, 74);
    ctx.fillStyle = 'rgba(248, 250, 252, 0.88)';
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

export function createParkingBayTexture(anisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = 'rgba(21, 128, 61, 0.36)';
  ctx.fillRect(0, 0, 256, 512);

  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 16;
  ctx.strokeRect(10, 10, 236, 492);

  ctx.fillStyle = '#fef08a';
  ctx.font = 'bold 120px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('P', 128, 215);

  ctx.font = 'bold 30px sans-serif';
  ctx.fillText('PARALLEL PARK', 128, 345);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

function drawFittedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  centerX: number,
  baselineY: number,
  startPx: number,
  minPx: number,
  maxWidth: number,
): void {
  let size = startPx;
  ctx.font = `bold ${size}px sans-serif`;
  while (size > minPx && ctx.measureText(text).width > maxWidth) {
    size -= 2;
    ctx.font = `bold ${size}px sans-serif`;
  }
  ctx.fillText(text, centerX, baselineY, maxWidth);
}

export function createSignboardTexture(
  kannada: string,
  english: string,
  bgColor: string,
  textColor: string,
  anisotropy: number,
  subtitle?: string,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 192;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, 512, 192);

  ctx.strokeStyle = textColor;
  ctx.lineWidth = 7;
  ctx.strokeRect(10, 10, 492, 172);

  ctx.fillStyle = textColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  drawFittedText(ctx, kannada, 256, 68, 36, 20, 456);
  drawFittedText(ctx, english, 256, 122, 34, 18, 456);

  if (subtitle) {
    ctx.fillStyle = '#fde047';
    drawFittedText(ctx, subtitle, 256, 160, 22, 14, 456);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

export function createBusRouteBoardTexture(
  routeCode: string,
  kannadaRoute: string,
  englishRoute: string,
  bgHex: string,
  ledHex: string,
  anisotropy: number,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 96);

  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 508, 92);

  // Route badge block on left
  ctx.fillStyle = ledHex;
  ctx.fillRect(10, 12, 118, 72);
  ctx.fillStyle = '#09090b';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  drawFittedText(ctx, routeCode, 69, 49, 34, 20, 108);

  // Kannada top line + English bottom line in crisp LED amber/cyan
  ctx.fillStyle = ledHex;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText(kannadaRoute, 142, 42, 354);
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText(englishRoute, 142, 78, 354);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

export function createClockDialTexture(anisotropy: number): THREE.CanvasTexture {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#f8f5ea';
  ctx.fillRect(0, 0, S, S);

  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(128, 128, 114, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#1e293b';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const inner = i % 3 === 0 ? 84 : 94;
    ctx.lineWidth = i % 3 === 0 ? 6 : 3;
    ctx.beginPath();
    ctx.moveTo(128 + Math.cos(a) * inner, 128 + Math.sin(a) * inner);
    ctx.lineTo(128 + Math.cos(a) * 106, 128 + Math.sin(a) * 106);
    ctx.stroke();
  }

  // Hour & minute hands (classic 10:10 architectural display)
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(128, 128);
  ctx.lineTo(82, 92);
  ctx.stroke();

  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(128, 128);
  ctx.lineTo(182, 82);
  ctx.stroke();

  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(128, 128, 8, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

export interface BuildingFacadeTextureSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
}

export function createBuildingFacadeTexture(
  variant: 'techpark' | 'darshini' | 'apartment' | 'granite' | 'heritage' | 'commercial',
  anisotropy: number,
): BuildingFacadeTextureSet {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d')!;

  const hc = document.createElement('canvas');
  hc.width = 256;
  hc.height = 256;
  const hctx = hc.getContext('2d')!;
  hctx.fillStyle = '#808080';
  hctx.fillRect(0, 0, 256, 256);

  const ec = document.createElement('canvas');
  ec.width = 256;
  ec.height = 256;
  const ectx = ec.getContext('2d')!;
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, 256, 256);

  if (variant === 'techpark') {
    ctx.fillStyle = '#122940';
    ctx.fillRect(0, 0, S, S);
    for (let y = 12; y < 500; y += 34) {
      for (let x = 10; x < 500; x += 32) {
        const hash = ((x * 7 + y * 13) >> 2) % 11;
        const lit = hash === 0 || hash === 3 || hash === 7;
        const warmLit = hash === 3;
        const grad = ctx.createLinearGradient(x, y, x + 24, y + 26);
        grad.addColorStop(0, lit ? '#dbeafe' : '#2a5a85');
        grad.addColorStop(1, lit ? '#60a5fa' : '#0f2b46');
        ctx.fillStyle = grad;
        ctx.globalAlpha = lit ? 0.92 : 0.72;
        ctx.fillRect(x, y, 24, 25);
        hctx.fillStyle = '#484848';
        hctx.fillRect(x * 0.5, y * 0.5, 12, 12);

        if (lit) {
          ectx.fillStyle = warmLit ? '#fde68a' : '#bae6fd';
          ectx.fillRect(x * 0.5, y * 0.5, 12, 12);
        }
      }
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#3d4c5e';
    for (let y = 0; y < S; y += 34) {
      ctx.fillRect(0, y, S, 5);
      hctx.fillStyle = '#d4d4d4';
      hctx.fillRect(0, y * 0.5, 256, 3);
    }
    for (let x = 0; x < S; x += 64) {
      ctx.fillRect(x, 0, 4, S);
      hctx.fillStyle = '#dcdcdc';
      hctx.fillRect(x * 0.5, 0, 2, 256);
    }
  } else if (variant === 'darshini') {
    ctx.fillStyle = '#f8e6bd';
    ctx.fillRect(0, 0, S, S);
    ctx.fillStyle = '#b45309';
    ctx.fillRect(16, 300, 480, 195);
    ctx.fillStyle = '#fffbeb';
    ctx.fillRect(36, 320, 440, 140);
    // Warm shopfront awning stripes & ground vitrine glow
    ctx.fillStyle = '#dc2626';
    for (let x = 20; x < 480; x += 48) {
      ctx.fillRect(x, 286, 24, 22);
      hctx.fillStyle = '#d0d0d0';
      hctx.fillRect(x * 0.5, 143, 12, 11);
    }
    ectx.fillStyle = '#fbbf24';
    ectx.fillRect(18, 160, 220, 70);
    ctx.fillStyle = '#78350f';
    for (let x = 44; x < 450; x += 110) {
      ctx.fillRect(x, 76, 74, 80);
      ctx.fillRect(x, 186, 74, 80);
      hctx.fillStyle = '#404040';
      hctx.fillRect(x * 0.5, 38, 37, 40);
      hctx.fillRect(x * 0.5, 93, 37, 40);
      if ((x / 110) % 2 < 1) {
        ectx.fillStyle = '#fcd34d';
        ectx.fillRect(x * 0.5, 38, 37, 40);
      }
    }
  } else if (variant === 'granite') {
    // Vidhana Soudha Neo-Dravidian warm Magadi buff/ochre-cream granite stonework (REF-01, REF-03)
    ctx.fillStyle = '#d4c3a3';
    ctx.fillRect(0, 0, S, S);
    for (let y = 0; y < S; y += 32) {
      for (let x = 0; x < S; x += 64) {
        const offset = (y / 32) % 2 === 0 ? 0 : 32;
        const tone = 196 + (((x + y) * 7) % 24);
        ctx.fillStyle = `rgb(${tone + 14},${tone + 2},${tone - 20})`;
        ctx.fillRect((x + offset) % S, y, 60, 29);
        hctx.fillStyle = '#b0b0b0';
        hctx.fillRect(((x + offset) % S) * 0.5, y * 0.5, 30, 14);
      }
      ctx.fillStyle = '#8b775b';
      ctx.fillRect(0, y + 29, S, 3);
      hctx.fillStyle = '#383838';
      hctx.fillRect(0, (y + 29) * 0.5, 256, 2);
    }
    // Deep colonnade arches & warm evening architectural uplight map
    ctx.fillStyle = '#3b3024';
    hctx.fillStyle = '#262626';
    ectx.fillStyle = '#f59e0b';
    for (let x = 44; x < 480; x += 96) {
      ctx.fillRect(x, 96, 40, 90);
      ctx.fillRect(x, 280, 40, 90);
      hctx.fillRect(x * 0.5, 48, 20, 45);
      hctx.fillRect(x * 0.5, 140, 20, 45);
      ectx.fillRect(x * 0.5 + 3, 54, 14, 34);
      ectx.fillRect(x * 0.5 + 3, 146, 14, 34);
      ctx.beginPath();
      ctx.arc(x + 20, 96, 20, Math.PI, 0);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x + 20, 280, 20, Math.PI, 0);
      ctx.fill();
    }
  } else if (variant === 'heritage') {
    // Attara Kacheri / State Central Library / KR Market Pompeian red stone + white colonial arches
    ctx.fillStyle = '#991b1b';
    ctx.fillRect(0, 0, S, S);
    for (let y = 0; y < S; y += 32) {
      hctx.fillStyle = '#a8a8a8';
      hctx.fillRect(0, y * 0.5, 256, 14);
      hctx.fillStyle = '#505050';
      hctx.fillRect(0, (y + 28) * 0.5, 256, 2);
    }
    ctx.fillStyle = '#f5f5f4';
    for (let y = 0; y < S; y += 128) {
      ctx.fillRect(0, y, S, 12);
      hctx.fillStyle = '#dcdcdc';
      hctx.fillRect(0, y * 0.5, 256, 6);
    }
    for (let x = 42; x < 480; x += 116) {
      ctx.fillStyle = '#fef2f2';
      ctx.fillRect(x - 8, 70, 68, 128);
      ctx.fillRect(x - 8, 286, 68, 134);
      ctx.fillStyle = '#1c1917';
      ctx.fillRect(x, 82, 52, 108);
      ctx.fillRect(x, 298, 52, 114);
      hctx.fillStyle = '#383838';
      hctx.fillRect(x * 0.5, 41, 26, 54);
      hctx.fillRect(x * 0.5, 149, 26, 57);
      ectx.fillStyle = '#fbbf24';
      ectx.fillRect(x * 0.5 + 3, 45, 20, 46);
      ectx.fillRect(x * 0.5 + 3, 153, 20, 49);
    }
  } else if (variant === 'commercial') {
    // MG Road / Church Street multi-bay retail arcade + upper office glass facade (REF-08, REF-17)
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, S, S);
    // Warm limestone cladding piers
    ctx.fillStyle = '#cbd5e1';
    for (let x = 0; x < S; x += 64) {
      ctx.fillRect(x, 0, 12, S);
      hctx.fillStyle = '#c8c8c8';
      hctx.fillRect(x * 0.5, 0, 6, 256);
    }
    // Horizontal spandrel bands + retail fascia beam
    ctx.fillStyle = '#334155';
    ctx.fillRect(0, 344, S, 18);
    hctx.fillStyle = '#d4d4d4';
    hctx.fillRect(0, 172, 256, 9);

    // 4-bay illuminated shopfront vitrines on ground floor (prevents giant stretched blocks)
    for (let bay = 0; bay < 4; bay++) {
      const bx = 14 + bay * 128;
      const bw = 110;
      const warmBay = bay % 2 === 0;
      ctx.fillStyle = warmBay ? '#fde68a' : '#bae6fd';
      ctx.fillRect(bx, 372, bw, 118);
      // Interior mullion dividers inside each bay
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(bx + 36, 372, 4, 118);
      ctx.fillRect(bx + 74, 372, 4, 118);
      ctx.fillRect(bx, 412, bw, 4);

      ectx.fillStyle = warmBay ? '#fbbf24' : '#7dd3fc';
      ectx.fillRect(bx * 0.5, 186, bw * 0.5, 59);
      ectx.fillStyle = '#000000';
      ectx.fillRect((bx + 36) * 0.5, 186, 2, 59);
      ectx.fillRect((bx + 74) * 0.5, 186, 2, 59);
      ectx.fillRect(bx * 0.5, 206, bw * 0.5, 2);
    }

    // Upper office glass panes (6 tiers x 8 bays)
    for (let y = 18; y < 332; y += 54) {
      for (let x = 16; x < 496; x += 64) {
        const hash = ((x * 5 + y * 9) >> 3) % 7;
        const lit = hash === 0 || hash === 3;
        ctx.fillStyle = lit ? '#38bdf8' : '#0f172a';
        ctx.fillRect(x, y, 42, 38);
        hctx.fillStyle = '#484848';
        hctx.fillRect(x * 0.5, y * 0.5, 21, 19);
        if (lit) {
          ectx.fillStyle = hash === 3 ? '#fde68a' : '#bae6fd';
          ectx.fillRect(x * 0.5, y * 0.5, 21, 19);
        }
      }
    }
  } else {
    // Residential / Indiranagar apartments
    ctx.fillStyle = '#e7e5e4';
    ctx.fillRect(0, 0, S, S);
    for (let y = 24; y < 480; y += 58) {
      for (let x = 28; x < 480; x += 72) {
        ctx.fillStyle = '#334155';
        ctx.fillRect(x, y, 44, 34);
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(x - 4, y + 34, 52, 6);
        hctx.fillStyle = '#424242';
        hctx.fillRect(x * 0.5, y * 0.5, 22, 17);
        hctx.fillStyle = '#d4d4d4';
        hctx.fillRect((x - 4) * 0.5, (y + 34) * 0.5, 26, 3);

        const hash = ((x * 5 + y * 11) >> 2) % 7;
        if (hash === 0 || hash === 2 || hash === 5) {
          ectx.fillStyle = hash === 5 ? '#fed7aa' : '#fde68a';
          ectx.fillRect(x * 0.5, y * 0.5, 22, 17);
        }
      }
    }
  }

  return {
    map: configureColorTex(c, anisotropy, 1, 1),
    normalMap: heightCanvasToNormalTex(hc, anisotropy, 1, 1, 2.2),
    emissiveMap: configureColorTex(ec, anisotropy, 1, 1),
  };
}

export function createWaterTextures(anisotropy: number): {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
} {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  const hc = document.createElement('canvas');
  hc.width = 256;
  hc.height = 256;
  const hctx = hc.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 512, 512);
  grad.addColorStop(0, '#0c4a6e');
  grad.addColorStop(0.5, '#0369a1');
  grad.addColorStop(1, '#0e7490');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  hctx.fillStyle = '#808080';
  hctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 480; i++) {
    const x = (i * 73) % 512;
    const y = (i * 137) % 512;
    const w = 18 + (i % 24);
    ctx.fillStyle = i % 3 === 0 ? 'rgba(186,230,253,0.16)' : 'rgba(8,47,73,0.18)';
    ctx.fillRect(x, y, w, 3);
    hctx.fillStyle = i % 2 === 0 ? '#a8a8a8' : '#585858';
    hctx.fillRect((x * 0.5) % 256, (y * 0.5) % 256, w * 0.5, 2);
  }

  return {
    map: configureColorTex(c, anisotropy, 4, 4),
    normalMap: heightCanvasToNormalTex(hc, anisotropy, 4, 4, 1.8),
  };
}

export function createGrassTurfTextures(anisotropy: number): {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  const hc = document.createElement('canvas');
  hc.width = 256;
  hc.height = 256;
  const hctx = hc.getContext('2d')!;

  const rc = document.createElement('canvas');
  rc.width = 256;
  rc.height = 256;
  const rctx = rc.getContext('2d')!;

  ctx.fillStyle = '#2d5721';
  ctx.fillRect(0, 0, 512, 512);
  hctx.fillStyle = '#808080';
  hctx.fillRect(0, 0, 256, 256);
  rctx.fillStyle = '#eaeaea';
  rctx.fillRect(0, 0, 256, 256);

  // Mottled garden soil patches + natural tropical lawn variation
  for (let i = 0; i < 7200; i++) {
    const px = Math.abs((Math.sin(i * 19.31) * 43758.5453) % 1) * 512;
    const py = Math.abs((Math.sin(i * 91.77) * 43758.5453) % 1) * 512;
    const kind = i % 6;
    ctx.fillStyle =
      kind === 0
        ? '#1f4516'
        : kind === 1
          ? '#3b6d28'
          : kind === 2
            ? '#497d31'
            : kind === 3
              ? '#29521d'
              : kind === 4
                ? '#4a5d23'
                : '#5a4d2c';
    ctx.fillRect(px, py, 3, 5);

    const hs = 96 + (i % 68);
    hctx.fillStyle = `rgb(${hs},${hs},${hs})`;
    hctx.fillRect(px * 0.5, py * 0.5, 2, 2);

    if (i % 4 === 0) {
      const rs = 224 + (i % 28);
      rctx.fillStyle = `rgb(${rs},${rs},${rs})`;
      rctx.fillRect(px * 0.5, py * 0.5, 2, 2);
    }
  }

  return {
    map: configureColorTex(c, anisotropy, 16, 16),
    normalMap: heightCanvasToNormalTex(hc, anisotropy, 16, 16, 2.0),
    roughnessMap: configureDataTex(rc, anisotropy, 16, 16),
  };
}

export function createBengaluruCurbTexture(anisotropy: number): {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
} {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 64;
  const ctx = c.getContext('2d')!;

  const hc = document.createElement('canvas');
  hc.width = 512;
  hc.height = 64;
  const hctx = hc.getContext('2d')!;
  hctx.fillStyle = '#b4b4b4';
  hctx.fillRect(0, 0, 512, 64);

  const seg = 64;
  for (let x = 0; x < 512; x += seg) {
    ctx.fillStyle = (x / seg) % 2 === 0 ? '#15803d' : '#f1f5f9';
    ctx.fillRect(x, 0, seg, 64);

    // Recessed vertical expansion joint between stone curbstones
    ctx.fillStyle = 'rgba(24,24,27,0.38)';
    ctx.fillRect(x, 0, 3, 64);
    hctx.fillStyle = '#3c3c3c';
    hctx.fillRect(x, 0, 4, 64);
  }
  // Top chamfer highlight + granite speckle + bottom grime
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(0, 0, 512, 6);
  hctx.fillStyle = '#dcdcdc';
  hctx.fillRect(0, 0, 512, 8);
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.1)' : 'rgba(255,255,255,0.06)';
    ctx.fillRect((i * 47) % 512, (i * 23) % 64, 2, 2);
  }
  ctx.fillStyle = 'rgba(24,24,27,0.24)';
  ctx.fillRect(0, 48, 512, 16);

  return {
    map: configureColorTex(c, anisotropy, 18, 1),
    normalMap: heightCanvasToNormalTex(hc, anisotropy, 18, 1, 2.4),
  };
}

export function createMedianCurbTexture(anisotropy: number): {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
} {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 64;
  const ctx = c.getContext('2d')!;

  const hc = document.createElement('canvas');
  hc.width = 512;
  hc.height = 64;
  const hctx = hc.getContext('2d')!;
  hctx.fillStyle = '#b4b4b4';
  hctx.fillRect(0, 0, 512, 64);

  const seg = 64;
  for (let x = 0; x < 512; x += seg) {
    ctx.fillStyle = (x / seg) % 2 === 0 ? '#eab308' : '#18181b';
    ctx.fillRect(x, 0, seg, 64);
    ctx.fillStyle = 'rgba(9,9,11,0.45)';
    ctx.fillRect(x, 0, 3, 64);
    hctx.fillStyle = '#383838';
    hctx.fillRect(x, 0, 4, 64);
  }
  for (let i = 0; i < 700; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.05)';
    ctx.fillRect((i * 43) % 512, (i * 19) % 64, 2, 2);
  }
  ctx.fillStyle = 'rgba(15,15,18,0.28)';
  ctx.fillRect(0, 48, 512, 16);

  return {
    map: configureColorTex(c, anisotropy, 14, 1),
    normalMap: heightCanvasToNormalTex(hc, anisotropy, 14, 1, 2.2),
  };
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0,0,0,0.78)');
  grad.addColorStop(0.58, 'rgba(0,0,0,0.32)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createFoliageCanopyTexture(anisotropy: number): {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
} {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d')!;

  const hc = document.createElement('canvas');
  hc.width = 256;
  hc.height = 256;
  const hctx = hc.getContext('2d')!;

  ctx.clearRect(0, 0, S, S);
  hctx.fillStyle = '#505050';
  hctx.fillRect(0, 0, 256, 256);

  // Inner dense foliage core so centers stay lush while edges feather for dappled sunlight
  const coreGrad = ctx.createRadialGradient(256, 256, 28, 256, 256, 240);
  coreGrad.addColorStop(0, 'rgba(220,224,218,0.98)');
  coreGrad.addColorStop(0.62, 'rgba(186,194,182,0.88)');
  coreGrad.addColorStop(1, 'rgba(140,148,136,0)');
  ctx.fillStyle = coreGrad;
  ctx.beginPath();
  ctx.arc(256, 256, 240, 0, Math.PI * 2);
  ctx.fill();

  // 420 overlapping organic leaflets (neutral grayscale/ivory so instanceColor tints cleanly)
  for (let i = 0; i < 420; i++) {
    const a = (i * 2.399963) % (Math.PI * 2);
    const rad = Math.sqrt((i + 1) / 420) * 224;
    const lx = 256 + Math.cos(a) * rad + Math.sin(i * 17.3) * 14;
    const ly = 256 + Math.sin(a) * rad + Math.cos(i * 11.7) * 14;
    const rx = 14 + ((i * 7) % 16);
    const ry = 7 + ((i * 5) % 8);
    const rot = a + ((i % 9) - 4) * 0.22;
    const lum = 158 + ((i * 29) % 88);

    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(rot);
    ctx.fillStyle = `rgb(${lum},${Math.min(255, lum + 8)},${Math.max(110, lum - 10)})`;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const hLum = 128 + ((i * 19) % 92);
    hctx.save();
    hctx.translate(lx * 0.5, ly * 0.5);
    hctx.rotate(rot);
    hctx.fillStyle = `rgb(${hLum},${hLum},${hLum})`;
    hctx.beginPath();
    hctx.ellipse(0, 0, rx * 0.5, ry * 0.5, 0, 0, Math.PI * 2);
    hctx.fill();
    hctx.restore();
  }

  return {
    map: configureColorTex(c, anisotropy, 1, 1),
    normalMap: heightCanvasToNormalTex(hc, anisotropy, 1, 1, 1.35),
  };
}

export function createTreeBarkTexture(anisotropy: number): {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
} {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d')!;

  const hc = document.createElement('canvas');
  hc.width = S;
  hc.height = S;
  const hctx = hc.getContext('2d')!;

  ctx.fillStyle = '#4e3b2b';
  ctx.fillRect(0, 0, S, S);
  hctx.fillStyle = '#808080';
  hctx.fillRect(0, 0, S, S);

  for (let i = 0; i < 180; i++) {
    const x = (i * 23) % S;
    const y = (i * 41) % S;
    const w = 3 + (i % 5);
    const h = 24 + ((i * 17) % 52);
    const dark = i % 2 === 0;
    ctx.fillStyle = dark ? '#342519' : '#65503d';
    ctx.fillRect(x, y, w, h);
    const hs = dark ? 68 : 168;
    hctx.fillStyle = `rgb(${hs},${hs},${hs})`;
    hctx.fillRect(x, y, w, h);
  }
  // Subtle mossy Bengaluru tropical lichen flecks
  for (let i = 0; i < 45; i++) {
    ctx.fillStyle = 'rgba(101, 133, 72, 0.25)';
    ctx.beginPath();
    ctx.arc((i * 59) % S, (i * 83) % S, 4 + (i % 5), 0, Math.PI * 2);
    ctx.fill();
  }

  return {
    map: configureColorTex(c, anisotropy, 1, 2),
    normalMap: heightCanvasToNormalTex(hc, anisotropy, 1, 2, 1.6),
  };
}

export function createBlossomScatterTexture(anisotropy: number): THREE.CanvasTexture {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, S, S);

  for (let i = 0; i < 160; i++) {
    const a = (i * 2.399963) % (Math.PI * 2);
    const rad = Math.sqrt((i + 1) / 160) * 114;
    const px = 128 + Math.cos(a) * rad;
    const py = 128 + Math.sin(a) * rad;
    const tone = 212 + ((i * 17) % 43);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(i * 1.1);
    ctx.fillStyle = `rgba(${tone},${tone},${tone},0.88)`;
    ctx.beginPath();
    ctx.ellipse(0, 0, 4.5 + (i % 4), 2.4 + (i % 2), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  return configureColorTex(c, anisotropy, 1, 1);
}

