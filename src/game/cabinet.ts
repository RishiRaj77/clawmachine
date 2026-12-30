import * as THREE from 'three';
import { CABINET } from './constants';
import {
  createBrushedMetalTexture,
  createCabinetWallTexture,
  createTargetReticleTexture,
} from './textures';

export interface CabinetRig {
  group: THREE.Group;
  gantryBridge: THREE.Group;
  gantryTrolley: THREE.Group;
  targetReticle: THREE.Mesh;
  chuteGlowMat: THREE.MeshStandardMaterial;
  neonPillarsMat: THREE.MeshStandardMaterial;
  dustPoints: THREE.Points;
  updateGantry: (clawX: number, clawZ: number) => void;
  updateAtmosphere: (elapsed: number, phaseHighlight: number) => void;
  dispose: () => void;
}

export function buildCabinet(): CabinetRig {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const wallTex = createCabinetWallTexture();
  const brushedTex = createBrushedMetalTexture();
  const reticleTex = createTargetReticleTexture();
  disposables.push(wallTex, brushedTex, reticleTex);

  const w = CABINET.maxX - CABINET.minX;
  const d = CABINET.maxZ - CABINET.minZ;
  const h = CABINET.ceilingY - CABINET.floorY;

  const wallMat = new THREE.MeshStandardMaterial({
    map: wallTex,
    roughness: 0.74,
    metalness: 0.16,
  });
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x0e1824,
    roughness: 0.28,
    metalness: 0.85,
    roughnessMap: brushedTex,
  });
  const chromeRailMat = new THREE.MeshStandardMaterial({
    color: 0xdbe6f0,
    roughness: 0.16,
    metalness: 0.94,
    roughnessMap: brushedTex,
  });
  const neonPillarsMat = new THREE.MeshStandardMaterial({
    color: 0x67f5ff,
    emissive: new THREE.Color(0x00e5ff),
    emissiveIntensity: 1.55,
    roughness: 0.18,
    metalness: 0.02,
  });
  const neonHaloMat = new THREE.MeshBasicMaterial({
    color: 0x00e8ff,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const chuteGlowMat = new THREE.MeshStandardMaterial({
    color: 0x5eeeff,
    emissive: new THREE.Color(0x00dcff),
    emissiveIntensity: 1.45,
    roughness: 0.2,
  });
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0x102230,
    roughness: 0.36,
    metalness: 0.45,
  });
  const acrylicMat = new THREE.MeshPhysicalMaterial({
    color: 0xc8f6ff,
    roughness: 0.08,
    metalness: 0.0,
    transmission: 0.72,
    transparent: true,
    opacity: 0.42,
    ior: 1.49,
    thickness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    depthWrite: false,
  });
  const frontGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xdff8ff,
    roughness: 0.06,
    metalness: 0.05,
    transparent: true,
    opacity: 0.07,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    depthWrite: false,
  });
  disposables.push(
    wallMat,
    frameMat,
    chromeRailMat,
    neonPillarsMat,
    neonHaloMat,
    chuteGlowMat,
    floorMat,
    acrylicMat,
    frontGlassMat,
  );

  // Back wall
  const backGeo = new THREE.BoxGeometry(w + 0.24, h + 0.5, 0.14);
  const backWall = new THREE.Mesh(backGeo, wallMat);
  backWall.position.set(0, h * 0.5, CABINET.minZ - 0.07);
  backWall.receiveShadow = true;
  group.add(backWall);

  // Left interior metallic wall & transparent right tempered glass wall (for clear Side View!)
  const sideGeo = new THREE.BoxGeometry(0.14, h + 0.5, d + 0.24);
  const leftWall = new THREE.Mesh(sideGeo, wallMat);
  leftWall.position.set(CABINET.minX - 0.07, h * 0.5, 0);
  leftWall.receiveShadow = true;
  group.add(leftWall);

  const rightGlassGeo = new THREE.PlaneGeometry(d, h);
  rightGlassGeo.rotateY(-Math.PI / 2);
  const rightGlass = new THREE.Mesh(rightGlassGeo, frontGlassMat);
  rightGlass.position.set(CABINET.maxX + 0.02, h * 0.5, 0);
  group.add(rightGlass);

  // Lower right sill rail matching front sill
  const rightSillGeo = new THREE.BoxGeometry(0.18, 0.28, d + 0.36);
  const rightSill = new THREE.Mesh(rightSillGeo, frameMat);
  rightSill.position.set(CABINET.maxX + 0.09, CABINET.floorY - 0.06, 0);
  group.add(rightSill);
  disposables.push(rightGlassGeo, rightSillGeo);

  // Ceiling housing plate
  const ceilGeo = new THREE.BoxGeometry(w + 0.36, 0.24, d + 0.36);
  const ceiling = new THREE.Mesh(ceilGeo, frameMat);
  ceiling.position.set(0, CABINET.ceilingY + 0.12, 0);
  group.add(ceiling);

  // Overhead illuminated softbox diffuser strip on ceiling
  const softboxGeo = new THREE.PlaneGeometry(w * 0.72, d * 0.58);
  const softboxMat = new THREE.MeshBasicMaterial({ color: 0xe6fbff });
  const softbox = new THREE.Mesh(softboxGeo, softboxMat);
  softbox.position.set(0.15, CABINET.ceilingY - 0.005, 0);
  softbox.rotation.x = Math.PI / 2;
  group.add(softbox);
  disposables.push(backGeo, sideGeo, ceilGeo, softboxGeo, softboxMat);

  // Pit floor (right side of chute divider: X from chuteWallX to maxX)
  const pitW = CABINET.maxX - CABINET.chuteWallX;
  const pitFloorGeo = new THREE.BoxGeometry(pitW + 0.06, 0.22, d + 0.12);
  const pitFloor = new THREE.Mesh(pitFloorGeo, floorMat);
  pitFloor.position.set(CABINET.chuteWallX + pitW * 0.5, CABINET.floorY - 0.11, 0);
  pitFloor.receiveShadow = true;
  group.add(pitFloor);
  disposables.push(pitFloorGeo);

  // Recessed dark drop chute box on left (X from minX to chuteWallX)
  const chuteW = CABINET.chuteWallX - CABINET.minX;
  const chuteDepthY = CABINET.floorY - CABINET.chuteBottomY;
  const chuteBottomGeo = new THREE.BoxGeometry(chuteW + 0.12, 0.14, d + 0.12);
  const chuteBottom = new THREE.Mesh(chuteBottomGeo, frameMat);
  chuteBottom.position.set(CABINET.minX + chuteW * 0.5, CABINET.chuteBottomY, 0);
  group.add(chuteBottom);

  const chuteSideGeo = new THREE.BoxGeometry(0.08, chuteDepthY, d + 0.1);
  const chuteInnerRight = new THREE.Mesh(chuteSideGeo, frameMat);
  chuteInnerRight.position.set(CABINET.chuteWallX, -chuteDepthY * 0.5, 0);
  group.add(chuteInnerRight);

  const chuteFrontWallGeo = new THREE.BoxGeometry(chuteW + 0.12, chuteDepthY, 0.1);
  const chuteFrontLower = new THREE.Mesh(chuteFrontWallGeo, frameMat);
  chuteFrontLower.position.set(CABINET.minX + chuteW * 0.5, -chuteDepthY * 0.5, CABINET.maxZ);
  group.add(chuteFrontLower);

  // Glowing cyan LED perimeter ring at the mouth of the drop chute
  const chuteRimGeo = new THREE.BoxGeometry(chuteW - 0.04, 0.045, 0.045);
  const chuteRimFront = new THREE.Mesh(chuteRimGeo, chuteGlowMat);
  chuteRimFront.position.set(CABINET.minX + chuteW * 0.5, CABINET.floorY + 0.02, CABINET.maxZ - 0.08);
  group.add(chuteRimFront);
  const chuteRimBack = new THREE.Mesh(chuteRimGeo, chuteGlowMat);
  chuteRimBack.position.set(CABINET.minX + chuteW * 0.5, CABINET.floorY + 0.02, CABINET.minZ + 0.08);
  group.add(chuteRimBack);
  disposables.push(chuteBottomGeo, chuteSideGeo, chuteFrontWallGeo, chuteRimGeo);

  // Front lower cabinet sill (keeps capsules inside while leaving full view)
  const frontSillGeo = new THREE.BoxGeometry(w + 0.36, 0.28, 0.18);
  const frontSill = new THREE.Mesh(frontSillGeo, frameMat);
  frontSill.position.set(0, CABINET.floorY - 0.06, CABINET.maxZ + 0.09);
  group.add(frontSill);
  disposables.push(frontSillGeo);

  // Transparent Acrylic Chute Divider Wall (keeps capsules piled on the right!)
  const dividerGeo = new THREE.BoxGeometry(0.055, CABINET.chuteWallHeight, d - 0.04);
  const divider = new THREE.Mesh(dividerGeo, acrylicMat);
  divider.position.set(CABINET.chuteWallX, CABINET.chuteWallHeight * 0.5, 0);
  group.add(divider);

  // Brushed aluminum top & front trim bars on acrylic divider (makes partition edge readable!)
  const dividerTrimTopGeo = new THREE.BoxGeometry(0.078, 0.045, d);
  const dividerTrimTop = new THREE.Mesh(dividerTrimTopGeo, chromeRailMat);
  dividerTrimTop.position.set(CABINET.chuteWallX, CABINET.chuteWallHeight + 0.02, 0);
  group.add(dividerTrimTop);

  const dividerGlowGeo = new THREE.BoxGeometry(0.025, CABINET.chuteWallHeight, 0.03);
  const dividerGlowFront = new THREE.Mesh(dividerGlowGeo, chuteGlowMat);
  dividerGlowFront.position.set(CABINET.chuteWallX, CABINET.chuteWallHeight * 0.5, CABINET.maxZ - 0.03);
  group.add(dividerGlowFront);
  disposables.push(dividerGeo, dividerTrimTopGeo, dividerGlowGeo);

  // 4 Vertical Corner Cabinet Pillars + Iconic Vertical Cyan Neon LED Light Strips + Soft Halo
  const pillarGeo = new THREE.BoxGeometry(0.15, h + 0.45, 0.15);
  const ledTubeGeo = new THREE.CylinderGeometry(0.03, 0.03, h - 0.12, 12);
  const ledHaloGeo = new THREE.CylinderGeometry(0.088, 0.088, h - 0.1, 14);
  const corners: [number, number, number, number][] = [
    [CABINET.minX - 0.02, CABINET.maxZ + 0.04, 0.07, -0.06],
    [CABINET.maxX + 0.02, CABINET.maxZ + 0.04, -0.07, -0.06],
    [CABINET.minX - 0.02, CABINET.minZ - 0.04, 0.07, 0.07],
    [CABINET.maxX + 0.02, CABINET.minZ - 0.04, -0.07, 0.07],
  ];
  for (const [cx, cz, ox, oz] of corners) {
    const pillar = new THREE.Mesh(pillarGeo, frameMat);
    pillar.position.set(cx, h * 0.5, cz);
    group.add(pillar);

    const led = new THREE.Mesh(ledTubeGeo, neonPillarsMat);
    led.position.set(cx + ox, h * 0.5, cz + oz);
    group.add(led);

    const halo = new THREE.Mesh(ledHaloGeo, neonHaloMat);
    halo.position.set(cx + ox, h * 0.5, cz + oz);
    group.add(halo);
  }
  disposables.push(pillarGeo, ledTubeGeo, ledHaloGeo);

  // Top marquee bezel bar
  const topBezelGeo = new THREE.BoxGeometry(w + 0.42, 0.24, 0.24);
  const topBezel = new THREE.Mesh(topBezelGeo, frameMat);
  topBezel.position.set(0, CABINET.ceilingY + 0.1, CABINET.maxZ + 0.06);
  group.add(topBezel);

  // Subtle front glass sheen pane
  const glassGeo = new THREE.PlaneGeometry(w, h);
  const frontGlass = new THREE.Mesh(glassGeo, frontGlassMat);
  frontGlass.position.set(0, h * 0.5, CABINET.maxZ + 0.02);
  group.add(frontGlass);
  disposables.push(topBezelGeo, glassGeo);

  // Overhead Motorized X-Z Gantry Rail System
  const railZGeo = new THREE.CylinderGeometry(0.032, 0.032, d - 0.12, 12);
  railZGeo.rotateX(Math.PI / 2);
  for (const rx of [CABINET.minX + 0.12, CABINET.maxX - 0.12]) {
    const rail = new THREE.Mesh(railZGeo, chromeRailMat);
    rail.position.set(rx, CABINET.gantryY + 0.09, 0);
    group.add(rail);
  }

  // Moving gantry bridge (translates along Z)
  const gantryBridge = new THREE.Group();
  gantryBridge.position.set(0, CABINET.gantryY + 0.05, CABINET.homeZ);

  const bridgeBeamGeo = new THREE.BoxGeometry(w - 0.2, 0.07, 0.11);
  const bridgeBeam = new THREE.Mesh(bridgeBeamGeo, frameMat);
  gantryBridge.add(bridgeBeam);

  const bridgeRodGeo = new THREE.CylinderGeometry(0.024, 0.024, w - 0.24, 12);
  bridgeRodGeo.rotateZ(Math.PI / 2);
  const bridgeRodF = new THREE.Mesh(bridgeRodGeo, chromeRailMat);
  bridgeRodF.position.set(0, -0.02, 0.065);
  gantryBridge.add(bridgeRodF);
  const bridgeRodB = new THREE.Mesh(bridgeRodGeo, chromeRailMat);
  bridgeRodB.position.set(0, -0.02, -0.065);
  gantryBridge.add(bridgeRodB);

  // Trolley carriage (translates along X inside bridge)
  const gantryTrolley = new THREE.Group();
  gantryTrolley.position.set(CABINET.homeX, -0.04, 0);

  const trolleyBodyGeo = new THREE.BoxGeometry(0.32, 0.14, 0.28);
  const trolleyBody = new THREE.Mesh(trolleyBodyGeo, frameMat);
  gantryTrolley.add(trolleyBody);

  const spoolGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.16, 16);
  spoolGeo.rotateX(Math.PI / 2);
  const spool = new THREE.Mesh(spoolGeo, chromeRailMat);
  spool.position.set(0, -0.04, 0);
  gantryTrolley.add(spool);

  gantryBridge.add(gantryTrolley);
  group.add(gantryBridge);
  disposables.push(railZGeo, bridgeBeamGeo, bridgeRodGeo, trolleyBodyGeo, spoolGeo);

  // Soft downward target reticle projected beneath claw for crisp 3D depth reading
  const reticleGeo = new THREE.PlaneGeometry(0.62, 0.62);
  reticleGeo.rotateX(-Math.PI / 2);
  const reticleMat = new THREE.MeshBasicMaterial({
    map: reticleTex,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const targetReticle = new THREE.Mesh(reticleGeo, reticleMat);
  targetReticle.position.set(CABINET.homeX, 1.05, CABINET.homeZ);
  group.add(targetReticle);
  disposables.push(reticleGeo, reticleMat);

  // Subtle floating dust motes catching the cyan cabinet lighting
  const moteCount = 65;
  const motePos = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    motePos[i * 3] = CABINET.minX + 0.2 + Math.random() * (w - 0.4);
    motePos[i * 3 + 1] = 0.6 + Math.random() * (h - 1.0);
    motePos[i * 3 + 2] = CABINET.minZ + 0.2 + Math.random() * (d - 0.4);
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const moteMat = new THREE.PointsMaterial({
    color: 0x9ef8ff,
    size: 0.028,
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const dustPoints = new THREE.Points(moteGeo, moteMat);
  group.add(dustPoints);
  disposables.push(moteGeo, moteMat);

  return {
    group,
    gantryBridge,
    gantryTrolley,
    targetReticle,
    chuteGlowMat,
    neonPillarsMat,
    dustPoints,
    updateGantry(clawX: number, clawZ: number) {
      gantryBridge.position.z = clawZ;
      gantryTrolley.position.x = clawX;
    },
    updateAtmosphere(elapsed: number, phaseHighlight: number) {
      // Gentle living neon breathe (keeps rich saturated cyan without washing out to white)
      neonPillarsMat.emissiveIntensity = 1.48 + Math.sin(elapsed * 2.1) * 0.12 + phaseHighlight * 0.38;
      neonHaloMat.opacity = 0.22 + Math.sin(elapsed * 2.1) * 0.03 + phaseHighlight * 0.1;
      chuteGlowMat.emissiveIntensity = 1.35 + Math.sin(elapsed * 3.4) * 0.18 + phaseHighlight * 0.5;

      // Drift ambient dust motes slowly upward
      const attr = moteGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < moteCount; i++) {
        let y = attr.getY(i) + 0.0022;
        if (y > CABINET.ceilingY - 0.3) y = 0.65;
        attr.setY(i, y);
        attr.setX(i, attr.getX(i) + Math.sin(elapsed * 0.6 + i) * 0.0005);
      }
      attr.needsUpdate = true;
    },
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };
}
