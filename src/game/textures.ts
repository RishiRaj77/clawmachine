import * as THREE from 'three';
import type { DisplayMode } from './types';

/**
 * Generates a custom HDR-style procedural studio + neon IBL environment map
 * calibrated per display hardware:
 * - holobox: architectural recessed cabinet reflections (overhead softbox + cyan edge strips)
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
  envScene.background = new THREE.Color(isTube ? 0x010204 : 0x040a10);

  const roomGeo = new THREE.BoxGeometry(14, 14, 14);
  const roomMat = new THREE.MeshBasicMaterial({
    color: isTube ? 0x020408 : 0x07101a,
    side: THREE.BackSide,
  });
  envScene.add(new THREE.Mesh(roomGeo, roomMat));

  // Crisp overhead studio softbox (gives razor-sharp glossy highlights on sphere tops & chrome)
  const topPanelMat = new THREE.MeshBasicMaterial({
    color: isTube ? new THREE.Color(5.2, 5.5, 6.0) : new THREE.Color(4.4, 4.7, 5.0),
  });
  const topMain = new THREE.Mesh(new THREE.PlaneGeometry(isTube ? 4.8 : 5.4, isTube ? 4.8 : 4.0), topPanelMat);
  topMain.position.set(0, 6.8, 0.4);
  topMain.rotation.x = Math.PI / 2;
  envScene.add(topMain);

  // Sculptural upper-front key reflection card
  const frontKeyMat = new THREE.MeshBasicMaterial({
    color: isTube ? new THREE.Color(2.6, 2.9, 3.3) : new THREE.Color(2.1, 2.4, 2.7),
  });
  const frontKey = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 2.8), frontKeyMat);
  frontKey.position.set(2.4, 3.4, 6.5);
  frontKey.lookAt(0, 0, 0);
  envScene.add(frontKey);

  // Vertical edge rim strips (stronger dual rim separation on Holotube for floating 3D pop)
  const cyanStripMat = new THREE.MeshBasicMaterial({
    color: isTube ? new THREE.Color(1.4, 5.2, 6.2) : new THREE.Color(0.55, 4.2, 5.0),
  });
  const stripGeo = new THREE.PlaneGeometry(isTube ? 0.55 : 0.38, 11.0);
  const stripCoords: [number, number, number, number][] = [
    [-6.2, 0, 4.2, Math.PI * 0.35],
    [6.2, 0, 4.2, -Math.PI * 0.35],
    [-6.2, 0, -4.2, Math.PI * 0.65],
    [6.2, 0, -4.2, -Math.PI * 0.65],
  ];
  for (const [x, y, z, ry] of stripCoords) {
    const strip = new THREE.Mesh(stripGeo, cyanStripMat);
    strip.position.set(x, y, z);
    strip.rotation.y = ry;
    envScene.add(strip);
  }

  // Subtle floor bounce so chrome undersides retain metallic definition without washing out dark shadows
  const bounceMat = new THREE.MeshBasicMaterial({
    color: isTube ? new THREE.Color(0.22, 0.45, 0.62) : new THREE.Color(0.24, 0.52, 0.65),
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
  cyanStripMat.dispose();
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

  // Crisp glossy white equatorial band
  const bandHalf = 15;
  const midY = h / 2;
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, midY - bandHalf, w, bandHalf * 2);

  ctx.fillStyle = 'rgba(0,0,0,0.14)';
  ctx.fillRect(0, midY - bandHalf, w, 2);
  ctx.fillRect(0, midY + bandHalf - 2, w, 2);

  // Equator seam groove
  ctx.fillStyle = 'rgba(15, 23, 42, 0.48)';
  ctx.fillRect(0, midY - 2, w, 4);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.fillRect(0, midY + 2, w, 2);

  // Vent holes near top pole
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
 * Deep recessed Holobox back-wall texture with realistic corner ambient occlusion,
 * recessed architectural bay seams, and subtle vertical edge illumination so the
 * rear plane visually recedes behind the claw & capsule pile.
 */
