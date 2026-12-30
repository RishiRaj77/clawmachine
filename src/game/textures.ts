import * as THREE from 'three';
import type { DisplayMode } from './types';

/**
 * Draws the iconic overlapping folded-ribbon Myntra "M" emblem cleanly in vector paths.
 */
function drawMyntraRibbonMark(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  h: number,
  alpha = 1,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.globalAlpha = alpha;
  const s = h / 100;
  ctx.scale(s, s);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const drawCapsuleBar = (
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    w: number,
    c1: string,
    c2: string,
  ) => {
    const g = ctx.createLinearGradient(x1, y1, x2, y2);
    g.addColorStop(0, c1);
    g.addColorStop(1, c2);
    ctx.strokeStyle = g;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  };

  // 1. Left outer rising stroke (Hot Pink -> Magenta)
  drawCapsuleBar(-50, 36, -24, -36, 22, '#FF3F6C', '#E8245E');
  // 2. Left inner descending fold (Coral Orange -> Warm Peach)
  drawCapsuleBar(-24, -36, 2, 20, 21, '#FF6B35', '#FF9F29');
  // 3. Right inner rising fold (Sunset Orange -> Golden Coral)
  drawCapsuleBar(2, 20, 26, -36, 21, '#FDB813', '#FF5E62');
  // 4. Right outer descending stroke (Signature Myntra Pink -> Deep Rose)
  drawCapsuleBar(26, -36, 50, 36, 22, '#FF3F6C', '#D81B60');

  // Subtle glossy overlap highlights at the 3 ribbon vertices
  ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.beginPath();
  ctx.arc(-24, -36, 7, 0, Math.PI * 2);
  ctx.arc(26, -36, 7, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/**
 * Generates a custom HDR-style procedural fashion-studio + Myntra magenta/coral IBL environment map:
 * - holobox: luxury editorial boutique reflections (warm studio softbox + Myntra magenta/coral rim strips)
 * - holotube: high-contrast black-void studio rim reflections so capsules & chrome pop out of pure black
 */
export function createCabinetEnvironment(
  renderer: THREE.WebGLRenderer,
  mode: DisplayMode = 'holobox',
): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  const isTube = mode === 'holotube';
  envScene.background = new THREE.Color(isTube ? 0x020103 : 0x0a060e);

  const roomGeo = new THREE.BoxGeometry(14, 14, 14);
  const roomMat = new THREE.MeshBasicMaterial({
    color: isTube ? 0x040206 : 0x120a18,
    side: THREE.BackSide,
  });
  envScene.add(new THREE.Mesh(roomGeo, roomMat));

  // Crisp overhead fashion-studio softbox (clean white-warm specular highlights on spheres & chrome)
  const topPanelMat = new THREE.MeshBasicMaterial({
    color: isTube ? new THREE.Color(5.4, 5.2, 5.6) : new THREE.Color(4.6, 4.5, 4.8),
  });
  const topMain = new THREE.Mesh(new THREE.PlaneGeometry(isTube ? 4.8 : 5.4, isTube ? 4.8 : 4.0), topPanelMat);
  topMain.position.set(0, 6.8, 0.4);
  topMain.rotation.x = Math.PI / 2;
  envScene.add(topMain);

  // Sculptural upper-front neutral key reflection card
  const frontKeyMat = new THREE.MeshBasicMaterial({
    color: isTube ? new THREE.Color(2.8, 2.7, 2.9) : new THREE.Color(2.3, 2.2, 2.4),
  });
  const frontKey = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 2.8), frontKeyMat);
  frontKey.position.set(2.4, 3.4, 6.5);
  frontKey.lookAt(0, 0, 0);
  envScene.add(frontKey);

  // Signature Myntra vertical rim reflection strips (Magenta left, Warm Coral-Pink right)
  const magentaStripMat = new THREE.MeshBasicMaterial({
    color: isTube ? new THREE.Color(5.8, 1.3, 2.6) : new THREE.Color(4.8, 1.1, 2.2),
  });
  const coralStripMat = new THREE.MeshBasicMaterial({
    color: isTube ? new THREE.Color(5.6, 2.2, 1.3) : new THREE.Color(4.6, 1.9, 1.1),
  });
  const stripGeo = new THREE.PlaneGeometry(isTube ? 0.52 : 0.38, 11.0);
  const stripCoords: [number, number, number, number, boolean][] = [
    [-6.2, 0, 4.2, Math.PI * 0.35, true],
    [6.2, 0, 4.2, -Math.PI * 0.35, false],
    [-6.2, 0, -4.2, Math.PI * 0.65, true],
    [6.2, 0, -4.2, -Math.PI * 0.65, false],
  ];
  for (const [x, y, z, ry, isLeft] of stripCoords) {
    const strip = new THREE.Mesh(stripGeo, isLeft ? magentaStripMat : coralStripMat);
    strip.position.set(x, y, z);
    strip.rotation.y = ry;
    envScene.add(strip);
  }

  // Soft warm-rose floor bounce so chrome undersides retain luxury metallic sheen
  const bounceMat = new THREE.MeshBasicMaterial({
    color: isTube ? new THREE.Color(0.45, 0.2, 0.32) : new THREE.Color(0.5, 0.24, 0.36),
  });
  const bounce = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), bounceMat);
  bounce.position.set(0, -6.5, 0);
  bounce.rotation.x = -Math.PI / 2;
  envScene.add(bounce);

  const envRT = pmrem.fromScene(envScene, 0.032);
  roomGeo.dispose();
  roomMat.dispose();
  topPanelMat.dispose();
  frontKeyMat.dispose();
  magentaStripMat.dispose();
  coralStripMat.dispose();
  stripGeo.dispose();
  bounceMat.dispose();
  pmrem.dispose();

  return envRT.texture;
}

