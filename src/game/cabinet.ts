import * as THREE from 'three';
import { CABINET } from './constants';
import type { DisplayMode } from './types';
import {
  createBrushedMetalTexture,
  createCabinetWallTexture,
  createContactShadowTexture,
  createFloorDepthTexture,
  createFrontGlassSheenTexture,
  createMyntraFasciaTexture,
  createSideWallDepthTexture,
  createTargetReticleTexture,
  createTubeGlassTexture,
  loadBrandLogoTexture,
} from './textures';

export interface CabinetRig {
  group: THREE.Group;
  gantryBridge: THREE.Group;
  gantryTrolley: THREE.Group;
  targetReticle: THREE.Mesh;
  clawShadow: THREE.Mesh;
  chuteGlowMat: THREE.MeshStandardMaterial;
  neonPillarsMat: THREE.MeshStandardMaterial;
  dustPoints: THREE.Points;
  setSideWallVisible: (visible: boolean) => void;
  updateGantry: (clawX: number, clawZ: number) => void;
  updateAtmosphere: (elapsed: number, phaseHighlight: number) => void;
  dispose: () => void;
}

/**
 * Builds the zero-lag, depth-calibrated Myntra-branded 3D enclosure for either:
 * - 'holobox': Deep recessed 1-point perspective architectural box with branded lower fascia (zero black gap!)
 * - 'holotube': Floating 360° cylindrical transparent chamber in pure #000000 optical void
 */
