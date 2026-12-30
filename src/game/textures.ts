import * as THREE from 'three';
import type { DisplayMode } from './types';

/**
 * Loads an official static logo PNG from /public with crisp sRGB color space & anisotropic filtering.
 */
export function loadBrandLogoTexture(url: string): THREE.Texture {
  const loader = new THREE.TextureLoader();
  const tex = loader.load(url);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Generates a soft, diffused fashion-studio PMREM environment map (controlled specular roll-off,
 * zero harsh wet-mirror hotspots):
 * - holobox: subtle warm studio overhead diffusion + soft Myntra magenta/coral edge accents
 * - holotube: clean black-void soft studio rim reflections
 */
export function createCabinetEnvironment(
  renderer: THREE.WebGLRenderer,
  mode: DisplayMode = 'holobox',
): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  const isTube = mode === 'holotube';
  envScene.background = new THREE.Color(isTube ? 0x020103 : 0x09060d);

  const roomGeo = new THREE.BoxGeometry(14, 14, 14);
  const roomMat = new THREE.MeshBasicMaterial({
    color: isTube ? 0x040206 : 0x100916,
    side: THREE.BackSide,
  });
  envScene.add(new THREE.Mesh(roomGeo, roomMat));

  // Soft diffused overhead studio light (no harsh mirror glare!)
  const topPanelMat = new THREE.MeshBasicMaterial({
    color: isTube ? new THREE.Color(2.2, 2.15, 2.25) : new THREE.Color(2.0, 1.95, 2.05),
  });
  const topMain = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 4.6), topPanelMat);
  topMain.position.set(0, 6.8, 0.4);
  topMain.rotation.x = Math.PI / 2;
  envScene.add(topMain);

  // Gentle front-right fill card
  const frontKeyMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.05, 1.02, 1.08),
  });
  const frontKey = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 3.0), frontKeyMat);
  frontKey.position.set(2.4, 3.4, 6.5);
  frontKey.lookAt(0, 0, 0);
  envScene.add(frontKey);

  // Subtle Myntra vertical edge tints (Magenta left, Coral right)
  const magentaStripMat = new THREE.MeshBasicMaterial({
    color: isTube ? new THREE.Color(2.6, 0.65, 1.2) : new THREE.Color(2.2, 0.55, 1.05),
  });
  const coralStripMat = new THREE.MeshBasicMaterial({
    color: isTube ? new THREE.Color(2.5, 1.0, 0.6) : new THREE.Color(2.1, 0.88, 0.52),
  });
  const stripGeo = new THREE.PlaneGeometry(0.55, 11.0);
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

  // Soft muted floor bounce
  const bounceMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0.32, 0.16, 0.24),
  });
  const bounce = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), bounceMat);
  bounce.position.set(0, -6.5, 0);
  bounce.rotation.x = -Math.PI / 2;
  envScene.add(bounce);

  // Higher prefilter blur (0.068) softens reflections into tactile satin finish
  const envRT = pmrem.fromScene(envScene, 0.068);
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
 * Brushed metal roughness texture for satin machined aluminum & steel surfaces.
 */
