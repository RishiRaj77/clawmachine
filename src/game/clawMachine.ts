import * as THREE from 'three';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { CABINET } from './constants';
import { buildCabinet, type CabinetRig } from './cabinet';
import { buildClawRig, type ClawRig } from './claw';
import { ClawPhysics, type CapsuleEntity } from './physics';
import { ClawAudio } from './audio';
import { createCabinetEnvironment, createCapsuleTexture } from './textures';
import { PRIZES, generateClaimCode, type PrizeDef } from '../shared/prizes';
import { createDefaultConfig, getEffectivePrizes, type MachineConfig } from '../shared/config';
import type { MachinePhase, WinRecord } from '../shared/protocol';
import type { CameraViewMode, MachineCallbacks, MachineSnapshot } from './types';

interface CapsuleVisual {
  entity: CapsuleEntity;
  mesh: THREE.Mesh;
}

const FIXED_DT = 1 / 60;
const GANTRY_MAX_SPEED = 2.15;
const GANTRY_ACCEL = 9.5;
const DROP_SPEED = 2.35;
const LIFT_SPEED = 1.65;
const CARRY_SPEED = 1.78;

export class ClawMachineApp {
  public readonly renderer: THREE.WebGLRenderer;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly audio = new ClawAudio();

  private readonly physics = new ClawPhysics();
  private readonly timer = new THREE.Timer();
  private readonly container: HTMLElement;
  private readonly callbacks: MachineCallbacks;
  private resizeObserver: ResizeObserver | null = null;

  private cabinet!: CabinetRig;
  private claw!: ClawRig;
  private envTexture: THREE.Texture | null = null;
  private capsuleGeo!: THREE.SphereGeometry;
  private capsuleMaterials = new Map<string, THREE.MeshPhysicalMaterial>();
  private capsuleVisuals = new Map<number, CapsuleVisual>();

  // Machine & Gantry State
  private config: MachineConfig = createDefaultConfig();
  private phase: MachinePhase = 'IDLE';
  private phaseTime = 0;
  private credits = 10;
  private wins = 0;
  private attempts = 0;
  private playerName = 'Player';

  private clawX: number = CABINET.homeX;
  private clawZ: number = CABINET.homeZ;
  private clawVx = 0;
  private clawVz = 0;
  private cableLength: number = CABINET.minCableLength;
  private openAmount = 0.85;
  private dropTargetCable: number = CABINET.maxCableLength;

  // Pendulum swing physics (radians around Z for X-sway, around X for Z-sway)
  private swingX = 0;
  private swingZ = 0;
  private swingVx = 0;
  private swingVz = 0;

  // Grab & realistic slip drama state
  private pendingSlip = false;
  private slipTriggerCable = 1.8;
  private grabbedPrize: PrizeDef | null = null;
  private lastWin: WinRecord | null = null;
  private chuteWaitTimer = 0;
  private slipFlashTimer = 0;

  // Input state (merged from keyboard + on-screen joystick + WebSocket phone remote)
  private inputX = 0;
  private inputZ = 0;
  private remoteX = 0;
  private remoteZ = 0;
  private localWinch = 0;  // -1 = up, 0 = hold, +1 = down
  private remoteWinch = 0; // -1 = up, 0 = hold, +1 = down

  // Camera & Game Feel
  private cameraMode: CameraViewMode = 'front';
  private camPos = new THREE.Vector3(0.08, 2.38, 5.15);
  private camLook = new THREE.Vector3(0.02, 1.78, 0.0);
  private trauma = 0;
  private shakeTime = 0;
  private reduceMotion = false;
  private elapsed = 0;
  private accumulator = 0;

  // Reusable scratch vectors (zero per-frame GC allocations)
  private readonly tmpTips = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  private readonly tmpHubPos = new THREE.Vector3();
  private readonly tmpHubQuat = new THREE.Quaternion();
  private readonly tmpPocket = new THREE.Vector3();
  private readonly tmpCamTargetPos = new THREE.Vector3();
  private readonly tmpCamTargetLook = new THREE.Vector3();
  private readonly tmpVec = new THREE.Vector3();
  private readonly tmpQuat = new THREE.Quaternion();

  private disposed = false;

  constructor(container: HTMLElement, callbacks: MachineCallbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x060c14);
    this.scene.fog = new THREE.FogExp2(0x07131d, 0.032);

    const aspect = (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(42, aspect, 0.1, 40);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);

