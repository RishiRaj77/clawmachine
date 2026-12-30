import * as THREE from 'three';

/**
 * Generates a custom HDR-style procedural studio + cyan neon cabinet IBL texture
 * so chrome claw prongs and clearcoat capsules catch authentic overhead softboxes
 * and vertical cyan LED reflections.
 */
export function createCabinetEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x061018);

  // Dark room enclosure
  const roomGeo = new THREE.BoxGeometry(14, 14, 14);
  const roomMat = new THREE.MeshBasicMaterial({ color: 0x0a1622, side: THREE.BackSide });
  envScene.add(new THREE.Mesh(roomGeo, roomMat));

  // Overhead studio softbox panels (warm-neutral white specular highlights)
  const topPanelMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(4.2, 4.5, 4.8) });
  const topMain = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 4.2), topPanelMat);
  topMain.position.set(0, 6.8, 0.5);
  topMain.rotation.x = Math.PI / 2;
  envScene.add(topMain);

  const frontKeyMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.6, 2.9) });
  const frontKey = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 3.0), frontKeyMat);
  frontKey.position.set(2.2, 3.2, 6.6);
  frontKey.lookAt(0, 0, 0);
  envScene.add(frontKey);

  // Vertical neon cyan LED strip reflections (left, right, and rear corners)
  const cyanStripMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 4.8, 5.6) });
  const stripGeo = new THREE.PlaneGeometry(0.42, 11.0);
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

  // Soft floor bounce so undersides of chrome prongs aren't crushed black
  const bounceMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.35, 0.72, 0.85) });
  const bounce = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), bounceMat);
  bounce.position.set(0, -6.5, 0);
  bounce.rotation.x = -Math.PI / 2;
  envScene.add(bounce);

  const envRT = pmrem.fromScene(envScene, 0.035);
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
 * Brushed metal roughness/bump texture for realistic machined aluminum & steel surfaces.
 */
export function createBrushedMetalTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y++) {
    const shade = 112 + Math.floor((Math.sin(y * 0.9) * 0.5 + Math.random()) * 32);
    ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
    ctx.fillRect(0, y, 256, 1);
  }
  for (let i = 0; i < 420; i++) {
    const y = Math.random() * 256;
    const x = Math.random() * 256;
    const len = 30 + Math.random() * 110;
    const v = 90 + Math.floor(Math.random() * 85);
    ctx.fillStyle = `rgba(${v},${v},${v},0.35)`;
    ctx.fillRect(x, y, len, 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

/**
 * Creates the iconic two-tone glossy gachapon capsule texture:
 * vibrant colored shell + crisp glossy white equatorial stripe + dark seam groove.
 */
export function createCapsuleTexture(baseColorHex: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const w = 512;
  const h = 256;

  // Albedo map (equirectangular UV: v=0.5 is equator)
  const albedo = document.createElement('canvas');
  albedo.width = w;
  albedo.height = h;
  const ctx = albedo.getContext('2d')!;

  const c = new THREE.Color(baseColorHex);
  const bright = c.clone().offsetHSL(0, 0.04, 0.08);
  const deep = c.clone().offsetHSL(0, 0.02, -0.07);

  // Subtle vertical gradient across capsule poles
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, `#${bright.getHexString()}`);
  grad.addColorStop(0.42, `#${c.getHexString()}`);
  grad.addColorStop(0.58, `#${deep.getHexString()}`);
  grad.addColorStop(1, `#${c.getHexString()}`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Crisp glossy white equatorial racing stripe (sleek proportion matching reference capsules)
  const bandHalf = 15;
  const midY = h / 2;
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, midY - bandHalf, w, bandHalf * 2);

  // Subtle inner tint border along stripe edges
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  ctx.fillRect(0, midY - bandHalf, w, 2);
  ctx.fillRect(0, midY + bandHalf - 2, w, 2);

  // Precision capsule equator split seam groove
  ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
  ctx.fillRect(0, midY - 2, w, 4);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.fillRect(0, midY + 2, w, 2);

  // Tiny authentic air vent dots near top pole
  ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
  ctx.beginPath();
  ctx.arc(w * 0.25, 26, 4.5, 0, Math.PI * 2);
  ctx.arc(w * 0.75, 26, 4.5, 0, Math.PI * 2);
  ctx.fill();

  const map = new THREE.CanvasTexture(albedo);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  // Bump map for seam lip
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 64;
  bumpCanvas.height = 256;
  const bctx = bumpCanvas.getContext('2d')!;
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 64, 256);
  bctx.fillStyle = '#252525';
  bctx.fillRect(0, midY - 3, 64, 6);
  bctx.fillStyle = '#b8b8b8';
  bctx.fillRect(0, midY - 6, 64, 3);
  bctx.fillRect(0, midY + 3, 64, 3);

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);

  return { map, bumpMap };
}

/**
 * Generates a subtle matte metallic cabinet wall panel texture with architectural seams.
 */
export function createCabinetWallTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#204558');
  grad.addColorStop(0.5, '#193748');
  grad.addColorStop(1, '#122634');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Authentic diffused vertical cyan neon edge-wash along left & right cabinet seams
  const leftGlow = ctx.createLinearGradient(0, 0, 140, 0);
  leftGlow.addColorStop(0, 'rgba(0, 232, 255, 0.34)');
  leftGlow.addColorStop(0.45, 'rgba(0, 210, 245, 0.1)');
  leftGlow.addColorStop(1, 'rgba(0, 210, 245, 0)');
  ctx.fillStyle = leftGlow;
  ctx.fillRect(0, 0, 140, 512);

  const rightGlow = ctx.createLinearGradient(512, 0, 372, 0);
  rightGlow.addColorStop(0, 'rgba(0, 232, 255, 0.34)');
  rightGlow.addColorStop(0.45, 'rgba(0, 210, 245, 0.1)');
  rightGlow.addColorStop(1, 'rgba(0, 210, 245, 0)');
  ctx.fillStyle = rightGlow;
  ctx.fillRect(372, 0, 140, 512);

  // Subtle metallic micro-grain
  for (let i = 0; i < 1600; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const alpha = Math.random() * 0.04;
    ctx.fillStyle = `rgba(200, 240, 255, ${alpha})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Architectural vertical panel seams
  ctx.strokeStyle = 'rgba(4, 12, 18, 0.45)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(170, 0);
  ctx.lineTo(170, 512);
  ctx.moveTo(342, 0);
  ctx.lineTo(342, 512);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(130, 220, 240, 0.08)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(172, 0);
  ctx.lineTo(172, 512);
  ctx.moveTo(344, 0);
  ctx.lineTo(344, 512);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Creates a crisp soft radial reticle texture for the subtle claw drop target light.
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

  ctx.strokeStyle = 'rgba(120, 248, 255, 0.72)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.34, 0, Math.PI * 2);
  ctx.stroke();

  // Crosshair ticks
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