export function buildCabinet(mode: DisplayMode = 'holobox'): CabinetRig {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const isTube = mode === 'holotube';

  const brushedTex = createBrushedMetalTexture();
  const reticleTex = createTargetReticleTexture();
  const shadowTex = createContactShadowTexture();
  const floorTex = createFloorDepthTexture(mode);
  const officialLogoTex = loadBrandLogoTexture('/myntra-logo-white.webp');
  disposables.push(brushedTex, reticleTex, shadowTex, floorTex, officialLogoTex);

  const w = CABINET.maxX - CABINET.minX;
  const d = CABINET.maxZ - CABINET.minZ;
  const h = CABINET.ceilingY - CABINET.floorY;

  // Tactile matte-satin architectural metals (eliminates excessive wet mirror glare!)
  const frameMat = new THREE.MeshStandardMaterial({
    color: isTube ? 0x120b15 : 0x140c18,
    roughness: 0.58,
    metalness: 0.52,
    roughnessMap: brushedTex,
  });
  const chromeRailMat = new THREE.MeshStandardMaterial({
    color: 0xe2dce2,
    roughness: 0.36,
    metalness: 0.78,
    roughnessMap: brushedTex,
  });
  // Signature Myntra Hot Pink LED material (left pillar, tube halo rings)
  const neonPillarsMat = new THREE.MeshStandardMaterial({
    color: 0xff85a4,
    emissive: new THREE.Color(0xff3f6c),
    emissiveIntensity: isTube ? 1.8 : 1.65,
    roughness: 0.18,
    metalness: 0.04,
  });
  // Complementary Myntra Coral-Orange LED material (right front pillar for authentic dual-tone brand glow)
  const neonCoralMat = new THREE.MeshStandardMaterial({
    color: 0xffa680,
    emissive: new THREE.Color(0xff6b35),
    emissiveIntensity: 1.55,
    roughness: 0.18,
    metalness: 0.04,
  });
  const rearNeonMat = new THREE.MeshStandardMaterial({
    color: 0xc8557c,
    emissive: new THREE.Color(0xb82452),
    emissiveIntensity: 0.85,
    roughness: 0.24,
    metalness: 0.04,
  });
  const neonHaloMat = new THREE.MeshBasicMaterial({
    color: 0xff3f6c,
    transparent: true,
    opacity: 0.18,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const neonCoralHaloMat = new THREE.MeshBasicMaterial({
    color: 0xff6b35,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const chuteGlowMat = new THREE.MeshStandardMaterial({
    color: 0xff8aa6,
    emissive: new THREE.Color(0xff3f6c),
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTex,
    roughness: isTube ? 0.56 : 0.62,
    metalness: isTube ? 0.28 : 0.22,
  });
  // Single-pass satin frosted acrylic (zero mirror clearcoat glare & zero transmission double-pass!)
  const acrylicMat = new THREE.MeshStandardMaterial({
    color: 0xffd6e4,
    roughness: 0.32,
    metalness: 0.04,
    transparent: true,
    opacity: 0.2,
    depthWrite: false,
  });
  disposables.push(
    frameMat,
    chromeRailMat,
    neonPillarsMat,
    neonCoralMat,
    rearNeonMat,
    neonHaloMat,
    neonCoralHaloMat,
    chuteGlowMat,
    floorMat,
    acrylicMat,
  );

  let rightWallGroup: THREE.Group | null = null;

  if (!isTube) {
    // =========================================================
    // HOLOBOX: Deep Recessed Myntra Editorial Architectural Chamber
    // =========================================================
    const backWallTex = createCabinetWallTexture();
    const leftSideTex = createSideWallDepthTexture(false);
    const rightSideTex = createSideWallDepthTexture(true);
    const fasciaTex = createMyntraFasciaTexture();
    const frontGlassTex = createFrontGlassSheenTexture();
    disposables.push(backWallTex, leftSideTex, rightSideTex, fasciaTex, frontGlassTex);

    const backWallMat = new THREE.MeshStandardMaterial({
      map: backWallTex,
      roughness: 0.9,
      metalness: 0.06,
    });
    const leftWallMat = new THREE.MeshStandardMaterial({
      map: leftSideTex,
      roughness: 0.84,
      metalness: 0.1,
    });
    const rightWallMat = new THREE.MeshStandardMaterial({
      map: rightSideTex,
      roughness: 0.84,
      metalness: 0.1,
    });
    const ribMat = new THREE.MeshStandardMaterial({
      color: 0x26162d,
      roughness: 0.56,
      metalness: 0.48,
    });
    const fasciaMat = new THREE.MeshStandardMaterial({
      map: fasciaTex,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: fasciaTex,
      emissiveIntensity: 0.4,
      roughness: 0.78,
      metalness: 0.06,
    });
    const backLogoMat = new THREE.MeshBasicMaterial({
      map: officialLogoTex,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });
    const fasciaLogoMat = new THREE.MeshBasicMaterial({
      map: officialLogoTex,
      transparent: true,
      depthWrite: false,
    });
    const frontGlassMat = new THREE.MeshBasicMaterial({
      map: frontGlassTex,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    disposables.push(
      backWallMat,
      leftWallMat,
      rightWallMat,
      ribMat,
      fasciaMat,
      backLogoMat,
      fasciaLogoMat,
      frontGlassMat,
    );

    // DEEPENED 1-point perspective rear architectural cavity (0.92m deeper behind pit for true 3D window depth!)
    const backDepthZ = CABINET.minZ - 0.92;
    const totalDepth = CABINET.maxZ + 0.14 - backDepthZ;
    const midDepthZ = (CABINET.maxZ + 0.14 + backDepthZ) * 0.5;

    const backGeo = new THREE.PlaneGeometry(w + 0.24, h + 0.4);
    const backWall = new THREE.Mesh(backGeo, backWallMat);
    backWall.position.set(0, h * 0.5, backDepthZ);
    backWall.receiveShadow = true;
    group.add(backWall);

    // Subtle official Myntra watermark decal centered deep on rear cavity wall
    const backLogoGeo = new THREE.PlaneGeometry(1.76, 0.55);
    const backLogo = new THREE.Mesh(backLogoGeo, backLogoMat);
    backLogo.position.set(0, 2.96, backDepthZ + 0.02);
    group.add(backLogo);

    // Physical recessed horizontal architectural slats on deep back wall
    const backRibGeo = new THREE.BoxGeometry(w - 0.04, 0.05, 0.09);
    for (const ry of [0.85, 1.82, 3.85]) {
      const rib = new THREE.Mesh(backRibGeo, ribMat);
      rib.position.set(0, ry, backDepthZ + 0.045);
      rib.receiveShadow = true;
      group.add(rib);
    }

    // Left receding architectural wall + deep perspective horizontal ribs & stepped vertical pilasters
    const sideWallGeo = new THREE.PlaneGeometry(totalDepth, h + 0.4);
    const leftWall = new THREE.Mesh(sideWallGeo, leftWallMat);
    leftWall.rotation.y = Math.PI / 2;
    leftWall.position.set(CABINET.minX - 0.02, h * 0.5, midDepthZ);
    leftWall.receiveShadow = true;
    group.add(leftWall);

    const sideRibGeo = new THREE.BoxGeometry(0.065, 0.045, totalDepth - 0.08);
    for (const ry of [0.85, 1.82, 2.84, 3.85]) {
      const lRib = new THREE.Mesh(sideRibGeo, ribMat);
      lRib.position.set(CABINET.minX + 0.018, ry, midDepthZ);
      group.add(lRib);
    }

    // Stepped vertical pilasters stepping back into Z depth (strong perspective scale cue!)
    const pilasterGeo = new THREE.BoxGeometry(0.075, h + 0.1, 0.09);
    const depthZSteps = [0.45, -0.45, -1.35];
    for (const pz of depthZSteps) {
      const lp = new THREE.Mesh(pilasterGeo, ribMat);
      lp.position.set(CABINET.minX + 0.02, h * 0.5, pz);
      group.add(lp);
    }

    // Subtle recessed glowing horizontal depth channel on left wall pointing straight to vanishing point
    const sideGlowGeo = new THREE.BoxGeometry(0.018, 0.022, totalDepth - 0.35);
    const leftDepthLine = new THREE.Mesh(sideGlowGeo, rearNeonMat);
    leftDepthLine.position.set(CABINET.minX + 0.03, 2.34, midDepthZ);
    group.add(leftDepthLine);

    // Symmetric Right receding architectural wall + ribs + stepped pilasters (auto-hidden ONLY in Side View!)
    rightWallGroup = new THREE.Group();
    const rightWall = new THREE.Mesh(sideWallGeo, rightWallMat);
    rightWall.rotation.y = -Math.PI / 2;
    rightWall.position.set(CABINET.maxX + 0.02, h * 0.5, midDepthZ);
    rightWall.receiveShadow = true;
    rightWallGroup.add(rightWall);

    for (const ry of [0.85, 1.82, 2.84, 3.85]) {
      const rRib = new THREE.Mesh(sideRibGeo, ribMat);
      rRib.position.set(CABINET.maxX - 0.018, ry, midDepthZ);
      rightWallGroup.add(rRib);
    }
    for (const pz of depthZSteps) {
      const rp = new THREE.Mesh(pilasterGeo, ribMat);
      rp.position.set(CABINET.maxX - 0.02, h * 0.5, pz);
      rightWallGroup.add(rp);
    }
    const rightDepthLine = new THREE.Mesh(sideGlowGeo, rearNeonMat);
    rightDepthLine.position.set(CABINET.maxX - 0.03, 2.34, midDepthZ);
    rightWallGroup.add(rightDepthLine);
    group.add(rightWallGroup);

    // Lower right sill rail
    const rightSillGeo = new THREE.BoxGeometry(0.18, 0.28, totalDepth);
    const rightSill = new THREE.Mesh(rightSillGeo, frameMat);
    rightSill.position.set(CABINET.maxX + 0.09, CABINET.floorY - 0.06, midDepthZ);
    group.add(rightSill);

    // Recessed architectural ceiling with 3 stepped light coffers & structural cross-beams receding in Z!
    const ceilGeo = new THREE.BoxGeometry(w + 0.36, 0.24, totalDepth + 0.2);
    const ceiling = new THREE.Mesh(ceilGeo, frameMat);
    ceiling.position.set(0, CABINET.ceilingY + 0.14, midDepthZ);
    group.add(ceiling);

    const ceilBeamGeo = new THREE.BoxGeometry(w + 0.04, 0.12, 0.12);
    for (const bz of [0.75, -0.35, -1.45]) {
      const beam = new THREE.Mesh(ceilBeamGeo, ribMat);
      beam.position.set(0, CABINET.ceilingY - 0.01, bz);
      group.add(beam);
    }

    const softboxGeo = new THREE.PlaneGeometry(w * 0.72, 0.68);
    const softboxMatFront = new THREE.MeshBasicMaterial({ color: 0xffeef4 });
    const softboxMatMid = new THREE.MeshBasicMaterial({ color: 0xdcc4d0 });
    const softboxMatRear = new THREE.MeshBasicMaterial({ color: 0xa68c9a });
    const bays: [number, THREE.MeshBasicMaterial][] = [
      [0.2, softboxMatFront],
      [-0.9, softboxMatMid],
      [-1.88, softboxMatRear],
    ];
    for (const [lz, lmat] of bays) {
      const bay = new THREE.Mesh(softboxGeo, lmat);
      bay.position.set(0, CABINET.ceilingY + 0.012, lz);
      bay.rotation.x = Math.PI / 2;
      group.add(bay);
    }

    // Deepened pit floor extending seamlessly back to recessed rear wall + grounded pit contact AO
    const pitW = CABINET.maxX - CABINET.chuteWallX;
    const pitFloorGeo = new THREE.BoxGeometry(pitW + 0.08, 0.22, totalDepth);
    const pitFloor = new THREE.Mesh(pitFloorGeo, floorMat);
    pitFloor.position.set(CABINET.chuteWallX + pitW * 0.5, CABINET.floorY - 0.11, midDepthZ);
    pitFloor.receiveShadow = true;
    group.add(pitFloor);

    const pitAoGeo = new THREE.PlaneGeometry(pitW - 0.12, d - 0.12);
    pitAoGeo.rotateX(-Math.PI / 2);
    const pitAoMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
    });
    const pitAo = new THREE.Mesh(pitAoGeo, pitAoMat);
    pitAo.position.set(CABINET.chuteWallX + pitW * 0.5, CABINET.floorY + 0.005, 0);
    group.add(pitAo);

    // Subtle foreground glass window sheen plane (creates unmistakable "behind glass" depth plane!)
    const frontGlassGeo = new THREE.PlaneGeometry(w, h);
    const frontGlass = new THREE.Mesh(frontGlassGeo, frontGlassMat);
    frontGlass.position.set(0, h * 0.5, CABINET.maxZ + 0.04);
    group.add(frontGlass);

    // Recessed drop chute well on left
    const chuteW = CABINET.chuteWallX - CABINET.minX;
    const chuteDepthY = CABINET.floorY - CABINET.chuteBottomY;
    const chuteBottomGeo = new THREE.BoxGeometry(chuteW + 0.12, 0.14, d + 0.2);
    const chuteBottom = new THREE.Mesh(chuteBottomGeo, frameMat);
    chuteBottom.position.set(CABINET.minX + chuteW * 0.5, CABINET.chuteBottomY, 0);
    group.add(chuteBottom);

    const chuteSideGeo = new THREE.BoxGeometry(0.08, chuteDepthY, d + 0.16);
    const chuteInnerRight = new THREE.Mesh(chuteSideGeo, frameMat);
    chuteInnerRight.position.set(CABINET.chuteWallX, -chuteDepthY * 0.5, 0);
    group.add(chuteInnerRight);

    const chuteFrontWallGeo = new THREE.BoxGeometry(chuteW + 0.12, chuteDepthY, 0.1);
    const chuteFrontLower = new THREE.Mesh(chuteFrontWallGeo, frameMat);
    chuteFrontLower.position.set(CABINET.minX + chuteW * 0.5, -chuteDepthY * 0.5, CABINET.maxZ);
    group.add(chuteFrontLower);

    // Chute mouth glowing Myntra Pink strips
    const chuteRimGeo = new THREE.BoxGeometry(chuteW - 0.06, 0.04, 0.04);
    const chuteRimFront = new THREE.Mesh(chuteRimGeo, chuteGlowMat);
    chuteRimFront.position.set(CABINET.minX + chuteW * 0.5, CABINET.floorY + 0.02, CABINET.maxZ - 0.08);
    group.add(chuteRimFront);
    const chuteRimBack = new THREE.Mesh(chuteRimGeo, chuteGlowMat);
    chuteRimBack.position.set(CABINET.minX + chuteW * 0.5, CABINET.floorY + 0.02, CABINET.minZ + 0.08);
    group.add(chuteRimBack);

    // FULL-DEPTH MYNTRA BRANDED LOWER CABINET PEDESTAL/FASCIA (completely eliminates bottom black gap!)
    const fasciaH = 1.65;
    const fasciaW = w + 0.46;
    const lowerBodyGeo = new THREE.BoxGeometry(fasciaW, fasciaH, 0.18);
    const lowerBody = new THREE.Mesh(lowerBodyGeo, frameMat);
    lowerBody.position.set(0, CABINET.floorY - fasciaH * 0.5 + 0.04, CABINET.maxZ + 0.08);
    group.add(lowerBody);

    const fasciaFaceGeo = new THREE.PlaneGeometry(fasciaW, fasciaH);
    const fasciaFace = new THREE.Mesh(fasciaFaceGeo, fasciaMat);
    fasciaFace.position.set(0, CABINET.floorY - fasciaH * 0.5 + 0.04, CABINET.maxZ + 0.174);
    group.add(fasciaFace);

    // Official Myntra logo mounted razor-sharp on the visible front lower fascia band
    const fasciaLogoGeo = new THREE.PlaneGeometry(1.18, 0.37);
    const fasciaLogo = new THREE.Mesh(fasciaLogoGeo, fasciaLogoMat);
    fasciaLogo.position.set(0, CABINET.floorY - 0.19, CABINET.maxZ + 0.184);
    group.add(fasciaLogo);

    // Top marquee bezel + crisp Myntra Pink hairline accent trim
    const topBezelGeo = new THREE.BoxGeometry(w + 0.44, 0.24, 0.24);
    const topBezel = new THREE.Mesh(topBezelGeo, frameMat);
    topBezel.position.set(0, CABINET.ceilingY + 0.1, CABINET.maxZ + 0.08);
    group.add(topBezel);

    const topTrimGeo = new THREE.BoxGeometry(w + 0.36, 0.028, 0.03);
    const topTrim = new THREE.Mesh(topTrimGeo, neonPillarsMat);
    topTrim.position.set(0, CABINET.ceilingY - 0.015, CABINET.maxZ + 0.18);
    group.add(topTrim);

    // 4 Corner Pillars + Dual-Tone Myntra Vertical LED Strips (front frame + deep recessed back corners!)
    const pillarGeo = new THREE.BoxGeometry(0.15, h + 0.45, 0.15);
    const ledTubeGeo = new THREE.CylinderGeometry(0.026, 0.026, h - 0.12, 10);
    const ledHaloGeo = new THREE.CylinderGeometry(0.078, 0.078, h - 0.1, 10);
    const corners: [number, number, number, number, boolean][] = [
      [CABINET.minX - 0.02, CABINET.maxZ + 0.04, 0.07, -0.06, true],
      [CABINET.maxX + 0.02, CABINET.maxZ + 0.04, -0.07, -0.06, true],
      [CABINET.minX - 0.02, backDepthZ + 0.06, 0.07, 0.06, false],
      [CABINET.maxX + 0.02, backDepthZ + 0.06, -0.07, 0.06, false],
    ];
    for (const [cx, cz, ox, oz, isFront] of corners) {
      const isRight = cx > 0;
      const targetParent = isFront && isRight && rightWallGroup ? rightWallGroup : group;
      const pillar = new THREE.Mesh(pillarGeo, frameMat);
      pillar.position.set(cx, h * 0.5, cz);
      targetParent.add(pillar);

      const tubeMat = !isFront ? rearNeonMat : isRight ? neonCoralMat : neonPillarsMat;
      const led = new THREE.Mesh(ledTubeGeo, tubeMat);
      led.position.set(cx + ox, h * 0.5, cz + oz);
      targetParent.add(led);

      if (isFront) {
        const halo = new THREE.Mesh(ledHaloGeo, isRight ? neonCoralHaloMat : neonHaloMat);
        halo.position.set(cx + ox, h * 0.5, cz + oz);
        targetParent.add(halo);
      }
    }

    // Transparent Rose-Clearcoat Acrylic Chute Divider
    const dividerGeo = new THREE.BoxGeometry(0.05, CABINET.chuteWallHeight, d - 0.04);
    const divider = new THREE.Mesh(dividerGeo, acrylicMat);
    divider.position.set(CABINET.chuteWallX, CABINET.chuteWallHeight * 0.5, 0);
    group.add(divider);

    const dividerTrimTopGeo = new THREE.BoxGeometry(0.074, 0.042, d);
    const dividerTrimTop = new THREE.Mesh(dividerTrimTopGeo, chromeRailMat);
    dividerTrimTop.position.set(CABINET.chuteWallX, CABINET.chuteWallHeight + 0.02, 0);
    group.add(dividerTrimTop);

    const dividerGlowGeo = new THREE.BoxGeometry(0.022, CABINET.chuteWallHeight, 0.028);
    const dividerGlowFront = new THREE.Mesh(dividerGlowGeo, chuteGlowMat);
    dividerGlowFront.position.set(CABINET.chuteWallX, CABINET.chuteWallHeight * 0.5, CABINET.maxZ - 0.03);
    group.add(dividerGlowFront);

    disposables.push(
      backGeo,
      backLogoGeo,
      backRibGeo,
      sideWallGeo,
      sideRibGeo,
      pilasterGeo,
      sideGlowGeo,
      rightSillGeo,
      ceilGeo,
      ceilBeamGeo,
      softboxGeo,
      softboxMatFront,
      softboxMatMid,
      softboxMatRear,
      pitFloorGeo,
      pitAoGeo,
      pitAoMat,
      frontGlassGeo,
      chuteBottomGeo,
      chuteSideGeo,
      chuteFrontWallGeo,
      chuteRimGeo,
      lowerBodyGeo,
      fasciaFaceGeo,
      fasciaLogoGeo,
      topBezelGeo,
      topTrimGeo,
      pillarGeo,
      ledTubeGeo,
      ledHaloGeo,
      dividerGeo,
      dividerTrimTopGeo,
      dividerGlowGeo,
    );
  } else {
    // =========================================================
    // HOLOTUBE: Floating 360° Myntra Cylindrical Chamber in Pure #000000 Void
    // =========================================================
    const tubeRadius = 2.08;
    const tubeGlassTex = createTubeGlassTexture();
    disposables.push(tubeGlassTex);

    // Circular stepped metallic pedestal base holding the ball pit
    const pedestalGeo = new THREE.CylinderGeometry(tubeRadius, tubeRadius + 0.14, 0.24, 48);
    const pedestal = new THREE.Mesh(pedestalGeo, floorMat);
    pedestal.position.set(0, CABINET.floorY - 0.12, 0);
    pedestal.receiveShadow = true;
    group.add(pedestal);

    // Dark lower chamfer base skirt
    const lowerBaseGeo = new THREE.CylinderGeometry(tubeRadius + 0.14, tubeRadius - 0.14, 0.34, 48);
    const lowerBase = new THREE.Mesh(lowerBaseGeo, frameMat);
    lowerBase.position.set(0, CABINET.floorY - 0.4, 0);
    group.add(lowerBase);

    // Crisp official Myntra logo centered cleanly on front circular pedestal skirt
    const badgeGeo = new THREE.PlaneGeometry(1.06, 0.33);
    const badgeMat = new THREE.MeshBasicMaterial({
      map: officialLogoTex,
      transparent: true,
      depthWrite: false,
    });
    const badge = new THREE.Mesh(badgeGeo, badgeMat);
    badge.position.set(0, CABINET.floorY - 0.14, tubeRadius + 0.18);
    badge.rotation.x = 0.16;
    group.add(badge);

    // Crisp circular Myntra Pink LED perimeter halo at pedestal rim
    const baseHaloGeo = new THREE.TorusGeometry(tubeRadius + 0.01, 0.024, 12, 64);
    baseHaloGeo.rotateX(Math.PI / 2);
    const baseHalo = new THREE.Mesh(baseHaloGeo, neonPillarsMat);
    baseHalo.position.set(0, CABINET.floorY + 0.01, 0);
    group.add(baseHalo);

    // Circular top crown housing ring + inner glowing Myntra Pink LED halo ring
    const crownOuterGeo = new THREE.TorusGeometry(tubeRadius, 0.085, 16, 64);
    crownOuterGeo.rotateX(Math.PI / 2);
    const crownOuter = new THREE.Mesh(crownOuterGeo, frameMat);
    crownOuter.position.set(0, CABINET.ceilingY + 0.04, 0);
    group.add(crownOuter);

    const crownInnerLedGeo = new THREE.TorusGeometry(tubeRadius - 0.09, 0.024, 12, 64);
    crownInnerLedGeo.rotateX(Math.PI / 2);
    const crownInnerLed = new THREE.Mesh(crownInnerLedGeo, neonPillarsMat);
    crownInnerLed.position.set(0, CABINET.ceilingY - 0.01, 0);
    group.add(crownInnerLed);

    // Recessed secondary upper tier halo ring (adds unmistakable stepped 3D ceiling depth!)
    const crownTier2Geo = new THREE.TorusGeometry(tubeRadius * 0.68, 0.016, 10, 48);
    crownTier2Geo.rotateX(Math.PI / 2);
    const crownTier2 = new THREE.Mesh(crownTier2Geo, rearNeonMat);
    crownTier2.position.set(0, CABINET.ceilingY + 0.14, 0);
    group.add(crownTier2);

    // Grounded contact shadow disc beneath capsule pile on circular pedestal
    const tubeAoGeo = new THREE.CircleGeometry(1.48, 36);
    tubeAoGeo.rotateX(-Math.PI / 2);
    const tubeAoMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    });
    const tubeAo = new THREE.Mesh(tubeAoGeo, tubeAoMat);
    tubeAo.position.set(0.32, CABINET.floorY + 0.006, 0);
    group.add(tubeAo);

    const topCapRingGeo = new THREE.RingGeometry(0.45, tubeRadius - 0.08, 48);
    topCapRingGeo.rotateX(Math.PI / 2);
    const topCapMat = new THREE.MeshStandardMaterial({
      color: 0x120a16,
      roughness: 0.34,
      metalness: 0.85,
      side: THREE.DoubleSide,
    });
    const topCap = new THREE.Mesh(topCapRingGeo, topCapMat);
    topCap.position.set(0, CABINET.ceilingY + 0.09, 0);
    group.add(topCap);

    // 2 slim brushed rear structural rods tying crown to base
    const strutGeo = new THREE.CylinderGeometry(0.028, 0.028, h, 10);
    for (const angle of [Math.PI * 0.72, Math.PI * 0.28]) {
      const strut = new THREE.Mesh(strutGeo, frameMat);
      strut.position.set(Math.cos(angle) * (tubeRadius - 0.02), h * 0.5, -Math.sin(angle) * (tubeRadius - 0.02));
      group.add(strut);
    }

    // Subtle open-ended cylindrical glass specular sheen (crystal clear center, slim optical rim edges!)
    const tubeGlassGeo = new THREE.CylinderGeometry(tubeRadius - 0.01, tubeRadius - 0.01, h, 44, 1, true);
    const tubeGlassMat = new THREE.MeshBasicMaterial({
      map: tubeGlassTex,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.FrontSide,
    });
    const tubeGlass = new THREE.Mesh(tubeGlassGeo, tubeGlassMat);
    tubeGlass.position.set(0, h * 0.5, 0);
    group.add(tubeGlass);

    // Sleek translucent acrylic chute partition bounded cleanly inside the circular pedestal
    const dividerLen = 1.88;
    const dividerGeo = new THREE.BoxGeometry(0.042, CABINET.chuteWallHeight, dividerLen);
    const divider = new THREE.Mesh(dividerGeo, acrylicMat);
    divider.position.set(CABINET.chuteWallX, CABINET.chuteWallHeight * 0.5, 0);
    group.add(divider);

    const dividerTrimGeo = new THREE.BoxGeometry(0.062, 0.038, dividerLen + 0.02);
    const dividerTrim = new THREE.Mesh(dividerTrimGeo, chromeRailMat);
    dividerTrim.position.set(CABINET.chuteWallX, CABINET.chuteWallHeight + 0.018, 0);
    group.add(dividerTrim);

    // Glowing Myntra Pink circular drop portal ring (zero overlap with divider or outer rim)
    const portalX = -1.46;
    const portalZ = 0.22;
    const portalGeo = new THREE.TorusGeometry(0.3, 0.02, 12, 36);
    portalGeo.rotateX(Math.PI / 2);
    const portalRing = new THREE.Mesh(portalGeo, chuteGlowMat);
    portalRing.position.set(portalX, CABINET.floorY + 0.022, portalZ);
    group.add(portalRing);

    const portalWellGeo = new THREE.CircleGeometry(0.285, 32);
    portalWellGeo.rotateX(-Math.PI / 2);
    const portalWellMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
    const portalWell = new THREE.Mesh(portalWellGeo, portalWellMat);
    portalWell.position.set(portalX, CABINET.floorY + 0.015, portalZ);
    group.add(portalWell);

    disposables.push(
      pedestalGeo,
      lowerBaseGeo,
      badgeGeo,
      badgeMat,
      baseHaloGeo,
      crownOuterGeo,
      crownInnerLedGeo,
      crownTier2Geo,
      tubeAoGeo,
      tubeAoMat,
      topCapRingGeo,
      topCapMat,
      strutGeo,
      tubeGlassGeo,
      tubeGlassMat,
      dividerGeo,
      dividerTrimGeo,
      portalGeo,
      portalWellGeo,
      portalWellMat,
    );
  }

  // =========================================================
  // Shared Precision Overhead X-Z Gantry Rail System
  // =========================================================
  const railZLen = isTube ? 1.84 : d - 0.14;
  const railXOffset = isTube ? 1.44 : CABINET.maxX - 0.18;
  const railZGeo = new THREE.CylinderGeometry(0.03, 0.03, railZLen, 10);
  railZGeo.rotateX(Math.PI / 2);
  for (const rx of [-railXOffset, railXOffset]) {
    const rail = new THREE.Mesh(railZGeo, chromeRailMat);
    rail.position.set(rx, CABINET.gantryY + 0.09, 0);
    group.add(rail);
  }

  const gantryBridge = new THREE.Group();
  gantryBridge.position.set(0, CABINET.gantryY + 0.05, CABINET.homeZ);

  const bridgeW = isTube ? railXOffset * 2 + 0.08 : w - 0.28;
  const bridgeBeamGeo = new THREE.BoxGeometry(bridgeW, 0.068, 0.1);
  const bridgeBeam = new THREE.Mesh(bridgeBeamGeo, frameMat);
  gantryBridge.add(bridgeBeam);

  const bridgeRodGeo = new THREE.CylinderGeometry(0.022, 0.022, bridgeW - 0.06, 10);
  bridgeRodGeo.rotateZ(Math.PI / 2);
  const bridgeRodF = new THREE.Mesh(bridgeRodGeo, chromeRailMat);
  bridgeRodF.position.set(0, -0.02, 0.06);
  gantryBridge.add(bridgeRodF);
  const bridgeRodB = new THREE.Mesh(bridgeRodGeo, chromeRailMat);
  bridgeRodB.position.set(0, -0.02, -0.06);
  gantryBridge.add(bridgeRodB);

  const gantryTrolley = new THREE.Group();
  gantryTrolley.position.set(CABINET.homeX, -0.04, 0);

  const trolleyBodyGeo = new THREE.BoxGeometry(0.3, 0.13, 0.26);
  const trolleyBody = new THREE.Mesh(trolleyBodyGeo, frameMat);
  gantryTrolley.add(trolleyBody);

  const spoolGeo = new THREE.CylinderGeometry(0.052, 0.052, 0.15, 14);
  spoolGeo.rotateX(Math.PI / 2);
  const spool = new THREE.Mesh(spoolGeo, chromeRailMat);
  spool.position.set(0, -0.04, 0);
  gantryTrolley.add(spool);

  gantryBridge.add(gantryTrolley);
  group.add(gantryBridge);
  disposables.push(railZGeo, bridgeBeamGeo, bridgeRodGeo, trolleyBodyGeo, spoolGeo);

  // Soft downward Myntra Pink target reticle + dynamic proximity contact shadow beneath claw
  const reticleGeo = new THREE.PlaneGeometry(0.6, 0.6);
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

  const shadowGeo = new THREE.PlaneGeometry(0.95, 0.95);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
  });
  const clawShadow = new THREE.Mesh(shadowGeo, shadowMat);
  clawShadow.position.set(CABINET.homeX, 1.04, CABINET.homeZ);
  group.add(clawShadow);
  disposables.push(reticleGeo, reticleMat, shadowGeo, shadowMat);

  // Zero-CPU-upload subtle warm rose-gold floating light motes
  const moteCount = isTube ? 38 : 44;
  const motePos = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    if (isTube) {
      const a = Math.random() * Math.PI * 2;
      const r = 0.35 + Math.random() * 1.48;
      motePos[i * 3] = Math.cos(a) * r;
      motePos[i * 3 + 1] = 0.7 + Math.random() * (h - 1.15);
      motePos[i * 3 + 2] = Math.sin(a) * r;
    } else {
      motePos[i * 3] = CABINET.minX + 0.24 + Math.random() * (w - 0.48);
      motePos[i * 3 + 1] = 0.7 + Math.random() * (h - 1.15);
      motePos[i * 3 + 2] = CABINET.minZ + 0.24 + Math.random() * (d - 0.48);
    }
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const moteMat = new THREE.PointsMaterial({
    color: 0xffb8cc,
    size: 0.025,
    transparent: true,
    opacity: isTube ? 0.28 : 0.24,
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
    clawShadow,
    chuteGlowMat,
    neonPillarsMat,
    dustPoints,
    setSideWallVisible(visible: boolean) {
      if (rightWallGroup) rightWallGroup.visible = visible;
    },
    updateGantry(clawX: number, clawZ: number) {
      gantryBridge.position.z = clawZ;
      gantryTrolley.position.x = clawX;
    },
    updateAtmosphere(elapsed: number, phaseHighlight: number) {
      const pulse = Math.sin(elapsed * 2.1);
      neonPillarsMat.emissiveIntensity = (isTube ? 1.7 : 1.58) + pulse * 0.1 + phaseHighlight * 0.35;
      neonCoralMat.emissiveIntensity = 1.48 - pulse * 0.08 + phaseHighlight * 0.32;
      neonHaloMat.opacity = 0.16 + pulse * 0.025 + phaseHighlight * 0.08;
      neonCoralHaloMat.opacity = 0.14 - pulse * 0.02 + phaseHighlight * 0.08;
      chuteGlowMat.emissiveIntensity = 1.4 + Math.sin(elapsed * 3.4) * 0.15 + phaseHighlight * 0.45;

      dustPoints.position.y = Math.sin(elapsed * 0.45) * 0.14;
      if (isTube) {
        dustPoints.rotation.y = elapsed * 0.07;
      }
    },
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };
}