export function createCabinetWallTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Deep architectural slate base (darker than foreground so mid-ground claw & balls pop!)
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#132431');
  grad.addColorStop(0.45, '#0e1b26');
  grad.addColorStop(1, '#070e15');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle radial overhead spotlight falloff on upper center of back wall
  const spot = ctx.createRadialGradient(256, 130, 18, 256, 195, 290);
  spot.addColorStop(0, 'rgba(130, 225, 255, 0.14)');
  spot.addColorStop(0.55, 'rgba(30, 135, 175, 0.05)');
  spot.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = spot;
  ctx.fillRect(0, 0, 512, 512);

  // Architectural vertical + horizontal recessed panel grid
  ctx.strokeStyle = 'rgba(2, 6, 10, 0.62)';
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

  // Micro specular bevels next to grooves
  ctx.strokeStyle = 'rgba(140, 220, 245, 0.08)';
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

  // Baked perimeter corner ambient occlusion (instant 3D box depth cue!)
  const aoTop = ctx.createLinearGradient(0, 0, 0, 92);
  aoTop.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  aoTop.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = aoTop;
  ctx.fillRect(0, 0, 512, 92);

  const aoBot = ctx.createLinearGradient(0, 512, 0, 390);
  aoBot.addColorStop(0, 'rgba(0, 0, 0, 0.85)');
  aoBot.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = aoBot;
  ctx.fillRect(0, 390, 512, 122);

  const aoLeft = ctx.createLinearGradient(0, 0, 96, 0);
  aoLeft.addColorStop(0, 'rgba(0, 0, 0, 0.65)');
  aoLeft.addColorStop(0.35, 'rgba(0, 210, 245, 0.14)');
  aoLeft.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = aoLeft;
  ctx.fillRect(0, 0, 96, 512);

  const aoRight = ctx.createLinearGradient(512, 0, 416, 0);
  aoRight.addColorStop(0, 'rgba(0, 0, 0, 0.65)');
  aoRight.addColorStop(0.35, 'rgba(0, 210, 245, 0.14)');
  aoRight.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = aoRight;
  ctx.fillRect(416, 0, 96, 512);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Receding side-wall texture with front-to-back depth gradient & perspective guide ribs
 * so the Holobox reads as a real physical 3D cavity receding behind the display glass.
 */
export function createSideWallDepthTexture(flipU = false): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Front-to-back luminance falloff (brighter at glass entrance, deeper at rear corner)
  const depthGrad = ctx.createLinearGradient(flipU ? 512 : 0, 0, flipU ? 0 : 512, 0);
  depthGrad.addColorStop(0, '#070f16');
  depthGrad.addColorStop(0.55, '#11212e');
  depthGrad.addColorStop(1, '#182f40');
  ctx.fillStyle = depthGrad;
  ctx.fillRect(0, 0, 512, 512);

  // Horizontal perspective-guiding architectural grooves pointing straight to vanishing point
  for (let i = 1; i <= 7; i++) {
    const y = Math.round((i / 8) * 512);
    ctx.strokeStyle = 'rgba(2, 6, 10, 0.65)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(130, 230, 255, 0.11)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, y + 2);
    ctx.lineTo(512, y + 2);
    ctx.stroke();
  }

  // Vertical bay dividers along Z depth
  for (const x of [170, 342]) {
    ctx.strokeStyle = 'rgba(2, 6, 10, 0.55)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 512);
    ctx.stroke();
  }

  // Strong top & bottom corner AO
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
 * Grounded architectural floor texture:
 * - holobox: receding architectural grid deck + perimeter AO
 * - holotube: radial brushed metallic circular pedestal with concentric depth grooves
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
    rad.addColorStop(0, '#182430');
    rad.addColorStop(0.55, '#0e161f');
    rad.addColorStop(0.88, '#070b10');
    rad.addColorStop(1, '#020406');
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, size, size);

    // Concentric machined depth rings
    for (const r of [68, 128, 186, 232]) {
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.6)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(130, 230, 255, 0.14)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(cx, cy, r + 2, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Subtle radial brushed lines
    ctx.strokeStyle = 'rgba(180, 235, 255, 0.04)';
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
    grad.addColorStop(0, '#070e15');
    grad.addColorStop(0.55, '#101d28');
    grad.addColorStop(1, '#162736');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Subtle receding deck seams
    ctx.strokeStyle = 'rgba(2, 6, 10, 0.65)';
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
    ctx.strokeStyle = 'rgba(130, 225, 250, 0.08)';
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

    // Perimeter contact AO along all 4 walls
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
 * Subtle curved-cylinder specular glass sheen texture for Holotube:
 * completely clear across center, crisp slim optical rim streaks on curved tangents.
 */
export function createTubeGlassTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  // CylinderGeometry U wraps 0..1 around Y; tangents facing front camera sit at u≈0.25 and u≈0.75
  const streaks = [
    { u: 0.23, width: 22, alpha: 0.24 },
    { u: 0.26, width: 7, alpha: 0.42 },
    { u: 0.74, width: 7, alpha: 0.42 },
    { u: 0.77, width: 22, alpha: 0.24 },
  ];
  for (const s of streaks) {
    const cx = s.u * w;
    const g = ctx.createLinearGradient(cx - s.width, 0, cx + s.width, 0);
    g.addColorStop(0, 'rgba(180, 244, 255, 0)');
    g.addColorStop(0.5, `rgba(210, 248, 255, ${s.alpha})`);
    g.addColorStop(1, 'rgba(180, 244, 255, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(cx - s.width, 0, s.width * 2, h);
  }

  // Soft vertical fade near top & bottom rings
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
 * Crisp downward target reticle projected beneath claw for exact 3D depth alignment.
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
  grad.addColorStop(0, 'rgba(34, 243, 255, 0.42)');
  grad.addColorStop(0.45, 'rgba(34, 243, 255, 0.14)');
  grad.addColorStop(0.75, 'rgba(34, 243, 255, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(140, 250, 255, 0.82)';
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
