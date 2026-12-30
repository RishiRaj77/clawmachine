import * as THREE from 'three';
import { CABINET } from './constants';
import { buildCabinet, type CabinetRig } from './cabinet';
import { buildClawRig, type ClawRig } from './claw';
import { ClawPhysics, type CapsuleEntity } from './physics';
import { ClawAudio } from './audio';
import { createCabinetEnvironment, createCapsuleTexture } from './textures';
import { PRIZES, generateClaimCode, type PrizeDef } from '../shared/prizes';
import { createDefaultConfig, getEffectivePrizes, type MachineConfig } from '../shared/config';
import type { MachinePhase, WinRecord } from '../shared/protocol';
import type { CameraViewMode, DisplayMode, MachineCallbacks, MachineSnapshot } from './types';

const FIXED_DT = 1 / 60;
const GANTRY_MAX_SPEED = 2.15;
const GANTRY_ACCEL = 9.5;
const DROP_SPEED = 2.35;
const LIFT_SPEED = 1.65;
const CARRY_SPEED = 1.78;
const MAX_INSTANCES_PER_COLOR = 80;

export class ClawMachineApp {
  public readonly renderer: THREE.WebGLRenderer;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly audio = new ClawAudio();
  public readonly displayMode: DisplayMode;

  private readonly physics = new ClawPhysics();
  private readonly timer = new THREE.Timer();
  private readonly container: HTMLElement;
  private readonly callbacks: MachineCallbacks;
  private resizeObserver: ResizeObserver | null = null;

  private cabinet!: CabinetRig;
  private claw!: ClawRig;
  private envTexture: THREE.Texture | null = null;
  private capsuleGeo!: THREE.SphereGeometry;
  private capsuleMaterials = new Map<string, THREE.MeshStandardMaterial>();
  private capsuleBatches = new Map<string, THREE.InstancedMesh>();
  private batchCounts = new Map<string, number>();

  // Adaptive DPR zero-lag performance governor
  private currentDpr = 1;
  private emaFrameMs = 16.6;
  private slowFrameStreak = 0;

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

  // Pendulum swing physics
  private swingX = 0;
  private swingZ = 0;
  private swingVx = 0;
  private swingVz = 0;

  // Grab & slip state
  private pendingSlip = false;
  private slipTriggerCable = 1.8;
  private droppedOverChute = false;
  private grabbedPrize: PrizeDef | null = null;
  private lastWin: WinRecord | null = null;
  private chuteWaitTimer = 0;
  private slipFlashTimer = 0;

  // Input state
  private inputX = 0;
  private inputZ = 0;
  private remoteX = 0;
  private remoteZ = 0;
  private localWinch = 0;
  private remoteWinch = 0;

  // Camera & Game Feel
  private cameraMode: CameraViewMode = 'front';
  private camPos = new THREE.Vector3(0.06, 2.38, 5.25);
  private camLook = new THREE.Vector3(0.02, 1.85, 0.0);
  private trauma = 0;
  private shakeTime = 0;
  private reduceMotion = false;
  private elapsed = 0;
  private accumulator = 0;

  // Reusable scratch objects (zero per-frame GC allocations)
  private readonly tmpTips = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  private readonly tmpHubPos = new THREE.Vector3();
  private readonly tmpHubQuat = new THREE.Quaternion();
  private readonly tmpPocket = new THREE.Vector3();
  private readonly tmpCamTargetPos = new THREE.Vector3();
  private readonly tmpCamTargetLook = new THREE.Vector3();
  private readonly tmpVec = new THREE.Vector3();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpMat4 = new THREE.Matrix4();
  private readonly unitScale = new THREE.Vector3(1, 1, 1);

  private disposed = false;