/**
 * Brushed metal roughness texture for machined aluminum & steel surfaces.
 */
export function createBrushedMetalTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y++) {
    const shade = 112 + Math.floor((Math.sin(y * 0.9) * 0.5 + Math.random()) * 30);
    ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
    ctx.fillRect(0, y, 256, 1);
  }
  for (let i = 0; i < 360; i++) {
    const y = Math.random() * 256;
    const x = Math.random() * 256;
    const len = 30 + Math.random() * 110;
    const v = 92 + Math.floor(Math.random() * 80);
    ctx.fillStyle = `rgba(${v},${v},${v},0.34)`;
    ctx.fillRect(x, y, len, 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

/**
 * Glossy two-tone gachapon capsule albedo + seam bump map.
 */
export function createCapsuleTexture(baseColorHex: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const w = 512;
  const h = 256;

  const albedo = document.createElement('canvas');
  albedo.width = w;
  albedo.height = h;
  const ctx = albedo.getContext('2d')!;

  const c = new THREE.Color(baseColorHex);
  const bright = c.clone().offsetHSL(0, 0.04, 0.08);
  const deep = c.clone().offsetHSL(0, 0.02, -0.09);

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, `#${bright.getHexString()}`);
  grad.addColorStop(0.42, `#${c.getHexString()}`);
  grad.addColorStop(0.58, `#${deep.getHexString()}`);
  grad.addColorStop(1, `#${c.getHexString()}`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const bandHalf = 15;
  const midY = h / 2;
  ctx.fillStyle = '#fffafb';
  ctx.fillRect(0, midY - bandHalf, w, bandHalf * 2);

  ctx.fillStyle = 'rgba(0,0,0,0.14)';
  ctx.fillRect(0, midY - bandHalf, w, 2);
  ctx.fillRect(0, midY + bandHalf - 2, w, 2);

  ctx.fillStyle = 'rgba(20, 12, 24, 0.48)';
  ctx.fillRect(0, midY - 2, w, 4);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.fillRect(0, midY + 2, w, 2);

  ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
  ctx.beginPath();
  ctx.arc(w * 0.25, 26, 4.5, 0, Math.PI * 2);
  ctx.arc(w * 0.75, 26, 4.5, 0, Math.PI * 2);
  ctx.fill();

  const map = new THREE.CanvasTexture(albedo);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 64;
  bumpCanvas.height = 256;
  const bctx = bumpCanvas.getContext('2d')!;
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 64, 256);
  bctx.fillStyle = '#242424';
  bctx.fillRect(0, midY - 3, 64, 6);
  bctx.fillStyle = '#b8b8b8';
  bctx.fillRect(0, midY - 6, 64, 3);
  bctx.fillRect(0, midY + 3, 64, 3);

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  return { map, bumpMap };
}

/**
 * Deep recessed Myntra editorial noir-plum Holobox back wall with subtle
 * architectural panel seams, corner AO, magenta/coral vertical edge wash,
 * and understated embossed Myntra "M" + wordmark focal emblem.
 */
export function createCabinetWallTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Deep luxury editorial plum-noir gradient
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#221329');
  grad.addColorStop(0.48, '#170d1d');
  grad.addColorStop(1, '#0b0610');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle warm-rose studio halo behind upper center
  const spot = ctx.createRadialGradient(256, 155, 16, 256, 200, 270);
  spot.addColorStop(0, 'rgba(255, 63, 108, 0.16)');
  spot.addColorStop(0.5, 'rgba(255, 107, 53, 0.06)');
  spot.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = spot;
  ctx.fillRect(0, 0, 512, 512);

  // Architectural vertical + horizontal recessed seams
  ctx.strokeStyle = 'rgba(4, 2, 8, 0.64)';
  ctx.lineWidth = 3;
  for (const x of [128, 256, 384]) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 512);
    ctx.stroke();
  }
  for (const y of [102, 204, 306, 408]) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(255, 145, 175, 0.08)';
  ctx.lineWidth = 1;
  for (const x of [130, 258, 386]) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 512);
    ctx.stroke();
  }
  for (const y of [104, 206, 308, 410]) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }

  // Tasteful low-contrast embossed Myntra ribbon watermark centered cleanly inside upper bay
  drawMyntraRibbonMark(ctx, 256, 126, 72, 0.34);
  ctx.save();
  ctx.fillStyle = 'rgba(255, 234, 242, 0.30)';
  ctx.font = '700 20px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('M Y N T R A', 256, 180);
  ctx.restore();

  // Baked perimeter corner ambient occlusion for unmistakable 3D recess depth
  const aoTop = ctx.createLinearGradient(0, 0, 0, 90);
  aoTop.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  aoTop.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = aoTop;
  ctx.fillRect(0, 0, 512, 90);

  const aoBot = ctx.createLinearGradient(0, 512, 0, 390);
  aoBot.addColorStop(0, 'rgba(0, 0, 0, 0.86)');
  aoBot.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = aoBot;
  ctx.fillRect(0, 390, 512, 122);

  // Left magenta wash + corner AO
  const aoLeft = ctx.createLinearGradient(0, 0, 108, 0);
  aoLeft.addColorStop(0, 'rgba(0, 0, 0, 0.62)');
  aoLeft.addColorStop(0.32, 'rgba(255, 63, 108, 0.19)');
  aoLeft.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = aoLeft;
  ctx.fillRect(0, 0, 108, 512);

  // Right coral-pink wash + corner AO
  const aoRight = ctx.createLinearGradient(512, 0, 404, 0);
  aoRight.addColorStop(0, 'rgba(0, 0, 0, 0.62)');
  aoRight.addColorStop(0.32, 'rgba(255, 107, 53, 0.18)');
  aoRight.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = aoRight;
  ctx.fillRect(404, 0, 108, 512);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Receding Myntra side-wall texture with front-to-back depth gradient & perspective guide ribs.
 */