export function createBrushedMetalTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#929292';
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y++) {
    const shade = 126 + Math.floor((Math.sin(y * 0.9) * 0.5 + Math.random()) * 26);
    ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
    ctx.fillRect(0, y, 256, 1);
  }
  for (let i = 0; i < 320; i++) {
    const y = Math.random() * 256;
    const x = Math.random() * 256;
    const len = 30 + Math.random() * 110;
    const v = 110 + Math.floor(Math.random() * 64);
    ctx.fillStyle = `rgba(${v},${v},${v},0.32)`;
    ctx.fillRect(x, y, len, 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

/**
 * Natural satin-matte two-tone gachapon capsule albedo + subtle seam bump map.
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
  const bright = c.clone().offsetHSL(0, 0.02, 0.05);
  const deep = c.clone().offsetHSL(0, 0.02, -0.07);

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, `#${bright.getHexString()}`);
  grad.addColorStop(0.42, `#${c.getHexString()}`);
  grad.addColorStop(0.58, `#${deep.getHexString()}`);
  grad.addColorStop(1, `#${c.getHexString()}`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const bandHalf = 15;
  const midY = h / 2;
  ctx.fillStyle = '#f8f5f7';
  ctx.fillRect(0, midY - bandHalf, w, bandHalf * 2);

  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  ctx.fillRect(0, midY - bandHalf, w, 2);
  ctx.fillRect(0, midY + bandHalf - 2, w, 2);

  ctx.fillStyle = 'rgba(20, 12, 24, 0.42)';
  ctx.fillRect(0, midY - 2, w, 4);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.fillRect(0, midY + 2, w, 2);

  ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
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
  bctx.fillStyle = '#303030';
  bctx.fillRect(0, midY - 3, 64, 6);
  bctx.fillStyle = '#a8a8a8';
  bctx.fillRect(0, midY - 6, 64, 3);
  bctx.fillRect(0, midY + 3, 64, 3);

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  return { map, bumpMap };
}

/**
 * Deep matte editorial plum-noir Holobox recessed back wall with architectural panel seams,
 * baked perimeter corner AO, and subtle magenta/coral vertical edge wash.
 * (Official Myntra logo decal is mounted cleanly over this wall in cabinet.ts.)
 */
export function createCabinetWallTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#1e1224');
  grad.addColorStop(0.48, '#150c1b');
  grad.addColorStop(1, '#0b0610');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  const spot = ctx.createRadialGradient(256, 155, 16, 256, 200, 270);
  spot.addColorStop(0, 'rgba(255, 63, 108, 0.13)');
  spot.addColorStop(0.5, 'rgba(255, 107, 53, 0.05)');
  spot.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = spot;
  ctx.fillRect(0, 0, 512, 512);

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

  ctx.strokeStyle = 'rgba(255, 145, 175, 0.06)';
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

  const aoLeft = ctx.createLinearGradient(0, 0, 108, 0);
  aoLeft.addColorStop(0, 'rgba(0, 0, 0, 0.62)');
  aoLeft.addColorStop(0.32, 'rgba(255, 63, 108, 0.16)');
  aoLeft.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = aoLeft;
  ctx.fillRect(0, 0, 108, 512);

  const aoRight = ctx.createLinearGradient(512, 0, 404, 0);
  aoRight.addColorStop(0, 'rgba(0, 0, 0, 0.62)');
  aoRight.addColorStop(0.32, 'rgba(255, 107, 53, 0.15)');
  aoRight.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = aoRight;
  ctx.fillRect(404, 0, 108, 512);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Ultra-subtle diagonal brushed glass sheen for the front window plane —
 * creates unmistakable foreground glass plane vs recessed interior depth on 2D screens.
 */
export function createFrontGlassSheenTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  // Faint diagonal studio reflection across upper-left glass corner
  ctx.save();
  ctx.translate(w * 0.28, h * 0.25);
  ctx.rotate(-0.52);
  const g1 = ctx.createLinearGradient(-160, 0, 160, 0);
  g1.addColorStop(0, 'rgba(255, 240, 246, 0)');
  g1.addColorStop(0.42, 'rgba(255, 240, 246, 0.055)');
  g1.addColorStop(0.5, 'rgba(255, 255, 255, 0.095)');
  g1.addColorStop(0.58, 'rgba(255, 240, 246, 0.045)');
  g1.addColorStop(1, 'rgba(255, 240, 246, 0)');
  ctx.fillStyle = g1;
  ctx.fillRect(-160, -420, 320, 840);

  // Thin secondary edge reflection streak
  const g2 = ctx.createLinearGradient(180, 0, 225, 0);
  g2.addColorStop(0, 'rgba(255, 240, 246, 0)');
  g2.addColorStop(0.5, 'rgba(255, 245, 250, 0.06)');
  g2.addColorStop(1, 'rgba(255, 240, 246, 0)');
  ctx.fillStyle = g2;
  ctx.fillRect(180, -420, 45, 840);
  ctx.restore();

  // Crisp subtle edge vignette right along glass perimeter
  const edge = 36;
  const topE = ctx.createLinearGradient(0, 0, 0, edge);
  topE.addColorStop(0, 'rgba(0,0,0,0.22)');
  topE.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = topE;
  ctx.fillRect(0, 0, w, edge);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Receding matte side-wall texture with steep front-to-back luminance falloff
 * and strong perspective guide lines pointing directly toward the deep rear vanishing point.
 */
export function createSideWallDepthTexture(flipU = false): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Steep front-to-back depth gradient (noticeably brighter near front glass, deep shadow at back wall!)
  const depthGrad = ctx.createLinearGradient(flipU ? 512 : 0, 0, flipU ? 0 : 512, 0);
  depthGrad.addColorStop(0, '#07040b');
  depthGrad.addColorStop(0.35, '#130b1a');
  depthGrad.addColorStop(0.72, '#22142d');
  depthGrad.addColorStop(1, '#311d3f');
  ctx.fillStyle = depthGrad;
  ctx.fillRect(0, 0, 512, 512);

  // Perspective-guiding horizontal architectural channels
  for (let i = 1; i <= 7; i++) {
    const y = Math.round((i / 8) * 512);
    ctx.strokeStyle = 'rgba(3, 1, 6, 0.78)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 165, 195, 0.16)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, y + 3);
    ctx.lineTo(512, y + 3);
    ctx.stroke();
  }

  // Vertical bay columns stepping deeper into Z
  for (const x of [128, 256, 384]) {
    ctx.strokeStyle = 'rgba(3, 1, 6, 0.72)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 512);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 145, 180, 0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + 2, 0);
    ctx.lineTo(x + 2, 512);
    ctx.stroke();
  }

  const aoTop = ctx.createLinearGradient(0, 0, 0, 96);
  aoTop.addColorStop(0, 'rgba(0, 0, 0, 0.78)');
  aoTop.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = aoTop;
  ctx.fillRect(0, 0, 512, 96);

  const aoBot = ctx.createLinearGradient(0, 512, 0, 386);
  aoBot.addColorStop(0, 'rgba(0, 0, 0, 0.90)');
  aoBot.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = aoBot;
  ctx.fillRect(0, 386, 512, 126);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Matte architectural lower cabinet pedestal fascia texture for Holobox
 * (official Myntra logo PNG is mounted cleanly above this surface in cabinet.ts).
 */
export function createMyntraFasciaTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#1c1124');
  bg.addColorStop(0.28, '#140c1a');
  bg.addColorStop(1, '#0b0610');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const sheen = ctx.createRadialGradient(w * 0.5, 68, 16, w * 0.5, 68, 360);
  sheen.addColorStop(0, 'rgba(255, 63, 108, 0.16)');
  sheen.addColorStop(0.5, 'rgba(255, 107, 53, 0.06)');
  sheen.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, w, h);

  // Iconic Myntra multi-tone signature gradient trim bar flush under glass sill
  const bar = ctx.createLinearGradient(0, 0, w, 0);
  bar.addColorStop(0, '#FF3F6C');
  bar.addColorStop(0.32, '#FF6B35');
  bar.addColorStop(0.55, '#FDB813');
  bar.addColorStop(0.78, '#FF3F6C');
  bar.addColorStop(1, '#E11D74');
  ctx.fillStyle = bar;
  ctx.fillRect(0, 0, w, 12);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.fillRect(0, 14, w, 2);

  // Subtle matte architectural diagonal weave
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.02)';
  ctx.lineWidth = 2;
  for (let x = -h; x < w + h; x += 28) {
    ctx.beginPath();
    ctx.moveTo(x, 16);
    ctx.lineTo(x + 120, h);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Grounded matte-satin architectural floor texture.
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
    rad.addColorStop(0, '#221326');
    rad.addColorStop(0.55, '#130b17');
    rad.addColorStop(0.88, '#08050b');
    rad.addColorStop(1, '#020103');
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, size, size);

    for (const r of [68, 128, 186, 232]) {
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.62)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 92, 138, 0.14)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(cx, cy, r + 2, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else {
    const grad = ctx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0, '#0b0610');
    grad.addColorStop(0.55, '#160d1e');
    grad.addColorStop(1, '#20122a');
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
    ctx.strokeStyle = 'rgba(255, 128, 162, 0.08)';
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
 * Subtle curved-cylinder optical rim sheen texture for Holotube.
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
    { u: 0.23, width: 20, alpha: 0.16 },
    { u: 0.26, width: 6, alpha: 0.3 },
    { u: 0.74, width: 6, alpha: 0.3 },
    { u: 0.77, width: 20, alpha: 0.16 },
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
