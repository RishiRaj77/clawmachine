import * as THREE from 'three';
import { createBrushedMetalTexture } from './textures';

export interface ClawRig {
  root: THREE.Group;        // Moves to (clawX, gantryY, clawZ)
  pendulum: THREE.Group;    // Swings from gantry pivot
  cableMesh: THREE.Mesh;    // Scales to cableLength
  head: THREE.Group;        // Sits at bottom of cable (-cableLength)
  ledMat: THREE.MeshStandardMaterial;
  clawLight: THREE.PointLight;
  setCableLength: (len: number) => void;
  setOpenAmount: (open01: number) => void; // 0 = closed tightly on capsule, 1 = wide open
  setLedColor: (hex: number, intensity?: number) => void;
  getProngTipWorldPositions: (out: THREE.Vector3[]) => void;
  getPocketWorldPosition: (out: THREE.Vector3) => THREE.Vector3;
  dispose: () => void;
}

/**
 * Builds an articulated 3-prong mechanical claw closely modeled after the reference video:
 * - Braided dark steel cable
 * - Ribbed gunmetal actuator housing
 * - Glowing LED ring collar + subtle local rim PointLight
 * - 3 curved brushed-chrome crescent talons with cut-out slots, linkage struts, hinge bolts & rubber grip tips
 */