export function createSideWallDepthTexture(flipU = false): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const depthGrad = ctx.createLinearGradient(flipU ? 512 : 0, 0, flipU ? 0 : 512, 0);
  depthGrad.addColorStop(0, '#0b0610');
  depthGrad.addColorStop(0.55, '#190e20');
  depthGrad.addColorStop(1, '#26152f');
  ctx.fillStyle = depthGrad;
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 1; i <= 7; i++) {
    const y = Math.round((i / 8) * 512);
    ctx.strokeStyle = 'rgba(4, 2, 8, 0.65)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 128, 162, 0.12)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, y + 2);
    ctx.lineTo(512, y + 2);
    ctx.stroke();
  }

  for (const x of [170, 342]) {
    ctx.strokeStyle = 'rgba(4, 2, 8, 0.56)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 512);
    ctx.stroke();
  }

  const aoTop = ctx.createLinearGradient(0, 0, 0, 84);
  aoTop.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  aoTop.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = aoTop;
  ctx.fillRect(0, 0, 512, 84);

  const aoBot = ctx.createLinearGradient(0, 512, 0, 396);
  aoBot.addColorStop(0, 'rgba(0, 0, 0, 0.86)');
  aoBot.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = aoBot;
  ctx.fillRect(0, 396, 512, 116);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Luxury branded lower cabinet fascia texture for Holobox — completely replaces
 * the empty bottom black gap with a flagship Myntra boutique pedestal fascia.
 */