    this.timer.connect(document);

    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
    });
    this.renderer.domElement.addEventListener('webglcontextrestored', () => {
      this.rebuildEnvironment();
    });

    window.addEventListener('resize', this.handleResize);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(this.handleResize);
      this.resizeObserver.observe(container);
    }
  }

  public async init(initialConfig?: MachineConfig): Promise<void> {
    if (initialConfig) this.config = initialConfig;
    this.rebuildEnvironment();
    this.setupLighting();

    this.cabinet = buildCabinet();
    this.scene.add(this.cabinet.group);

    this.claw = buildClawRig();
    this.claw.root.position.set(this.clawX, CABINET.gantryY, this.clawZ);
    this.scene.add(this.claw.root);

    this.capsuleGeo = new THREE.SphereGeometry(this.config.ballRadius, 32, 24);
    for (const prize of PRIZES) {
      const { map, bumpMap } = createCapsuleTexture(prize.capsuleHex);
      const mat = new THREE.MeshPhysicalMaterial({
        map,
        bumpMap,
        bumpScale: 0.012,
        roughness: 0.16,
        metalness: 0.02,
        clearcoat: 1.0,
        clearcoatRoughness: 0.055,
        reflectivity: 0.9,
      });
      this.capsuleMaterials.set(prize.id, mat);
    }

    await this.physics.init({
      ballCount: this.config.ballCount,
      ballRadius: this.config.ballRadius,
      prizes: getEffectivePrizes(this.config),
    });

    // Sync initial capsule visuals
    for (const entity of this.physics.capsules) {
      this.createCapsuleVisual(entity);
    }

    this.physics.onImpact((intensity) => {
      this.audio.playCapsuleClink(intensity);
    });

    this.physics.onChuteWin((capsule) => {
      this.handleCapsuleWon(capsule);
    });

    this.handleResize();
    this.startLoop();
  }

  public applyConfig(next: MachineConfig, respawnPit = false): void {
    const needsGeoRebuild = Math.abs(next.ballRadius - this.config.ballRadius) > 0.001;
    this.config = next;
    const effective = getEffectivePrizes(next);
    this.physics.setActivePrizes(effective);

    if (respawnPit || needsGeoRebuild) {
      // Remove all current 3D capsule meshes cleanly
      for (const vis of this.capsuleVisuals.values()) {
        this.scene.remove(vis.mesh);
      }
      this.capsuleVisuals.clear();

      if (needsGeoRebuild) {
        this.capsuleGeo?.dispose();
        this.capsuleGeo = new THREE.SphereGeometry(next.ballRadius, 32, 24);
      }

      // Reset claw cleanly to home if mid-grab so nothing dangles
      if (this.phase !== 'IDLE') {
        this.grabbedPrize = null;
        this.clawX = CABINET.homeX;
        this.clawZ = CABINET.homeZ;
        this.cableLength = CABINET.minCableLength;
        this.openAmount = 0.85;
        this.setPhase('IDLE');
      }

      this.physics.rebuildPit({
        ballCount: next.ballCount,
        ballRadius: next.ballRadius,
        prizes: effective,
      });

      for (const entity of this.physics.capsules) {
        this.createCapsuleVisual(entity);
      }
    } else {
      // Update custom names & uploaded card photos live without disturbing pile
      const byId = new Map(effective.map((p) => [p.id, p]));
      for (const entity of this.physics.capsules) {
        const updated = byId.get(entity.prize.id);
        if (updated) entity.prize = { ...updated };
      }
    }
  }

  private rebuildEnvironment(): void {
    this.envTexture?.dispose();
    this.envTexture = createCabinetEnvironment(this.renderer);
    this.scene.environment = this.envTexture;
    this.scene.environmentIntensity = 1.15;
  }

  private setupLighting(): void {
    RectAreaLightUniformsLib.init();

    // Cool studio hemisphere bounce matching luminous arcade interior
    const hemi = new THREE.HemisphereLight(0xdcf8ff, 0x102838, 0.92);
    this.scene.add(hemi);

    // Primary overhead studio key light with tight 2048px soft shadow frustum
    const key = new THREE.DirectionalLight(0xf8fcff, 2.45);
    key.position.set(1.4, 7.2, 3.6);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.018;
    const cam = key.shadow.camera;
    cam.near = 2.0;
    cam.far = 14.0;
    cam.left = -2.8;
    cam.right = 2.8;
    cam.top = 3.6;
    cam.bottom = -2.2;
    this.scene.add(key);

    // True vertical neon cyan RectAreaLights along left & right cabinet pillars (no circular hotspots!)
    const neonLeft = new THREE.RectAreaLight(0x00e5ff, 3.8, 0.22, 4.2);
    neonLeft.position.set(CABINET.minX + 0.08, 2.25, 0.15);
    neonLeft.lookAt(0.2, 2.0, 0.0);
    this.scene.add(neonLeft);

    const neonRight = new THREE.RectAreaLight(0x00d8ff, 3.4, 0.22, 4.2);
    neonRight.position.set(CABINET.maxX - 0.08, 2.25, 0.15);
    neonRight.lookAt(-0.2, 2.0, 0.0);
    this.scene.add(neonRight);

    // Overhead studio softbox RectAreaLight for sleek specular streaks across glossy capsules
    const overheadSoftbox = new THREE.RectAreaLight(0xeefcff, 3.2, 2.6, 1.5);
    overheadSoftbox.position.set(0.2, CABINET.ceilingY - 0.1, 0.1);
    overheadSoftbox.lookAt(0.2, 0.0, 0.1);
    this.scene.add(overheadSoftbox);
  }

  private createCapsuleVisual(entity: CapsuleEntity): void {
    const mat = this.capsuleMaterials.get(entity.prize.id) ?? Array.from(this.capsuleMaterials.values())[0];
    const mesh = new THREE.Mesh(this.capsuleGeo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.position.copy(entity.currPos);
    mesh.quaternion.copy(entity.currQuat);
    this.scene.add(mesh);
    this.capsuleVisuals.set(entity.id, { entity, mesh });
  }

  private removeCapsuleVisual(id: number): void {
    const vis = this.capsuleVisuals.get(id);
    if (!vis) return;
    this.scene.remove(vis.mesh);
    this.capsuleVisuals.delete(id);
  }

  // --- Public Controls API (used by Keyboard, Touch Joystick, & Phone WebSocket Remote) ---

  public setLocalInput(x: number, z: number): void {
    this.inputX = THREE.MathUtils.clamp(x, -1, 1);
    this.inputZ = THREE.MathUtils.clamp(z, -1, 1);
  }

  public setRemoteInput(x: number, z: number): void {
    this.remoteX = THREE.MathUtils.clamp(x, -1, 1);
    this.remoteZ = THREE.MathUtils.clamp(z, -1, 1);
  }

  public setLocalWinch(dir: number): void {
    this.localWinch = Math.sign(dir);
  }

  public setRemoteWinch(dir: number): void {
    this.remoteWinch = Math.sign(dir);
  }

  public setPlayerName(name: string): void {
    this.playerName = name.trim().slice(0, 24) || 'Player';
  }

  public getPlayerName(): string {
    return this.playerName;
  }

  public setReduceMotion(reduce: boolean): void {
    this.reduceMotion = reduce;
  }

  public toggleCameraMode(): CameraViewMode {
    this.cameraMode = this.cameraMode === 'front' ? 'side' : 'front';
    this.audio.unlock();
    this.audio.playButtonPress();
    return this.cameraMode;
  }

  public addCredits(amount = 5): void {
    this.credits += amount;
    this.audio.unlock();
    this.audio.playButtonPress();
    this.callbacks.onStatsChange?.(this.credits, this.wins, this.attempts);
  }

  public triggerGrab(): boolean {
    this.audio.unlock();

    // Skill-stop: tapping GRAB mid-descent clamps immediately at the current height!
    if (this.phase === 'DROPPING') {
      this.addTrauma(0.16);
      this.audio.playSolenoidClamp(true);
      this.setPhase('CLOSING');
      return true;
    }

    if (this.phase !== 'IDLE') return false;
    if (this.credits <= 0) {
      if (!this.config.freePlay) return false;
      this.credits = 10;
    }

    if (!this.config.freePlay) {
      this.credits -= 1;
    }
    this.attempts += 1;
    this.callbacks.onStatsChange?.(this.credits, this.wins, this.attempts);

    this.audio.playButtonPress();
    this.addTrauma(0.14);

    // If player already manually lowered the claw with Down button, clamp immediately right here!
    if (this.cableLength > CABINET.minCableLength + 0.35) {
      this.audio.playSolenoidClamp(true);
      this.setPhase('CLOSING');
      return true;
    }

    // Otherwise auto-lower smoothly to the top of the capsule pile
    const surfaceY = this.physics.samplePileSurfaceY(this.clawX, this.clawZ);
    const targetHeadY = Math.max(CABINET.floorY + 1.06, surfaceY + 0.66);
    this.dropTargetCable = THREE.MathUtils.clamp(
      CABINET.gantryY - targetHeadY,
      1.35,
      CABINET.maxCableLength,
    );

    this.setPhase('DROPPING');
    return true;
  }

  public dismissReveal(): void {
    if (this.phase !== 'REVEAL') return;
    this.audio.playButtonPress();
    this.restockPileIfLow();
    this.setPhase('RETURNING');
  }

  public getSnapshot(): MachineSnapshot {
    return {
      phase: this.phase,
      credits: this.credits,
      wins: this.wins,
      attempts: this.attempts,
      clawX: this.clawX,
      clawZ: this.clawZ,
      cableLength: this.cableLength,
      cameraMode: this.cameraMode,
      grabbedPrize: this.grabbedPrize,
      lastWin: this.lastWin,
      activeCapsules: this.physics.getActiveCount(),
    };
  }

  private setPhase(next: MachinePhase): void {
    this.phase = next;
    this.phaseTime = 0;

    switch (next) {
      case 'IDLE':
        this.claw.setLedColor(0x00e5ff, 1.55);
        break;
      case 'DROPPING':
        this.claw.setLedColor(0xfbbf24, 1.75);
        break;
      case 'CLOSING':
        this.claw.setLedColor(0x22ff88, 1.9);
        break;
      case 'LIFTING':
      case 'CARRYING':
        if (this.physics.getGrabbedCapsule()) {
          this.claw.setLedColor(0x22ff88, 1.9);
        } else {
          this.claw.setLedColor(0xff4d64, 1.7);
        }
        break;
      case 'RELEASING':
      case 'CHUTE_WAIT':
        this.claw.setLedColor(0x38bdf8, 1.85);
        break;
      case 'REVEAL':
        this.claw.setLedColor(0xfacc15, 2.1);
        break;
      case 'RETURNING':
        this.claw.setLedColor(0x00e5ff, 1.5);
        break;
    }

    this.callbacks.onPhaseChange?.(next);
  }

  private addTrauma(amount: number): void {
    if (this.reduceMotion) return;
    this.trauma = Math.min(1, this.trauma + amount);
  }

  private handleCapsuleWon(capsule: CapsuleEntity): void {
    // Only open prize when machine legitimately dropped a caught ball over the chute
    if (this.phase !== 'RELEASING' && this.phase !== 'CHUTE_WAIT') return;

    this.wins += 1;
    this.grabbedPrize = null;
    const record: WinRecord = {
      prize: capsule.prize,
      claimCode: generateClaimCode(),
      playerName: this.playerName,
      timestamp: Date.now(),
    };
    this.lastWin = record;

    // Remove the fallen capsule cleanly from the chute well
    this.physics.consumeCapsule(capsule);
    this.removeCapsuleVisual(capsule.id);

    this.addTrauma(0.32);
    this.audio.playWinFanfare();
    this.setPhase('REVEAL');
    this.callbacks.onStatsChange?.(this.credits, this.wins, this.attempts);
    this.callbacks.onWin?.(record);
  }

  private restockPileIfLow(): void {
    const target = this.config.ballCount;
    const active = this.physics.getActiveCount();
    if (active >= Math.max(12, target - 4)) return;
    const toAdd = Math.min(4, target - active);
    for (let i = 0; i < toAdd; i++) {
      const x = THREE.MathUtils.lerp(CABINET.chuteWallX + 0.45, CABINET.maxX - 0.35, Math.random());
      const z = THREE.MathUtils.lerp(CABINET.minZ + 0.35, CABINET.maxZ - 0.35, Math.random());
      const entity = this.physics.spawnCapsule(x, 2.5 + i * 0.48, z);
      this.createCapsuleVisual(entity);
    }
  }

  private startLoop(): void {
    this.renderer.setAnimationLoop(() => {
      if (this.disposed) return;
      this.timer.update();
      const frameDt = Math.min(Math.max(this.timer.getDelta(), 0), 0.1);
      this.elapsed += frameDt;

      // Fixed-step physics & machine kinematics accumulator
      this.accumulator += frameDt;
      let steps = 0;
      while (this.accumulator >= FIXED_DT && steps < 4) {
        this.stepSimulation(FIXED_DT);
        this.accumulator -= FIXED_DT;
        steps++;
      }

      const alpha = this.accumulator / FIXED_DT;
      this.updateVisuals(frameDt, alpha);
      this.renderer.render(this.scene, this.camera);
    });
  }

  private stepSimulation(dt: number): void {
    this.phaseTime += dt;
    if (this.slipFlashTimer > 0) {
      this.slipFlashTimer = Math.max(0, this.slipFlashTimer - dt);
      if (this.slipFlashTimer === 0 && this.phase === 'IDLE') {
        this.claw.setLedColor(0x1ef2ff, 2.6);
      }
    }

    const prevVx = this.clawVx;
    const prevVz = this.clawVz;
    const prevCable = this.cableLength;

    switch (this.phase) {
      case 'IDLE': {
        // Merge local (keyboard/on-screen) and phone WebSocket input
        let ix = Math.abs(this.remoteX) > 0.05 ? this.remoteX : this.inputX;
        let iz = Math.abs(this.remoteZ) > 0.05 ? this.remoteZ : this.inputZ;

        const mag = Math.hypot(ix, iz);
        if (mag > 1) {
          ix /= mag;
          iz /= mag;
        }

        // Manual Up/Down winch control (hold DOWN to lower into pile, UP to reel back up)
        const winchDir = this.remoteWinch !== 0 ? this.remoteWinch : this.localWinch;
        const surfaceY = this.physics.samplePileSurfaceY(this.clawX, this.clawZ);
        const maxManualCable = THREE.MathUtils.clamp(
          CABINET.gantryY - Math.max(CABINET.floorY + 1.02, surfaceY + 0.54),
          1.25,
          CABINET.maxCableLength,
        );

        if (winchDir !== 0) {
          const manualSpeed = 1.9;
          this.cableLength = THREE.MathUtils.clamp(
            this.cableLength + winchDir * manualSpeed * dt,
            CABINET.minCableLength,
            maxManualCable,
          );
          if (winchDir > 0) {
            this.claw.setLedColor(0xfbbf24, 1.7);
          } else {
            this.claw.setLedColor(0x00e5ff, 1.55);
          }
        } else if (this.cableLength > maxManualCable + 0.08) {
          // Gently ride over taller capsules if player steers sideways while lowered
          this.cableLength = THREE.MathUtils.lerp(this.cableLength, maxManualCable, dt * 6);
        }

        // Slightly gentler horizontal speed when claw is lowered near capsules
        const loweredFactor = this.cableLength > CABINET.minCableLength + 0.35 ? 0.72 : 1.0;
        const targetVx = ix * GANTRY_MAX_SPEED * loweredFactor;
        const targetVz = iz * GANTRY_MAX_SPEED * loweredFactor;
        const step = GANTRY_ACCEL * dt;
        this.clawVx += THREE.MathUtils.clamp(targetVx - this.clawVx, -step, step);
        this.clawVz += THREE.MathUtils.clamp(targetVz - this.clawVz, -step, step);

        this.clawX = THREE.MathUtils.clamp(
          this.clawX + this.clawVx * dt,
          CABINET.clawMinX,
          CABINET.clawMaxX,
        );
        this.clawZ = THREE.MathUtils.clamp(
          this.clawZ + this.clawVz * dt,
          CABINET.clawMinZ,
          CABINET.clawMaxZ,
        );

        // Zero velocity cleanly at rail stops (creates authentic slight pendulum kick!)
        if (this.clawX <= CABINET.clawMinX || this.clawX >= CABINET.clawMaxX) this.clawVx *= 0.2;
        if (this.clawZ <= CABINET.clawMinZ || this.clawZ >= CABINET.clawMaxZ) this.clawVz *= 0.2;

        this.openAmount = THREE.MathUtils.lerp(this.openAmount, 0.88, dt * 7);
        break;
      }

      case 'DROPPING': {
        this.clawVx *= 0.82;
        this.clawVz *= 0.82;
        this.openAmount = THREE.MathUtils.lerp(this.openAmount, 0.96, dt * 10);
        this.cableLength += DROP_SPEED * dt;

        if (this.cableLength >= this.dropTargetCable) {
          this.cableLength = this.dropTargetCable;
          this.addTrauma(0.18);
          this.audio.playSolenoidClamp(true);
          this.setPhase('CLOSING');
        }
        break;
      }

      case 'CLOSING': {
        this.clawVx *= 0.75;
        this.clawVz *= 0.75;
        // Ease-out snappy prong clamp
        const t = THREE.MathUtils.clamp(this.phaseTime / 0.42, 0, 1);
        const eased = 1 - Math.pow(1 - t, 3);
        this.openAmount = THREE.MathUtils.lerp(0.96, 0.04, eased);

        if (this.phaseTime >= 0.48) {
          this.claw.root.position.set(this.clawX, CABINET.gantryY, this.clawZ);
          this.claw.setCableLength(this.cableLength);
          this.claw.setOpenAmount(this.openAmount);
          const pocket = this.claw.getPocketWorldPosition(this.tmpPocket);
          const cand = this.physics.findGrabCandidate(pocket);

          if (cand && cand.accuracy > 0.14) {
            this.physics.attachGrabbedCapsule(cand.capsule, pocket);
            this.grabbedPrize = cand.capsule.prize;
            this.addTrauma(0.22);

            // Admin-tuned Grip Strength + Skill Alignment -> slip probability
            const grip01 = THREE.MathUtils.clamp(this.config.gripStrength / 100, 0, 1);
            let slipChance: number;
            if (grip01 >= 0.99) {
              slipChance = 0; // 100% Guaranteed Booth Win Mode
            } else {
              const baseSlip =
                cand.accuracy >= 0.56 ? 0.1 : cand.accuracy >= 0.34 ? 0.42 : 0.78;
              // Scale slip cleanly by grip strength (grip 82% ≈ balanced, grip 20% = hard arcade)
              slipChance = THREE.MathUtils.clamp(baseSlip * (1.85 - grip01 * 1.75), 0.02, 0.96);
            }
            this.pendingSlip = Math.random() < slipChance;
            this.slipTriggerCable = THREE.MathUtils.lerp(
              CABINET.minCableLength + 0.35,
              this.cableLength - 0.35,
              Math.random(),
            );
          } else {
            this.grabbedPrize = null;
            this.pendingSlip = false;
          }

          this.setPhase('LIFTING');
        }
        break;
      }

      case 'LIFTING': {
        this.clawVx *= 0.85;
        this.clawVz *= 0.85;
        const hasGrab = this.physics.getGrabbedCapsule() !== null;
        // Slightly slower, weighty winch speed when hoisting a capsule
        const speed = hasGrab ? LIFT_SPEED * 0.86 : LIFT_SPEED * 1.15;
        this.cableLength = Math.max(CABINET.minCableLength, this.cableLength - speed * dt);

        // Suspenseful mid-air slip for glancing edge grabs!
        if (hasGrab && this.pendingSlip && this.cableLength <= this.slipTriggerCable) {
          this.pendingSlip = false;
          this.physics.releaseGrabbedCapsule(
            new THREE.Vector3(this.swingVx * 0.5, -0.35, this.swingVz * 0.5),
          );
          this.grabbedPrize = null;
          this.openAmount = 0.28;
          this.claw.setLedColor(0xff3355, 3.2);
          this.slipFlashTimer = 1.2;
          this.addTrauma(0.26);
          this.audio.playSlip();
          this.callbacks.onMiss?.('slipped');
        }

        if (this.cableLength <= CABINET.minCableLength + 0.01) {
          this.cableLength = CABINET.minCableLength;
          if (this.physics.getGrabbedCapsule()) {
            this.setPhase('CARRYING');
          } else {
            if (this.slipFlashTimer <= 0) {
              this.audio.playSlip();
              this.callbacks.onMiss?.('empty');
            }
            this.setPhase('RETURNING');
          }
        }
        break;
      }

      case 'CARRYING': {
        // Glide smoothly over the acrylic divider to the illuminated drop chute
        const dx = CABINET.chuteCenterX - this.clawX;
        const dz = CABINET.chuteCenterZ - this.clawZ;
        const dist = Math.hypot(dx, dz);

        if (dist > 0.03) {
          const desiredSpeed = Math.min(CARRY_SPEED, dist * 4.5);
          const tvx = (dx / dist) * desiredSpeed;
          const tvz = (dz / dist) * desiredSpeed;
          const step = GANTRY_ACCEL * 0.65 * dt;
          this.clawVx += THREE.MathUtils.clamp(tvx - this.clawVx, -step, step);
          this.clawVz += THREE.MathUtils.clamp(tvz - this.clawVz, -step, step);
          this.clawX += this.clawVx * dt;
          this.clawZ += this.clawVz * dt;
        } else {
          this.clawVx *= 0.6;
          this.clawVz *= 0.6;
          if (this.phaseTime > 0.22) {
            this.audio.playSolenoidClamp(false);
            // Only capsules released here over the chute are eligible to trigger a win reveal!
            this.physics.releaseGrabbedCapsule(new THREE.Vector3(0, -0.5, 0), true);
            this.setPhase('RELEASING');
          }
        }
        break;
      }

      case 'RELEASING': {
        this.clawVx *= 0.8;
        this.clawVz *= 0.8;
        this.openAmount = THREE.MathUtils.lerp(this.openAmount, 0.92, dt * 11);
        if (this.phaseTime >= 0.35) {
          this.chuteWaitTimer = 0;
          this.setPhase('CHUTE_WAIT');
        }
        break;
      }

      case 'CHUTE_WAIT': {
        this.clawVx *= 0.85;
        this.clawVz *= 0.85;
        this.chuteWaitTimer += dt;
        // Fallback safety in case capsule bounced off divider lip back into pit
        if (this.chuteWaitTimer > 2.4) {
          this.physics.clearWinEligibility();
          this.audio.playSlip();
          this.callbacks.onMiss?.('slipped');
          this.setPhase('RETURNING');
        }
        break;
      }

      case 'REVEAL': {
        this.clawVx *= 0.85;
        this.clawVz *= 0.85;
        break;
      }

      case 'RETURNING': {
        this.openAmount = THREE.MathUtils.lerp(this.openAmount, 0.85, dt * 8);
        this.cableLength = THREE.MathUtils.lerp(this.cableLength, CABINET.minCableLength, dt * 6);
        const dx = CABINET.homeX - this.clawX;
        const dz = CABINET.homeZ - this.clawZ;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.04) {
          const speed = Math.min(CARRY_SPEED * 1.15, dist * 5.0);
          const tvx = (dx / dist) * speed;
          const tvz = (dz / dist) * speed;
          const step = GANTRY_ACCEL * 0.8 * dt;
          this.clawVx += THREE.MathUtils.clamp(tvx - this.clawVx, -step, step);
          this.clawVz += THREE.MathUtils.clamp(tvz - this.clawVz, -step, step);
          this.clawX += this.clawVx * dt;
          this.clawZ += this.clawVz * dt;
        } else {
          this.clawVx = 0;
          this.clawVz = 0;
          this.setPhase('IDLE');
        }
        break;
      }
    }

    // Damped 2-axis pendulum swing physics driven by gantry acceleration
    const ax = (this.clawVx - prevVx) / dt;
    const az = (this.clawVz - prevVz) / dt;
    const L = Math.max(0.75, this.cableLength + 0.35);
    const omega2 = 9.81 / L;
    const damping = 3.6;

    const swingAccX = -omega2 * Math.sin(this.swingX) - damping * this.swingVx + (ax / L) * 0.42;
    const swingAccZ = -omega2 * Math.sin(this.swingZ) - damping * this.swingVz - (az / L) * 0.42;
    this.swingVx += swingAccX * dt;
    this.swingVz += swingAccZ * dt;
    this.swingX = THREE.MathUtils.clamp(this.swingX + this.swingVx * dt, -0.28, 0.28);
    this.swingZ = THREE.MathUtils.clamp(this.swingZ + this.swingVz * dt, -0.28, 0.28);

    // Prevent pendulum sway from swinging prongs into the acrylic divider or glass walls
    const isPitPhase =
      this.phase === 'IDLE' || this.phase === 'DROPPING' || this.phase === 'CLOSING' || this.phase === 'LIFTING';
    if (isPitPhase) {
      const armLen = this.cableLength + 0.82;
      const prongMarginX = 0.43;
      const prongMarginZ = 0.47;
      // Positive swingX rotates pendulum bottom toward +X (rotation.z = +swingX => sin(swingX) * (+armLen))
      const maxSwingPosX = Math.max(0.02, (CABINET.maxX - prongMarginX - this.clawX) / armLen);
      const maxSwingNegX = Math.max(0.02, (this.clawX - (CABINET.chuteWallX + 0.03 + prongMarginX)) / armLen);
      if (this.swingX > maxSwingPosX) {
        this.swingX = maxSwingPosX;
        this.swingVx = Math.min(0, this.swingVx);
      } else if (this.swingX < -maxSwingNegX) {
        this.swingX = -maxSwingNegX;
        this.swingVx = Math.max(0, this.swingVx);
      }

      // Positive swingZ rotates pendulum bottom toward -Z (rotation.x = +swingZ => -sin(swingZ) * armLen)
      const maxSwingNegZ = Math.max(0.02, (CABINET.maxZ - prongMarginZ - this.clawZ) / armLen);
      const maxSwingPosZ = Math.max(0.02, (this.clawZ - (CABINET.minZ + prongMarginZ)) / armLen);
      if (this.swingZ > maxSwingPosZ) {
        this.swingZ = maxSwingPosZ;
        this.swingVz = Math.min(0, this.swingVz);
      } else if (this.swingZ < -maxSwingNegZ) {
        this.swingZ = -maxSwingNegZ;
        this.swingVz = Math.max(0, this.swingVz);
      }
    }

    // Update Three.js claw transform so physics kinematic colliders match exact world prongs
    this.claw.root.position.set(this.clawX, CABINET.gantryY, this.clawZ);
    this.claw.pendulum.rotation.set(this.swingZ, 0, this.swingX);
    this.claw.setCableLength(this.cableLength);
    this.claw.setOpenAmount(this.openAmount);

    // Sync kinematic Rapier colliders to live claw geometry
    this.claw.getProngTipWorldPositions(this.tmpTips);
    this.claw.head.getWorldPosition(this.tmpHubPos);
    this.claw.head.getWorldQuaternion(this.tmpHubQuat);
    this.tmpHubPos.y -= 0.25;

    const disableProngs =
      this.physics.getGrabbedCapsule() !== null ||
      this.phase === 'RELEASING' ||
      this.phase === 'CHUTE_WAIT';
    this.physics.updateClawColliders(this.tmpTips, this.tmpHubPos, this.tmpHubQuat, disableProngs);

    // Keep gripped capsule coupled smoothly inside the 3 closed prongs with micro wobble
    if (this.physics.getGrabbedCapsule()) {
      const pocket = this.claw.getPocketWorldPosition(this.tmpPocket);
      const wobble = this.pendingSlip ? Math.sin(this.elapsed * 26) * 0.08 : Math.sin(this.elapsed * 9) * 0.015;
      this.physics.updateGrabbedCapsule(pocket, this.tmpHubQuat, wobble);
    }

    // Step Rapier3D physics
    this.physics.stepFixed();

    // Update procedural motor & winch audio channels
    const gantrySpeed01 = Math.hypot(this.clawVx, this.clawVz) / GANTRY_MAX_SPEED;
    this.audio.setMotorSpeed(gantrySpeed01);
    const cableVel = (this.cableLength - prevCable) / dt;
    this.audio.setWinchVelocity(cableVel / DROP_SPEED);
  }

  private updateVisuals(dt: number, alpha: number): void {
    // Sync overhead motorized gantry bridge & trolley
    this.cabinet.updateGantry(this.clawX, this.clawZ);

    // Living neon strips & drifting micro dust motes
    const highlight =
      this.phase === 'REVEAL' ? 1.0 : this.phase === 'CARRYING' || this.phase === 'CLOSING' ? 0.45 : 0.0;
    this.cabinet.updateAtmosphere(this.elapsed, highlight);

    // Soft target reticle tracking directly beneath claw onto the pile surface
    const reticleVisible = this.phase === 'IDLE' || this.phase === 'DROPPING';
    this.cabinet.targetReticle.visible = reticleVisible;
    if (reticleVisible) {
      const surfY = this.physics.samplePileSurfaceY(this.clawX, this.clawZ);
      this.cabinet.targetReticle.position.set(this.clawX, surfY + 0.03, this.clawZ);
      const pulse = 1 + Math.sin(this.elapsed * 5.2) * 0.06;
      this.cabinet.targetReticle.scale.set(pulse, 1, pulse);
    }

    // Interpolate all Rapier capsule meshes for buttery-smooth 60-144Hz motion
    for (const vis of this.capsuleVisuals.values()) {
      const { entity, mesh } = vis;
      if (entity.consumed) continue;
      this.tmpVec.lerpVectors(entity.prevPos, entity.currPos, alpha);
      this.tmpQuat.slerpQuaternions(entity.prevQuat, entity.currQuat, alpha);
      mesh.position.copy(this.tmpVec);
      mesh.quaternion.copy(this.tmpQuat);
    }

    // Dynamic portrait-first framing (9:16 kiosk frames both neon corner pillars cleanly)
    const aspect = this.camera.aspect;
    const isPortrait = aspect < 0.85;
    const baseDistZ = isPortrait ? 6.45 : 4.95;

    if (this.cameraMode === 'front') {
      const followX = (this.clawX - 0.15) * (isPortrait ? 0.14 : 0.18);
      const zoomBias =
        this.phase === 'CLOSING' || this.phase === 'LIFTING'
          ? -0.35
          : this.phase === 'CARRYING' || this.phase === 'RELEASING'
            ? -0.2
            : 0;
      const lookY =
        this.phase === 'DROPPING' || this.phase === 'CLOSING'
          ? 1.48
          : this.phase === 'CARRYING'
            ? 2.28
            : 1.98;

      this.tmpCamTargetPos.set(0.04 + followX, 2.38, baseDistZ + zoomBias);
      this.tmpCamTargetLook.set(0.02 + followX * 0.5, lookY, 0.0);
    } else {
      // Side-check 3/4 view peering cleanly through the right glass wall (past the front-right pillar)
      this.tmpCamTargetPos.set(4.55, 2.36, isPortrait ? 2.65 : 1.75);
      this.tmpCamTargetLook.set(0.28, 1.72, this.clawZ * 0.35);
    }

    const camEase = 1 - Math.exp(-dt * 4.5);
    this.camPos.lerp(this.tmpCamTargetPos, camEase);
    this.camLook.lerp(this.tmpCamTargetLook, camEase);

    // Trauma-based camera micro-shake (decays on real time, snaps cleanly to zero)
    let sx = 0;
    let sy = 0;
    if (this.trauma > 0) {
      this.trauma = Math.max(0, this.trauma - dt * 1.9);
      this.shakeTime += dt * 36;
      const s = this.trauma * this.trauma * 0.065;
      sx = Math.sin(this.shakeTime * 1.7) * s;
      sy = Math.sin(this.shakeTime * 2.3) * s;
    }

    this.camera.position.set(this.camPos.x + sx, this.camPos.y + sy, this.camPos.z);
    this.camera.lookAt(this.camLook);
  }

  private handleResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    const aspect = w / h;
    // Slightly wider FOV on tall portrait kiosk screens so cabinet pillars frame edge-to-edge
    this.camera.fov = aspect < 0.78 ? 49 : 42;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  public dispose(): void {
    this.disposed = true;
    this.renderer.setAnimationLoop(null);
    this.timer.dispose();
    window.removeEventListener('resize', this.handleResize);
    this.resizeObserver?.disconnect();
    this.cabinet?.dispose();
    this.claw?.dispose();
    this.capsuleGeo?.dispose();
    for (const mat of this.capsuleMaterials.values()) {
      mat.map?.dispose();
      mat.bumpMap?.dispose();
      mat.dispose();
    }
    this.envTexture?.dispose();
    this.physics.dispose();
    this.audio.dispose();
    this.renderer.dispose();
  }
}