export function buildClawRig(): ClawRig {
  const disposables: Array<{ dispose: () => void }> = [];
  const brushed = createBrushedMetalTexture();
  disposables.push(brushed);

  const root = new THREE.Group();
  const pendulum = new THREE.Group();
  root.add(pendulum);

  const cableMat = new THREE.MeshStandardMaterial({
    color: 0x161b22,
    roughness: 0.55,
    metalness: 0.65,
  });
  const gunmetalMat = new THREE.MeshStandardMaterial({
    color: 0x26313d,
    roughness: 0.32,
    metalness: 0.88,
    roughnessMap: brushed,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xd8e4ef,
    roughness: 0.2,
    metalness: 0.94,
    roughnessMap: brushed,
  });
  const rubberMat = new THREE.MeshStandardMaterial({
    color: 0x14181f,
    roughness: 0.86,
    metalness: 0.08,
  });
  const ledMat = new THREE.MeshStandardMaterial({
    color: 0x62f5ff,
    emissive: new THREE.Color(0x00e5ff),
    emissiveIntensity: 1.55,
    roughness: 0.16,
    metalness: 0.05,
  });
  const ledHaloMat = new THREE.MeshBasicMaterial({
    color: 0x00e8ff,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  disposables.push(cableMat, gunmetalMat, chromeMat, rubberMat, ledMat, ledHaloMat);

  // Braided steel cable (unit height 1.0 cylinder pivoted from top y=0 down to y=-1)
  const cableGeo = new THREE.CylinderGeometry(0.018, 0.018, 1.0, 10);
  cableGeo.translate(0, -0.5, 0);
  const cableMesh = new THREE.Mesh(cableGeo, cableMat);
  cableMesh.castShadow = true;
  pendulum.add(cableMesh);
  disposables.push(cableGeo);

  // Claw Head assembly (moves down along pendulum -Y)
  const head = new THREE.Group();
  pendulum.add(head);

  // Cable strain-relief coupler nut
  const nutGeo = new THREE.CylinderGeometry(0.048, 0.068, 0.1, 8);
  const nut = new THREE.Mesh(nutGeo, chromeMat);
  nut.position.y = -0.05;
  nut.castShadow = true;
  head.add(nut);

  // Main upper ribbed actuator cylinder
  const hubMainGeo = new THREE.CylinderGeometry(0.145, 0.158, 0.25, 24);
  const hubMain = new THREE.Mesh(hubMainGeo, gunmetalMat);
  hubMain.position.y = -0.21;
  hubMain.castShadow = true;
  head.add(hubMain);

  // Machined cooling ribs around housing
  const ribGeo = new THREE.BoxGeometry(0.022, 0.2, 0.036);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const rib = new THREE.Mesh(ribGeo, chromeMat);
    rib.position.set(Math.cos(a) * 0.145, -0.2, Math.sin(a) * 0.145);
    rib.rotation.y = -a + Math.PI / 2;
    head.add(rib);
  }

  // Signature Glowing LED Ring Collar + Soft Additive Halo
  const ledRingGeo = new THREE.CylinderGeometry(0.165, 0.165, 0.055, 28);
  const ledRing = new THREE.Mesh(ledRingGeo, ledMat);
  ledRing.position.y = -0.355;
  head.add(ledRing);

  const ledHaloGeo = new THREE.CylinderGeometry(0.195, 0.195, 0.09, 24);
  const ledHalo = new THREE.Mesh(ledHaloGeo, ledHaloMat);
  ledHalo.position.y = -0.355;
  head.add(ledHalo);

  // Subtle local point light attached to LED collar (tints prongs & capsule without wall hotspot)
  const clawLight = new THREE.PointLight(0x00e5ff, 0.65, 1.55, 2.0);
  clawLight.position.set(0, -0.58, 0);
  head.add(clawLight);

  // Lower tapered spider yoke
  const lowerYokeGeo = new THREE.CylinderGeometry(0.14, 0.095, 0.11, 18);
  const lowerYoke = new THREE.Mesh(lowerYokeGeo, gunmetalMat);
  lowerYoke.position.y = -0.435;
  lowerYoke.castShadow = true;
  head.add(lowerYoke);

  // Central solenoid plunger shaft (visible sliding piston inside the 3 prongs)
  const plungerGeo = new THREE.CylinderGeometry(0.034, 0.034, 0.2, 14);
  const plunger = new THREE.Mesh(plungerGeo, chromeMat);
  plunger.position.y = -0.52;
  head.add(plunger);

  const plungerCollarGeo = new THREE.CylinderGeometry(0.062, 0.056, 0.06, 14);
  const plungerCollar = new THREE.Mesh(plungerCollarGeo, gunmetalMat);
  plungerCollar.position.y = -0.58;
  head.add(plungerCollar);

  disposables.push(nutGeo, hubMainGeo, ribGeo, ledRingGeo, ledHaloGeo, lowerYokeGeo, plungerGeo, plungerCollarGeo);

  // Build crescent curved prong profile with ExtrudeGeometry (realistic machined metal curve!)
  const prongShape = new THREE.Shape();
  // Origin (0,0) = hinge pivot on yoke; prong curves outward (+X), then sweeps down & inward to tip
  prongShape.moveTo(-0.025, 0.03);
  prongShape.lineTo(0.06, 0.025);
  prongShape.quadraticCurveTo(0.28, -0.05, 0.305, -0.26);
  prongShape.quadraticCurveTo(0.315, -0.48, 0.135, -0.635);
  prongShape.lineTo(0.088, -0.605);
  prongShape.quadraticCurveTo(0.235, -0.46, 0.228, -0.26);
  prongShape.quadraticCurveTo(0.21, -0.1, 0.015, -0.04);
  prongShape.lineTo(-0.03, -0.025);
  prongShape.closePath();

  const prongGeo = new THREE.ExtrudeGeometry(prongShape, {
    depth: 0.042,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.007,
    bevelSegments: 2,
    curveSegments: 16,
  });
  prongGeo.translate(0, 0, -0.021);

  const boltGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.072, 12);
  boltGeo.rotateX(Math.PI / 2);

  const tipPadGeo = new THREE.BoxGeometry(0.07, 0.052, 0.058);
  const strutGeo = new THREE.BoxGeometry(0.16, 0.022, 0.024);

  disposables.push(prongGeo, boltGeo, tipPadGeo, strutGeo);

  const prongPivots: THREE.Group[] = [];
  const prongStruts: THREE.Mesh[] = [];
  const tipMarkers: THREE.Object3D[] = [];

  for (let i = 0; i < 3; i++) {
    const angleY = (i * Math.PI * 2) / 3 + Math.PI / 6;

    const mount = new THREE.Group();
    mount.rotation.y = angleY;
    mount.position.y = -0.455;
    head.add(mount);

    // Pivot bracket offset from hub center
    const pivot = new THREE.Group();
    pivot.position.set(0.092, 0, 0);
    mount.add(pivot);

    // Hinge pin bolt
    const bolt = new THREE.Mesh(boltGeo, chromeMat);
    pivot.add(bolt);

    // Curved talon blade
    const blade = new THREE.Mesh(prongGeo, chromeMat);
    blade.castShadow = true;
    blade.receiveShadow = true;
    pivot.add(blade);

    // Mid-blade dark machined accent inlay
    const midBolt = new THREE.Mesh(boltGeo, gunmetalMat);
    midBolt.position.set(0.255, -0.25, 0);
    midBolt.scale.set(0.75, 0.75, 0.85);
    pivot.add(midBolt);

    // Rubberized dark grip pad at inner talon tip
    const tipPad = new THREE.Mesh(tipPadGeo, rubberMat);
    tipPad.position.set(0.108, -0.605, 0);
    tipPad.rotation.z = -0.68;
    pivot.add(tipPad);

    // Tip marker for syncing physics prong colliders & grab geometry
    const tipMarker = new THREE.Object3D();
    tipMarker.position.set(0.15, -0.52, 0);
    pivot.add(tipMarker);
    tipMarkers.push(tipMarker);

    // Mechanical linkage strut connecting plunger collar to elbow
    const strut = new THREE.Mesh(strutGeo, gunmetalMat);
    strut.position.set(0.13, -0.14, 0);
    mount.add(strut);
    prongStruts.push(strut);

    prongPivots.push(pivot);
  }

  // Pocket marker inside the 3 prongs where a gripped capsule rests
  const pocketMarker = new THREE.Object3D();
  pocketMarker.position.set(0, -0.86, 0);
  head.add(pocketMarker);

  const setCableLength = (len: number) => {
    const safeLen = Math.max(0.15, len);
    cableMesh.scale.y = safeLen;
    head.position.y = -safeLen;
  };

  const setOpenAmount = (open01: number) => {
    const clamped = THREE.MathUtils.clamp(open01, 0, 1);
    // 0 = tightly embracing radius 0.235 capsule; 1 = realistic open spread (~0.40m radius, clears walls cleanly)
    const rotZ = THREE.MathUtils.lerp(-0.06, 0.36, clamped);
    for (let i = 0; i < 3; i++) {
      prongPivots[i].rotation.z = rotZ;
      // Animate mechanical linkage strut angle with prong motion
      prongStruts[i].rotation.z = THREE.MathUtils.lerp(0.52, -0.05, clamped);
      prongStruts[i].position.y = THREE.MathUtils.lerp(-0.15, -0.08, clamped);
    }
    plungerCollar.position.y = THREE.MathUtils.lerp(-0.62, -0.53, clamped);
  };

  setCableLength(0.95);
  setOpenAmount(0.85);

  return {
    root,
    pendulum,
    cableMesh,
    head,
    ledMat,
    clawLight,
    setCableLength,
    setOpenAmount,
    setLedColor(hex: number, intensity = 1.6) {
      ledMat.emissive.setHex(hex);
      ledMat.color.setHex(hex).lerp(new THREE.Color(0xffffff), 0.35);
      ledMat.emissiveIntensity = intensity;
      ledHaloMat.color.setHex(hex);
      clawLight.color.setHex(hex);
      clawLight.intensity = intensity * 0.42;
    },
    getProngTipWorldPositions(out: THREE.Vector3[]) {
      root.updateMatrixWorld(true);
      for (let i = 0; i < 3; i++) {
        if (!out[i]) out[i] = new THREE.Vector3();
        tipMarkers[i].getWorldPosition(out[i]);
      }
    },
    getPocketWorldPosition(out: THREE.Vector3) {
      root.updateMatrixWorld(true);
      return pocketMarker.getWorldPosition(out);
    },
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };
}