export function createMyntraFasciaTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Rich satin plum-charcoal architectural cabinet body
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#1e1226');
  bg.addColorStop(0.28, '#160d1c');
  bg.addColorStop(1, '#0d0712');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle ambient magenta-coral center sheen in upper visible band
  const sheen = ctx.createRadialGradient(w * 0.5, 92, 20, w * 0.5, 92, 390);
  sheen.addColorStop(0, 'rgba(255, 63, 108, 0.24)');
  sheen.addColorStop(0.5, 'rgba(255, 107, 53, 0.08)');
  sheen.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, w, h);

  // Top iconic Myntra multi-tone signature gradient bar flush under glass sill
  const bar = ctx.createLinearGradient(0, 0, w, 0);
  bar.addColorStop(0, '#FF3F6C');
  bar.addColorStop(0.32, '#FF6B35');
  bar.addColorStop(0.55, '#FDB813');
  bar.addColorStop(0.78, '#FF3F6C');
  bar.addColorStop(1, '#E11D74');
  ctx.fillStyle = bar;
  ctx.fillRect(0, 0, w, 14);

  // Sleek hairline separator below gradient bar
  ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.fillRect(0, 16, w, 2);

  // Subtle diagonal luxury satin pinstripe texture in background
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.025)';
  ctx.lineWidth = 2;
  for (let x = -h; x < w + h; x += 28) {
    ctx.beginPath();
    ctx.moveTo(x, 18);
    ctx.lineTo(x + 120, h);
    ctx.stroke();
  }

  // Hero Myntra Brand Lockup positioned cleanly in the upper visible band of the lower fascia
  const lockupY = 66;
  drawMyntraRibbonMark(ctx, w * 0.5 - 118, lockupY, 56, 1.0);

  ctx.save();
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 46px -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('MYNTRA', w * 0.5 - 64, lockupY + 2);
  ctx.restore();

  // Thin bottom architectural accent line below lockup
  const subBar = ctx.createLinearGradient(w * 0.3, 0, w * 0.7, 0);
  subBar.addColorStop(0, 'rgba(255, 63, 108, 0)');
  subBar.addColorStop(0.5, 'rgba(255, 63, 108, 0.45)');
  subBar.addColorStop(1, 'rgba(255, 107, 53, 0)');
  ctx.fillStyle = subBar;
  ctx.fillRect(w * 0.25, 114, w * 0.5, 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Compact illuminated Myntra badge texture for the Holotube front circular pedestal bevel.
 */
export function createHolotubeBrandBadgeTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  drawMyntraRibbonMark(ctx, w * 0.5 - 92, h * 0.5, 58, 1.0);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 46px -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('MYNTRA', w * 0.5 - 40, h * 0.5 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Grounded architectural floor texture:
 * - holobox: receding charcoal-plum tiled deck + perimeter AO
 * - holotube: radial brushed circular metallic pedestal with concentric Myntra-tinted rings
 */
export function createFloorDepthTexture(mode: DisplayMode): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  if (mode === 'holotube') {
    const cx = size / 2;
    const cy = size / 2;
    const rad = ctx.createRadialGradient(cx, cy, 16, cx, cy, size * 0.5);
    rad.addColorStop(0, '#241428');
    rad.addColorStop(0.55, '#140b18');
    rad.addColorStop(0.88, '#09050c');
    rad.addColorStop(1, '#020103');
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, size, size);

    for (const r of [68, 128, 186, 232]) {
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.62)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 92, 138, 0.16)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(cx, cy, r + 2, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(255, 165, 190, 0.045)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 32, cy + Math.sin(a) * 32);
      ctx.lineTo(cx + Math.cos(a) * 246, cy + Math.sin(a) * 246);
      ctx.stroke();
    }
  } else {
    const grad = ctx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0, '#0c0712');
    grad.addColorStop(0.55, '#180e20');
    grad.addColorStop(1, '#23142e');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = 'rgba(4, 2, 8, 0.65)';
    ctx.lineWidth = 3;
    for (let i = 1; i < 6; i++) {
      const p = Math.round((i / 6) * size);
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, size);
      ctx.moveTo(0, p);
      ctx.lineTo(size, p);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255, 128, 162, 0.09)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 6; i++) {
      const p = Math.round((i / 6) * size) + 2;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, size);
      ctx.moveTo(0, p);
      ctx.lineTo(size, p);
      ctx.stroke();
    }

    const edge = 64;
    const g1 = ctx.createLinearGradient(0, 0, 0, edge);
    g1.addColorStop(0, 'rgba(0,0,0,0.82)');
    g1.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, size, edge);

    const g2 = ctx.createLinearGradient(0, size, 0, size - edge);
    g2.addColorStop(0, 'rgba(0,0,0,0.65)');
    g2.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g2;
    ctx.fillRect(0, size - edge, size, edge);

    const g3 = ctx.createLinearGradient(0, 0, edge, 0);
    g3.addColorStop(0, 'rgba(0,0,0,0.72)');
    g3.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g3;
    ctx.fillRect(0, 0, edge, size);

    const g4 = ctx.createLinearGradient(size, 0, size - edge, 0);
    g4.addColorStop(0, 'rgba(0,0,0,0.72)');
    g4.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g4;
    ctx.fillRect(size - edge, 0, edge, size);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Subtle curved-cylinder specular glass sheen texture for Holotube (rose-white optical rim).
 */