  constructor(
    container: HTMLElement,
    callbacks: MachineCallbacks = {},
    displayMode: DisplayMode = 'holobox',
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.displayMode = displayMode;

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      stencil: false,
    });

    const initW = container.clientWidth || window.innerWidth;
    const initH = Math.max(1, container.clientHeight || window.innerHeight);
    const maxDim = Math.max(initW, initH);
    this.currentDpr = Math.min(window.devicePixelRatio || 1, maxDim >= 1800 ? 1.0 : 1.5);
    this.renderer.setPixelRatio(this.currentDpr);
    this.renderer.setSize(initW, initH);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = displayMode === 'holotube' ? 1.04 : 1.0;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    if (displayMode === 'holotube') {
      // Pure optical #000000 void for transparent cylindrical Holotube displays
      this.scene.background = new THREE.Color(0x000000);
      this.scene.fog = null;
    } else {
      // Deeper atmospheric perspective fog inside Holobox cavity so rear recess separates from foreground
      this.scene.background = new THREE.Color(0x0b0610);
      this.scene.fog = new THREE.FogExp2(0x0d0613, 0.068);
    }

    const aspect = initW / initH;
    this.camera = new THREE.PerspectiveCamera(42, aspect, 0.1, 35);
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

    this.cabinet = buildCabinet(this.displayMode);
    this.scene.add(this.cabinet.group);

    this.claw = buildClawRig();
    this.claw.root.position.set(this.clawX, CABINET.gantryY, this.clawZ);
    this.scene.add(this.claw.root);

    this.buildCapsuleBatches(this.config.ballRadius);

    await this.physics.init({
      ballCount: this.config.ballCount,
      ballRadius: this.config.ballRadius,
      prizes: getEffectivePrizes(this.config),
    });

    this.physics.onImpact((intensity) => {
      this.audio.playCapsuleClink(intensity);
    });

    this.physics.onChuteWin((capsule) => {
      this.handleCapsuleWon(capsule);
    });

    this.syncCapsuleInstances(1);
    this.handleResize();
    this.startLoop();
  }

  private buildCapsuleBatches(radius: number): void {
    // 24x16 segments = 50% fewer triangles than 32x24, indistinguishable under clearcoat IBL
    this.capsuleGeo?.dispose();
    this.capsuleGeo = new THREE.SphereGeometry(radius, 24, 16);

    if (this.capsuleMaterials.size === 0) {
      for (const prize of PRIZES) {
        const { map, bumpMap } = createCapsuleTexture(prize.capsuleHex);
        // Natural tactile satin-matte gachapon plastic (no harsh wet mirror clearcoat glare & faster GPU!)
        const mat = new THREE.MeshStandardMaterial({
          map,
          bumpMap,
          bumpScale: 0.009,
          roughness: 0.44,
          metalness: 0.02,
          envMapIntensity: 0.55,
        });
        this.capsuleMaterials.set(prize.id, mat);
      }
    }

    // Create 1 InstancedMesh per prize color (max 8 draw calls instead of 52+)
    for (const oldBatch of this.capsuleBatches.values()) {
      this.scene.remove(oldBatch);
      oldBatch.dispose();
    }
    this.capsuleBatches.clear();

    for (const prize of PRIZES) {
      const mat = this.capsuleMaterials.get(prize.id)!;
      const batch = new THREE.InstancedMesh(this.capsuleGeo, mat, MAX_INSTANCES_PER_COLOR);
      batch.castShadow = true;
      batch.receiveShadow = true;
      batch.count = 0;
      batch.frustumCulled = false; // Capsules live inside camera view; avoids stale bounding-sphere culling
      batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.scene.add(batch);
      this.capsuleBatches.set(prize.id, batch);
      this.batchCounts.set(prize.id, 0);
    }
  }

  public applyConfig(next: MachineConfig, respawnPit = false): void {
    const needsGeoRebuild = Math.abs(next.ballRadius - this.config.ballRadius) > 0.001;
    this.config = next;
    const effective = getEffectivePrizes(next);
    this.physics.setActivePrizes(effective);

    if (respawnPit || needsGeoRebuild) {
      if (needsGeoRebuild) {
        this.buildCapsuleBatches(next.ballRadius);
      }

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

      this.syncCapsuleInstances(1);
    } else {
      const byId = new Map(effective.map((p) => [p.id, p]));
      for (const entity of this.physics.capsules) {
        const updated = byId.get(entity.prize.id);
        if (updated) entity.prize = { ...updated };
      }
    }
  }

  private rebuildEnvironment(): void {
    this.envTexture?.dispose();
    this.envTexture = createCabinetEnvironment(this.renderer, this.displayMode);
    this.scene.environment = this.envTexture;
    this.scene.environmentIntensity = this.displayMode === 'holotube' ? 0.78 : 0.7;
  }

  private setupLighting(): void {
    const isTube = this.displayMode === 'holotube';

    // Sculptural lower hemisphere fill so inter-ball crevices & undersides hold rich 3D shadow depth
    const hemi = new THREE.HemisphereLight(
      isTube ? 0xfff5f8 : 0xfff2f6,
      isTube ? 0x0a040e : 0x120818,
      isTube ? 0.42 : 0.48,
    );
    this.scene.add(hemi);

    // Angled top-front-right directional key light casting live 3D shadows across capsules AND deep back wall!
    const key = new THREE.DirectionalLight(0xfffaf8, isTube ? 2.85 : 2.75);
    key.position.set(1.95, 5.4, 4.45);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.radius = 2.4;
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = 0.022;
    const cam = key.shadow.camera;
    cam.near = 1.4;
    cam.far = 14.5;
    cam.left = -2.2;
    cam.right = 2.2;
    cam.top = 3.2;
    cam.bottom = -1.1;
    this.scene.add(key);

    // Soft dual Myntra rim lights (Magenta left, Coral right) separating 3D silhouettes from deep cavity
    const rimLeft = new THREE.DirectionalLight(0xff3f6c, isTube ? 1.35 : 1.05);
    rimLeft.position.set(-3.2, 3.8, -2.8);
    this.scene.add(rimLeft);

    const rimRight = new THREE.DirectionalLight(0xff7a45, isTube ? 1.05 : 0.8);
    rimRight.position.set(3.4, 3.2, -2.4);
    this.scene.add(rimRight);
  }

  private syncCapsuleInstances(alpha: number): void {
    for (const id of this.batchCounts.keys()) {
      this.batchCounts.set(id, 0);
    }

    const fallbackId = PRIZES[0].id;
    for (const entity of this.physics.capsules) {
      if (entity.consumed) continue;
      const pid = this.capsuleBatches.has(entity.prize.id) ? entity.prize.id : fallbackId;
      const batch = this.capsuleBatches.get(pid)!;
      const idx = this.batchCounts.get(pid)!;
      if (idx >= MAX_INSTANCES_PER_COLOR) continue;

      this.tmpVec.lerpVectors(entity.prevPos, entity.currPos, alpha);
      this.tmpQuat.slerpQuaternions(entity.prevQuat, entity.currQuat, alpha);
      this.tmpMat4.compose(this.tmpVec, this.tmpQuat, this.unitScale);
      batch.setMatrixAt(idx, this.tmpMat4);
      this.batchCounts.set(pid, idx + 1);
    }

    for (const [pid, batch] of this.capsuleBatches.entries()) {
      const count = this.batchCounts.get(pid) ?? 0;
      batch.count = count;
      if (count > 0) {
        batch.instanceMatrix.needsUpdate = true;
      }
    }
  }

  // --- Public Controls API ---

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
    // Keep symmetric receding right wall visible in Front View, hide cleanly in Side View!
    this.cabinet.setSideWallVisible(this.cameraMode === 'front');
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

    // Skill-stop: tapping CLAMP mid-descent closes prongs right at current height
    if (this.phase === 'DROPPING') {
      this.addTrauma(0.16);
      this.audio.playSolenoidClamp(true);
      this.setPhase('CLOSING');
      return true;
    }

    // Full manual DROP: tapping DROP while carrying opens prongs immediately wherever player aimed
    if (this.phase === 'CARRYING') {
      this.audio.playSolenoidClamp(false);
      this.addTrauma(0.12);
      const overChute = this.clawX < CABINET.chuteWallX - 0.06;
      this.droppedOverChute = overChute;
      this.tmpVec.set(this.clawVx * 0.25, -0.45, this.clawVz * 0.25);
      this.physics.releaseGrabbedCapsule(this.tmpVec, overChute);
      this.grabbedPrize = null;
      this.setPhase('RELEASING');
      return true;
    }

    if (this.phase !== 'IDLE') return false;
    if (this.credits <= 0) {
      if (!this.config.freePlay) return false;
      this.credits = 10;
    }

    // If claw is parked over the left chute, gently nudge player to move over balls first
    if (this.clawX < CABINET.chuteWallX + 0.15) return false;

    if (!this.config.freePlay) {
      this.credits -= 1;
    }
    this.attempts += 1;
    this.callbacks.onStatsChange?.(this.credits, this.wins, this.attempts);

    this.audio.playButtonPress();
    this.addTrauma(0.14);

    if (this.cableLength > CABINET.minCableLength + 0.35) {
      this.audio.playSolenoidClamp(true);
      this.setPhase('CLOSING');
      return true;
    }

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
        this.claw.setLedColor(0xff3f6c, 1.65);
        break;
      case 'DROPPING':
        this.claw.setLedColor(0xfdb813, 1.8);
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
        this.claw.setLedColor(0xff6b35, 1.85);
        break;
      case 'REVEAL':
        this.claw.setLedColor(0xfdb813, 2.1);
        break;
      case 'RETURNING':
        this.claw.setLedColor(0xff3f6c, 1.55);
        break;
    }

    this.callbacks.onPhaseChange?.(next);
  }

  private addTrauma(amount: number): void {
    if (this.reduceMotion) return;
    this.trauma = Math.min(1, this.trauma + amount);
  }

  private handleCapsuleWon(capsule: CapsuleEntity): void {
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

    this.physics.consumeCapsule(capsule);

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
      this.physics.spawnCapsule(x, 2.5 + i * 0.48, z);
    }
  }

  private updatePerfGovernor(frameDt: number): void {
    if (document.hidden || frameDt <= 0 || frameDt > 0.08) return;
    const ms = frameDt * 1000;
    this.emaFrameMs = this.emaFrameMs * 0.94 + ms * 0.06;

    if (this.emaFrameMs > 20.5) {
      this.slowFrameStreak++;
      if (this.slowFrameStreak >= 90 && this.currentDpr > 0.75) {
        this.slowFrameStreak = 0;
        this.currentDpr = Math.max(0.75, Number((this.currentDpr - 0.2).toFixed(2)));
        this.renderer.setPixelRatio(this.currentDpr);
        this.emaFrameMs = 16.6;
      }
    } else {
      this.slowFrameStreak = Math.max(0, this.slowFrameStreak - 1);
    }
  }

  private startLoop(): void {
    this.renderer.setAnimationLoop(() => {
      if (this.disposed) return;
      this.timer.update();
      const frameDt = Math.min(Math.max(this.timer.getDelta(), 0), 0.1);
      this.elapsed += frameDt;
      this.updatePerfGovernor(frameDt);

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
        this.claw.setLedColor(0xff3f6c, 1.65);
      }
    }

    const prevVx = this.clawVx;
    const prevVz = this.clawVz;
    const prevCable = this.cableLength;
    // Cable length at or below which held capsule & prongs safely clear the acrylic chute divider wall
    const dividerClearCable = 1.32;
    const chuteMinX = CABINET.chuteCenterX - 0.14;

    switch (this.phase) {
      case 'IDLE': {
        let ix = Math.abs(this.remoteX) > 0.05 ? this.remoteX : this.inputX;
        let iz = Math.abs(this.remoteZ) > 0.05 ? this.remoteZ : this.inputZ;

        const mag = Math.hypot(ix, iz);
        if (mag > 1) {
          ix /= mag;
          iz /= mag;
        }

        const winchDir = this.remoteWinch !== 0 ? this.remoteWinch : this.localWinch;
        const overChuteZone = this.clawX < CABINET.clawMinX - 0.02;
        const surfaceY = this.physics.samplePileSurfaceY(this.clawX, this.clawZ);
        const maxManualCable = overChuteZone
          ? dividerClearCable
          : THREE.MathUtils.clamp(
              CABINET.gantryY - Math.max(CABINET.floorY + 1.02, surfaceY + 0.54),
              1.25,
              CABINET.maxCableLength,
            );

        if (winchDir !== 0) {
          const manualSpeed = 1.95;
          this.cableLength = THREE.MathUtils.clamp(
            this.cableLength + winchDir * manualSpeed * dt,
            CABINET.minCableLength,
            maxManualCable,
          );
          if (winchDir > 0) {
            this.claw.setLedColor(0xfdb813, 1.75);
          } else {
            this.claw.setLedColor(0xff3f6c, 1.65);
          }
        } else if (this.cableLength > maxManualCable + 0.08) {
          this.cableLength = THREE.MathUtils.lerp(this.cableLength, maxManualCable, dt * 6);
        }

        const loweredFactor = this.cableLength > CABINET.minCableLength + 0.35 ? 0.72 : 1.0;
        const targetVx = ix * GANTRY_MAX_SPEED * loweredFactor;
        const targetVz = iz * GANTRY_MAX_SPEED * loweredFactor;
        const step = GANTRY_ACCEL * dt;
        this.clawVx += THREE.MathUtils.clamp(targetVx - this.clawVx, -step, step);
        this.clawVz += THREE.MathUtils.clamp(targetVz - this.clawVz, -step, step);

        const minX = this.cableLength <= dividerClearCable ? chuteMinX : CABINET.clawMinX;
        this.clawX = THREE.MathUtils.clamp(this.clawX + this.clawVx * dt, minX, CABINET.clawMaxX);
        this.clawZ = THREE.MathUtils.clamp(
          this.clawZ + this.clawVz * dt,
          CABINET.clawMinZ,
          CABINET.clawMaxZ,
        );

        if (this.clawX <= minX || this.clawX >= CABINET.clawMaxX) this.clawVx *= 0.2;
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

            const grip01 = THREE.MathUtils.clamp(this.config.gripStrength / 100, 0, 1);
            let slipChance: number;
            if (grip01 >= 0.99) {
              slipChance = 0;
            } else {
              const baseSlip =
                cand.accuracy >= 0.56 ? 0.1 : cand.accuracy >= 0.34 ? 0.42 : 0.78;
              slipChance = THREE.MathUtils.clamp(baseSlip * (1.85 - grip01 * 1.75), 0.02, 0.96);
            }
            this.pendingSlip = Math.random() < slipChance;
            this.slipTriggerCable = THREE.MathUtils.lerp(
              CABINET.minCableLength + 0.35,
              Math.max(CABINET.minCableLength + 0.45, this.cableLength - 0.35),
              Math.random(),
            );
            // Hand 100% manual hoist, carry & drop control straight to the player!
            this.setPhase('CARRYING');
          } else {
            this.grabbedPrize = null;
            this.pendingSlip = false;
            this.audio.playSlip();
            this.callbacks.onMiss?.('empty');
            this.setPhase('IDLE');
          }
        }
        break;
      }

      case 'CARRYING': {
        // Full player control: Joystick (X/Z) + UP/DOWN winch + manual DROP button!
        let ix = Math.abs(this.remoteX) > 0.05 ? this.remoteX : this.inputX;
        let iz = Math.abs(this.remoteZ) > 0.05 ? this.remoteZ : this.inputZ;
        const mag = Math.hypot(ix, iz);
        if (mag > 1) {
          ix /= mag;
          iz /= mag;
        }

        const winchDir = this.remoteWinch !== 0 ? this.remoteWinch : this.localWinch;
        const overChuteZone = this.clawX < CABINET.clawMinX - 0.02;
        const maxCarryCable = overChuteZone ? dividerClearCable : CABINET.maxCableLength;

        if (winchDir !== 0) {
          const hoistSpeed = winchDir < 0 ? LIFT_SPEED * 0.95 : 1.75;
          this.cableLength = THREE.MathUtils.clamp(
            this.cableLength + winchDir * hoistSpeed * dt,
            CABINET.minCableLength,
            maxCarryCable,
          );
        } else if (overChuteZone && this.cableLength > dividerClearCable) {
          this.cableLength = THREE.MathUtils.lerp(this.cableLength, dividerClearCable, dt * 8);
        }

        // Realistic mid-hoist slip if admin grip strength < 100% and grab was off-center
        if (
          this.physics.getGrabbedCapsule() &&
          this.pendingSlip &&
          winchDir < 0 &&
          this.cableLength <= this.slipTriggerCable
        ) {
          this.pendingSlip = false;
          this.tmpVec.set(this.swingVx * 0.5, -0.35, this.swingVz * 0.5);
          this.physics.releaseGrabbedCapsule(this.tmpVec);
          this.grabbedPrize = null;
          this.openAmount = 0.35;
          this.claw.setLedColor(0xff3355, 2.4);
          this.slipFlashTimer = 1.2;
          this.addTrauma(0.26);
          this.audio.playSlip();
          this.callbacks.onMiss?.('slipped');
          this.setPhase('IDLE');
          break;
        }

        const carrySpeed = this.cableLength > dividerClearCable ? CARRY_SPEED * 0.78 : CARRY_SPEED;
        const targetVx = ix * carrySpeed;
        const targetVz = iz * carrySpeed;
        const step = GANTRY_ACCEL * 0.75 * dt;
        this.clawVx += THREE.MathUtils.clamp(targetVx - this.clawVx, -step, step);
        this.clawVz += THREE.MathUtils.clamp(targetVz - this.clawVz, -step, step);

        // Unlock left travel across the acrylic divider once player hoists ball above divider height!
        const minX = this.cableLength <= dividerClearCable ? chuteMinX : CABINET.clawMinX;
        this.clawX = THREE.MathUtils.clamp(this.clawX + this.clawVx * dt, minX, CABINET.clawMaxX);
        this.clawZ = THREE.MathUtils.clamp(
          this.clawZ + this.clawVz * dt,
          CABINET.clawMinZ,
          CABINET.clawMaxZ,
        );

        if (this.clawX <= minX || this.clawX >= CABINET.clawMaxX) this.clawVx *= 0.25;
        if (this.clawZ <= CABINET.clawMinZ || this.clawZ >= CABINET.clawMaxZ) this.clawVz *= 0.25;

        this.openAmount = THREE.MathUtils.lerp(this.openAmount, 0.04, dt * 10);
        break;
      }

      case 'RELEASING': {
        this.clawVx *= 0.8;
        this.clawVz *= 0.8;
        this.openAmount = THREE.MathUtils.lerp(this.openAmount, 0.92, dt * 11);
        if (this.phaseTime >= 0.32) {
          if (this.droppedOverChute) {
            this.chuteWaitTimer = 0;
            this.setPhase('CHUTE_WAIT');
          } else {
            this.setPhase('IDLE');
          }
        }
        break;
      }

      case 'CHUTE_WAIT': {
        this.clawVx *= 0.85;
        this.clawVz *= 0.85;
        this.chuteWaitTimer += dt;
        if (this.chuteWaitTimer > 2.4) {
          this.physics.clearWinEligibility();
          this.audio.playSlip();
          this.callbacks.onMiss?.('slipped');
          this.setPhase('IDLE');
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

    // Damped 2-axis pendulum swing physics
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

    // Wall-aware pendulum sway clamp (respects acrylic divider when low, outer walls when high)
    const isActiveSteer =
      this.phase === 'IDLE' || this.phase === 'DROPPING' || this.phase === 'CLOSING' || this.phase === 'CARRYING';
    if (isActiveSteer) {
      const armLen = this.cableLength + 0.82;
      const prongMarginX = 0.43;
      const prongMarginZ = 0.47;
      const leftBarrierX =
        this.cableLength <= dividerClearCable ? CABINET.minX + 0.04 : CABINET.chuteWallX + 0.03;
      const maxSwingPosX = Math.max(0.02, (CABINET.maxX - prongMarginX - this.clawX) / armLen);
      const maxSwingNegX = Math.max(0.02, (this.clawX - (leftBarrierX + prongMarginX)) / armLen);
      if (this.swingX > maxSwingPosX) {
        this.swingX = maxSwingPosX;
        this.swingVx = Math.min(0, this.swingVx);
      } else if (this.swingX < -maxSwingNegX) {
        this.swingX = -maxSwingNegX;
        this.swingVx = Math.max(0, this.swingVx);
      }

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

    this.claw.root.position.set(this.clawX, CABINET.gantryY, this.clawZ);
    this.claw.pendulum.rotation.set(this.swingZ, 0, this.swingX);
    this.claw.setCableLength(this.cableLength);
    this.claw.setOpenAmount(this.openAmount);

    this.claw.getProngTipWorldPositions(this.tmpTips);
    this.claw.head.getWorldPosition(this.tmpHubPos);
    this.claw.head.getWorldQuaternion(this.tmpHubQuat);
    this.tmpHubPos.y -= 0.25;

    const disableProngs =
      this.physics.getGrabbedCapsule() !== null ||
      this.phase === 'RELEASING' ||
      this.phase === 'CHUTE_WAIT';
    this.physics.updateClawColliders(this.tmpTips, this.tmpHubPos, this.tmpHubQuat, disableProngs);

    if (this.physics.getGrabbedCapsule()) {
      const pocket = this.claw.getPocketWorldPosition(this.tmpPocket);
      const wobble = this.pendingSlip ? Math.sin(this.elapsed * 26) * 0.08 : Math.sin(this.elapsed * 9) * 0.015;
      this.physics.updateGrabbedCapsule(pocket, this.tmpHubQuat, wobble);
    }

    this.physics.stepFixed();

    const gantrySpeed01 = Math.hypot(this.clawVx, this.clawVz) / GANTRY_MAX_SPEED;
    this.audio.setMotorSpeed(gantrySpeed01);
    const cableVel = (this.cableLength - prevCable) / dt;
    this.audio.setWinchVelocity(cableVel / DROP_SPEED);
  }

  private updateVisuals(dt: number, alpha: number): void {
    this.cabinet.updateGantry(this.clawX, this.clawZ);

    const highlight =
      this.phase === 'REVEAL' ? 1.0 : this.phase === 'CARRYING' || this.phase === 'CLOSING' ? 0.45 : 0.0;
    this.cabinet.updateAtmosphere(this.elapsed, highlight);

    // Dynamic proximity shadow + target reticle beneath claw (sharper & tighter as claw approaches pile!)
    const surfY = this.physics.samplePileSurfaceY(this.clawX, this.clawZ);
    const clawBottomY = CABINET.gantryY - this.cableLength - 0.85;
    const heightGap = THREE.MathUtils.clamp(clawBottomY - surfY, 0, 2.8);
    const proximity01 = 1 - heightGap / 2.8;

    this.cabinet.clawShadow.position.set(this.clawX, surfY + 0.02, this.clawZ);
    const shadowScale = THREE.MathUtils.lerp(1.22, 0.68, proximity01);
    this.cabinet.clawShadow.scale.set(shadowScale, 1, shadowScale);
    (this.cabinet.clawShadow.material as THREE.MeshBasicMaterial).opacity = THREE.MathUtils.lerp(
      0.24,
      0.66,
      proximity01,
    );

    const reticleVisible = this.phase === 'IDLE' || this.phase === 'DROPPING' || this.phase === 'CARRYING';
    this.cabinet.targetReticle.visible = reticleVisible;
    if (reticleVisible) {
      this.cabinet.targetReticle.position.set(this.clawX, surfY + 0.032, this.clawZ);
      const pulse = THREE.MathUtils.lerp(1.06, 0.82, proximity01) + Math.sin(this.elapsed * 5.2) * 0.04;
      this.cabinet.targetReticle.scale.set(pulse, 1, pulse);
    }

    // Batch-sync all interpolated capsule poses into <= 8 InstancedMesh draw calls
    this.syncCapsuleInstances(alpha);

    // Anamorphic 1-point perspective depth framing (closer camera + wider FOV exposes receding side walls & coffers!)
    const aspect = this.camera.aspect;
    const isPortrait = aspect < 0.85;
    const isTube = this.displayMode === 'holotube';
    const baseDistZ = isTube
      ? isPortrait
        ? 8.2
        : 6.1
      : isPortrait
        ? 6.08
        : 4.65;

    if (this.cameraMode === 'front') {
      const followX = (this.clawX - 0.1) * (isPortrait ? 0.14 : 0.18);
      // Whisper-subtle continuous motion parallax triggers instant 3D window depth on flat 2D screens!
      const parallaxX = this.reduceMotion ? 0 : Math.sin(this.elapsed * 0.52) * 0.075;
      const parallaxY = this.reduceMotion ? 0 : Math.cos(this.elapsed * 0.37) * 0.028;
      const zoomBias =
        this.phase === 'CLOSING' || this.phase === 'LIFTING'
          ? -0.32
          : this.phase === 'CARRYING' || this.phase === 'RELEASING'
            ? -0.18
            : 0;
      const lookY =
        this.phase === 'DROPPING' || this.phase === 'CLOSING'
          ? 1.54
          : this.phase === 'CARRYING'
            ? 2.24
            : isTube
              ? 1.84
              : 1.82;

      this.tmpCamTargetPos.set(
        0.02 + followX + parallaxX,
        (isTube ? 2.42 : 2.38) + parallaxY,
        baseDistZ + zoomBias,
      );
      this.tmpCamTargetLook.set(0.02 + followX * 0.35, lookY, isTube ? 0.0 : -0.35);
    } else {
      this.tmpCamTargetPos.set(4.55, 2.36, isPortrait ? 2.7 : 1.8);
      this.tmpCamTargetLook.set(0.24, 1.74, this.clawZ * 0.35);
    }

    const camEase = 1 - Math.exp(-dt * 4.5);
    this.camPos.lerp(this.tmpCamTargetPos, camEase);
    this.camLook.lerp(this.tmpCamTargetLook, camEase);

    let sx = 0;
    let sy = 0;
    if (this.trauma > 0) {
      this.trauma = Math.max(0, this.trauma - dt * 1.9);
      this.shakeTime += dt * 36;
      const s = this.trauma * this.trauma * 0.06;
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
    const isTube = this.displayMode === 'holotube';
    // Wider anamorphic perspective FOV accentuates 1-point depth convergence on flat 2D screens!
    this.camera.fov = aspect < 0.78 ? (isTube ? 48 : 53) : isTube ? 42 : 46;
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
    for (const batch of this.capsuleBatches.values()) batch.dispose();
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