export function createTubeGlassTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  const streaks = [
    { u: 0.23, width: 22, alpha: 0.22 },
    { u: 0.26, width: 7, alpha: 0.4 },
    { u: 0.74, width: 7, alpha: 0.4 },
    { u: 0.77, width: 22, alpha: 0.22 },
  ];
  for (const s of streaks) {
    const cx = s.u * w;
    const g = ctx.createLinearGradient(cx - s.width, 0, cx + s.width, 0);
    g.addColorStop(0, 'rgba(255, 160, 195, 0)');
    g.addColorStop(0.5, `rgba(255, 224, 236, ${s.alpha})`);
    g.addColorStop(1, 'rgba(255, 160, 195, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(cx - s.width, 0, s.width * 2, h);
  }

  ctx.globalCompositeOperation = 'destination-in';
  const vf = ctx.createLinearGradient(0, 0, 0, h);
  vf.addColorStop(0, 'rgba(255,255,255,0.2)');
  vf.addColorStop(0.15, 'rgba(255,255,255,1)');
  vf.addColorStop(0.85, 'rgba(255,255,255,1)');
  vf.addColorStop(1, 'rgba(255,255,255,0.2)');
  ctx.fillStyle = vf;
  ctx.fillRect(0, 0, w, h);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Soft dark radial contact shadow disc projected dynamically beneath the claw.
 */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;

  const g = ctx.createRadialGradient(c, c, 4, c, c, c);
  g.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  g.addColorStop(0.45, 'rgba(0, 0, 0, 0.36)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Crisp Myntra Pink target reticle projected beneath claw for exact 3D depth alignment.
 */
export function createTargetReticleTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, size * 0.48);
  grad.addColorStop(0, 'rgba(255, 63, 108, 0.42)');
  grad.addColorStop(0.45, 'rgba(255, 107, 53, 0.14)');
  grad.addColorStop(0.75, 'rgba(255, 63, 108, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(255, 148, 178, 0.85)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.34, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 2.5;
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * size * 0.24, cy + Math.sin(a) * size * 0.24);
    ctx.lineTo(cx + Math.cos(a) * size * 0.42, cy + Math.sin(a) * size * 0.42);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
