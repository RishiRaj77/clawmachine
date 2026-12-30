import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { CABINET } from './constants';
import { PRIZES, type PrizeDef } from '../shared/prizes';
import { pickWeightedFromList } from '../shared/config';

export interface PitSpawnOptions {
  ballCount: number;
  ballRadius: number;
  prizes: PrizeDef[];
}

export interface CapsuleEntity {
  id: number;
  prize: PrizeDef;
  body: RAPIER.RigidBody;
  colliderHandle: number;
  prevPos: THREE.Vector3;
  currPos: THREE.Vector3;
  prevQuat: THREE.Quaternion;
  currQuat: THREE.Quaternion;
  inChute: boolean;
  consumed: boolean;
}

export interface GrabCandidate {
  capsule: CapsuleEntity;
  accuracy: number; // 0..1 (1 = dead center)
  distXZ: number;
}

export class ClawPhysics {
  public world!: RAPIER.World;
  public eventQueue!: RAPIER.EventQueue;
  public capsules: CapsuleEntity[] = [];

  private nextCapsuleId = 1;
  private ballRadius: number = CABINET.capsuleRadius;
  private activePrizes: PrizeDef[] = [...PRIZES];
  private prongBodies: RAPIER.RigidBody[] = [];
  private hubBody!: RAPIER.RigidBody;
  private capsuleByHandle = new Map<number, CapsuleEntity>();
  private grabbedCapsule: CapsuleEntity | null = null;
  private eligibleWinCapsuleId: number | null = null;
  private grabbedLocalOffset = new THREE.Vector3();
  private grabbedBaseQuat = new THREE.Quaternion();
  private readonly tmpGrabTarget = new THREE.Vector3();
  private readonly tmpGrabEuler = new THREE.Euler();
  private readonly tmpGrabWobbleQ = new THREE.Quaternion();
  private readonly tmpGrabRot = new THREE.Quaternion();
  private impactCallbacks: Array<(intensity: number) => void> = [];
  private chuteWinCallbacks: Array<(capsule: CapsuleEntity) => void> = [];

  async init(opts?: PitSpawnOptions): Promise<void> {
    await RAPIER.init();
    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    this.world.integrationParameters.dt = 1 / 60;
    this.world.integrationParameters.numSolverIterations = 6;
    this.eventQueue = new RAPIER.EventQueue(true);

    this.buildStaticCabinetColliders();
    this.buildClawKinematicColliders();
    this.rebuildPit(
      opts ?? {
        ballCount: CABINET.capsuleCount,
        ballRadius: CABINET.capsuleRadius,
        prizes: [...PRIZES],
      },
    );
  }

  public rebuildPit(opts: PitSpawnOptions): void {
    // Clear any existing capsule bodies cleanly
    this.grabbedCapsule = null;
    this.eligibleWinCapsuleId = null;
    for (const c of this.capsules) {
      if (!c.consumed) {
        this.capsuleByHandle.delete(c.colliderHandle);
        this.world.removeRigidBody(c.body);
      }
    }
    this.capsules = [];
    this.capsuleByHandle.clear();

    this.ballRadius = opts.ballRadius;
    this.activePrizes = opts.prizes;
    this.spawnInitialCapsules(opts.ballCount);

    // Warmup settle so the new pile starts naturally packed & calm immediately
    for (let i = 0; i < 130; i++) {
      this.world.step();
    }
    this.syncSnapshots(true);
  }

  public setActivePrizes(prizes: PrizeDef[]): void {
    this.activePrizes = prizes;
  }

  onImpact(cb: (intensity: number) => void): void {
    this.impactCallbacks.push(cb);
  }

  onChuteWin(cb: (capsule: CapsuleEntity) => void): void {
    this.chuteWinCallbacks.push(cb);
  }

  private addStaticBox(cx: number, cy: number, cz: number, hx: number, hy: number, hz: number): void {
    const desc = RAPIER.ColliderDesc.cuboid(hx, hy, hz)
      .setTranslation(cx, cy, cz)
      .setFriction(0.45)
      .setRestitution(0.18);
    this.world.createCollider(desc);
  }

  private buildStaticCabinetColliders(): void {
    const w = CABINET.maxX - CABINET.minX;
    const d = CABINET.maxZ - CABINET.minZ;
    const h = CABINET.ceilingY - CABINET.floorY;
    const t = 0.14;

    // Outer interior walls (left, right, back, front glass)
    this.addStaticBox(CABINET.minX - t, h * 0.5 - 0.5, 0, t, h * 0.5 + 1.0, d * 0.5 + 0.2);
    this.addStaticBox(CABINET.maxX + t, h * 0.5 - 0.5, 0, t, h * 0.5 + 1.0, d * 0.5 + 0.2);
    this.addStaticBox(0, h * 0.5 - 0.5, CABINET.minZ - t, w * 0.5 + 0.2, h * 0.5 + 1.0, t);
    this.addStaticBox(0, h * 0.5 - 0.5, CABINET.maxZ + t, w * 0.5 + 0.2, h * 0.5 + 1.0, t);

    // Pit floor (right of chute divider)
    const pitW = CABINET.maxX - CABINET.chuteWallX;
    this.addStaticBox(
      CABINET.chuteWallX + pitW * 0.5,
      CABINET.floorY - 0.15,
      0,
      pitW * 0.5 + 0.02,
      0.15,
      d * 0.5 + 0.1,
    );

    // Acrylic chute divider wall (thick enough to prevent tunneling)
    this.addStaticBox(
      CABINET.chuteWallX,
      CABINET.chuteWallHeight * 0.5,
      0,
      0.04,
      CABINET.chuteWallHeight * 0.5,
      d * 0.5 + 0.05,
    );

    // Lower chute well wall under divider + bottom catch floor
    const chuteDepth = CABINET.floorY - CABINET.chuteBottomY;
    this.addStaticBox(
      CABINET.chuteWallX,
      -chuteDepth * 0.5,
      0,
      0.04,
      chuteDepth * 0.5,
      d * 0.5 + 0.05,
    );
    const chuteW = CABINET.chuteWallX - CABINET.minX;
    this.addStaticBox(
      CABINET.minX + chuteW * 0.5,
      CABINET.chuteBottomY - 0.1,
      0,
      chuteW * 0.5 + 0.1,
      0.1,
      d * 0.5 + 0.1,
    );
  }

  private buildClawKinematicColliders(): void {
    // 3 soft-contact prong tip colliders that gently nudge capsules without launching them
    for (let i = 0; i < 3; i++) {
      const bodyDesc = RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, 3.6, 0);
      const body = this.world.createRigidBody(bodyDesc);
      const colDesc = RAPIER.ColliderDesc.ball(0.052)
        .setFriction(0.32)
        .setRestitution(0.04);
      this.world.createCollider(colDesc, body);
      this.prongBodies.push(body);
    }

    // Claw hub collider so the cylinder housing also collides gently
    const hubDesc = RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, 3.9, 0);
    this.hubBody = this.world.createRigidBody(hubDesc);
    const hubCol = RAPIER.ColliderDesc.cylinder(0.14, 0.125).setFriction(0.25).setRestitution(0.04);
    this.world.createCollider(hubCol, this.hubBody);
  }

  private spawnInitialCapsules(count: number): void {
    const r = this.ballRadius;
    const minX = CABINET.chuteWallX + r + 0.12;
    const maxX = CABINET.maxX - r - 0.08;
    const minZ = CABINET.minZ + r + 0.08;
    const maxZ = CABINET.maxZ - r - 0.08;

    // Build exact proportional deck matching admin probabilities (0% weights never appear!)
    const enabled = this.activePrizes.filter((p) => p.weight > 0);
    const pool = enabled.length > 0 ? enabled : this.activePrizes;
    const totalW = pool.reduce((sum, p) => sum + p.weight, 0);
    const deck: PrizeDef[] = [];

    for (const p of pool) {
      const target = Math.max(1, Math.round((p.weight / totalW) * count));
      for (let k = 0; k < target && deck.length < count; k++) deck.push(p);
    }
    while (deck.length < count) deck.push(pickWeightedFromList(pool));
    // Fisher-Yates shuffle so colors distribute naturally across layers
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }

    for (let i = 0; i < count; i++) {
      const prize = deck[i];
      const layer = Math.floor(i / 14);
      const slot = i % 14;
      const col = slot % 5;
      const row = Math.floor(slot / 5);

      const u = (col + 0.5) / 5;
      const v = (row + 0.5) / 3;
      const jitterX = (Math.random() - 0.5) * 0.24;
      const jitterZ = (Math.random() - 0.5) * 0.26;
      const x = THREE.MathUtils.clamp(THREE.MathUtils.lerp(minX, maxX, u) + jitterX, minX, maxX);
      const z = THREE.MathUtils.clamp(THREE.MathUtils.lerp(minZ, maxZ, v) + jitterZ, minZ, maxZ);
      const y = r + 0.08 + layer * (r * 1.98) + Math.random() * 0.12;

      this.spawnCapsule(x, y, z, prize);
    }
  }

  public spawnCapsule(x: number, y: number, z: number, prize?: PrizeDef): CapsuleEntity {
    const chosen = prize ?? pickWeightedFromList(this.activePrizes);
    const rot = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(
        Math.random() * Math.PI * 2,
        Math.random() * Math.PI * 2,
        Math.random() * Math.PI * 2,
      ),
    );
    const bodyDesc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(x, y, z)
      .setRotation({ x: rot.x, y: rot.y, z: rot.z, w: rot.w })
      .setLinearDamping(0.65)
      .setAngularDamping(0.7);

    const body = this.world.createRigidBody(bodyDesc);
    const colDesc = RAPIER.ColliderDesc.ball(this.ballRadius)
      .setDensity(1.55)
      .setFriction(0.58)
      .setRestitution(0.1)
      .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS);

    const collider = this.world.createCollider(colDesc, body);
    const pos = new THREE.Vector3(x, y, z);

    const entity: CapsuleEntity = {
      id: this.nextCapsuleId++,
      prize: chosen,
      body,
      colliderHandle: collider.handle,
      prevPos: pos.clone(),
      currPos: pos.clone(),
      prevQuat: rot.clone(),
      currQuat: rot.clone(),
      inChute: false,
      consumed: false,
    };

    this.capsules.push(entity);
    this.capsuleByHandle.set(collider.handle, entity);
    return entity;
  }

  public updateClawColliders(
    prongTips: THREE.Vector3[],
    hubPos: THREE.Vector3,
    hubQuat: THREE.Quaternion,
    disableProngs: boolean,
  ): void {
    // Move prong colliders out of the way while carrying so they don't eject the held capsule
    for (let i = 0; i < 3; i++) {
      if (disableProngs) {
        this.prongBodies[i].setNextKinematicTranslation({ x: 0, y: 8.5, z: 0 });
      } else {
        const p = prongTips[i];
        this.prongBodies[i].setNextKinematicTranslation({ x: p.x, y: p.y, z: p.z });
      }
    }
    this.hubBody.setNextKinematicTranslation({ x: hubPos.x, y: hubPos.y, z: hubPos.z });
    this.hubBody.setNextKinematicRotation({
      x: hubQuat.x,
      y: hubQuat.y,
      z: hubQuat.z,
      w: hubQuat.w,
    });
  }

  /**
   * Returns highest capsule surface height directly under (x, z) for the depth reticle & descent contact check.
   */
  public samplePileSurfaceY(x: number, z: number): number {
    let maxY = CABINET.floorY + 0.02;
    const reach = this.ballRadius + 0.12;
    for (const c of this.capsules) {
      if (c.consumed || c.inChute || c === this.grabbedCapsule) continue;
      const dx = c.currPos.x - x;
      const dz = c.currPos.z - z;
      if (dx * dx + dz * dz < reach * reach) {
        const topY = c.currPos.y + this.ballRadius;
        if (topY > maxY) maxY = topY;
      }
    }
    return maxY;
  }

  /**
   * Finds the best capsule inside the claw's 3-prong capture pocket when prongs close.
   */
  public findGrabCandidate(pocketWorld: THREE.Vector3): GrabCandidate | null {
    let best: GrabCandidate | null = null;
    let bestScore = -1;
    const maxReach = Math.max(0.32, this.ballRadius * 1.48);

    for (const c of this.capsules) {
      if (c.consumed || c.inChute) continue;
      const dx = c.currPos.x - pocketWorld.x;
      const dy = c.currPos.y - pocketWorld.y;
      const dz = c.currPos.z - pocketWorld.z;
      const distXZ = Math.hypot(dx, dz);

      if (distXZ > maxReach || Math.abs(dy) > maxReach) continue;

      const accuracyXZ = THREE.MathUtils.clamp(1 - distXZ / maxReach, 0, 1);
      const accuracyY = THREE.MathUtils.clamp(1 - Math.abs(dy) / maxReach, 0, 1);
      const score = accuracyXZ * 0.72 + accuracyY * 0.28;

      if (score > bestScore) {
        bestScore = score;
        best = { capsule: c, accuracy: score, distXZ };
      }
    }

    return best;
  }

  public attachGrabbedCapsule(capsule: CapsuleEntity, pocketWorld: THREE.Vector3): void {
    this.grabbedCapsule = capsule;
    capsule.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased, true);
    // Keep slight subtle offset from dead center so imperfect grabs visually sit off-axis
    this.grabbedLocalOffset
      .copy(capsule.currPos)
      .sub(pocketWorld)
      .multiplyScalar(0.16);
    this.grabbedLocalOffset.y = THREE.MathUtils.clamp(this.grabbedLocalOffset.y, -0.04, 0.03);
    this.grabbedBaseQuat.copy(capsule.currQuat);
  }

  public updateGrabbedCapsule(
    pocketWorld: THREE.Vector3,
    clawQuat: THREE.Quaternion,
    wobbleRad: number,
  ): void {
    if (!this.grabbedCapsule) return;
    this.tmpGrabTarget.copy(pocketWorld).add(this.grabbedLocalOffset);
    this.grabbedCapsule.body.setNextKinematicTranslation({
      x: this.tmpGrabTarget.x,
      y: this.tmpGrabTarget.y,
      z: this.tmpGrabTarget.z,
    });

    this.tmpGrabEuler.set(wobbleRad, 0, wobbleRad * 0.7);
    this.tmpGrabWobbleQ.setFromEuler(this.tmpGrabEuler);
    this.tmpGrabRot.copy(clawQuat).multiply(this.tmpGrabWobbleQ).multiply(this.grabbedBaseQuat);
    this.grabbedCapsule.body.setNextKinematicRotation({
      x: this.tmpGrabRot.x,
      y: this.tmpGrabRot.y,
      z: this.tmpGrabRot.z,
      w: this.tmpGrabRot.w,
    });
  }

  public releaseGrabbedCapsule(extraVel?: THREE.Vector3, markEligibleForWin = false): CapsuleEntity | null {
    const cap = this.grabbedCapsule;
    if (!cap) return null;
    this.grabbedCapsule = null;
    this.eligibleWinCapsuleId = markEligibleForWin ? cap.id : null;

    cap.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
    cap.body.wakeUp();
    if (extraVel) {
      cap.body.setLinvel({ x: extraVel.x, y: extraVel.y, z: extraVel.z }, true);
      cap.body.setAngvel(
        {
          x: (Math.random() - 0.5) * 3,
          y: (Math.random() - 0.5) * 3,
          z: (Math.random() - 0.5) * 3,
        },
        true,
      );
    }
    return cap;
  }

  public clearWinEligibility(): void {
    this.eligibleWinCapsuleId = null;
  }

  public getGrabbedCapsule(): CapsuleEntity | null {
    return this.grabbedCapsule;
  }

  public consumeCapsule(capsule: CapsuleEntity): void {
    if (capsule.consumed) return;
    capsule.consumed = true;
    this.capsuleByHandle.delete(capsule.colliderHandle);
    this.world.removeRigidBody(capsule.body);
  }

  public stepFixed(): void {
    // Snapshot previous poses before stepping for render interpolation
    for (const c of this.capsules) {
      if (c.consumed) continue;
      c.prevPos.copy(c.currPos);
      c.prevQuat.copy(c.currQuat);
    }

    this.world.step(this.eventQueue);

    // Prevent violent kinematic-penetration popcorn bounces on pit capsules
    for (const c of this.capsules) {
      if (c.consumed || c === this.grabbedCapsule || c.id === this.eligibleWinCapsuleId) continue;
      const v = c.body.linvel();
      const speed = Math.hypot(v.x, v.y, v.z);
      const maxSpeed = 2.0;
      const maxUp = 1.25;
      if (speed > maxSpeed || v.y > maxUp) {
        const scale = speed > maxSpeed ? maxSpeed / speed : 1;
        c.body.setLinvel(
          { x: v.x * scale, y: Math.min(v.y * scale, maxUp), z: v.z * scale },
          true,
        );
      }
    }

    // Emit realistic plastic clink events from real Rapier collisions
    let loudestImpact = 0;
    this.eventQueue.drainCollisionEvents((h1, h2, started) => {
      if (!started) return;
      const c1 = this.capsuleByHandle.get(h1);
      const c2 = this.capsuleByHandle.get(h2);
      if (!c1 && !c2) return;

      let relSpeed = 0;
      if (c1 && c2) {
        const v1 = c1.body.linvel();
        const v2 = c2.body.linvel();
        relSpeed = Math.hypot(v1.x - v2.x, v1.y - v2.y, v1.z - v2.z);
      } else {
        const c = (c1 ?? c2)!;
        const v = c.body.linvel();
        relSpeed = Math.hypot(v.x, v.y, v.z);
      }
      if (relSpeed > 0.65 && relSpeed > loudestImpact) {
        loudestImpact = relSpeed;
      }
    });

    if (loudestImpact > 0.65) {
      const intensity = THREE.MathUtils.clamp((loudestImpact - 0.65) / 4.2, 0.08, 1.0);
      for (const cb of this.impactCallbacks) cb(intensity);
    }

    this.syncSnapshots(false);

    // Check chute sensor: ONLY an intentionally dropped prize triggers a win; any stray ball recycles cleanly
    for (const c of this.capsules) {
      if (c.consumed || c.inChute || c === this.grabbedCapsule) continue;
      if (c.currPos.x < CABINET.chuteWallX - 0.12 && c.currPos.y < CABINET.chuteSensorY) {
        if (c.id === this.eligibleWinCapsuleId) {
          c.inChute = true;
          this.eligibleWinCapsuleId = null;
          for (const cb of this.chuteWinCallbacks) cb(c);
        } else {
          // Stray capsule accidentally bumped over divider -> return safely to pit without triggering reveal
          const rx = THREE.MathUtils.lerp(CABINET.chuteWallX + 0.55, CABINET.maxX - 0.4, Math.random());
          const rz = THREE.MathUtils.lerp(CABINET.minZ + 0.4, CABINET.maxZ - 0.4, Math.random());
          c.body.setTranslation({ x: rx, y: 2.15, z: rz }, true);
          c.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
          c.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
          c.currPos.set(rx, 2.15, rz);
          c.prevPos.set(rx, 2.15, rz);
        }
      }
    }
  }

  private syncSnapshots(snapBoth: boolean): void {
    for (const c of this.capsules) {
      if (c.consumed) continue;
      const t = c.body.translation();
      const r = c.body.rotation();
      c.currPos.set(t.x, t.y, t.z);
      c.currQuat.set(r.x, r.y, r.z, r.w);
      if (snapBoth) {
        c.prevPos.copy(c.currPos);
        c.prevQuat.copy(c.currQuat);
      }
    }
  }

  public getActiveCount(): number {
    let n = 0;
    for (const c of this.capsules) {
      if (!c.consumed) n++;
    }
    return n;
  }

  public dispose(): void {
    this.eventQueue?.free();
    this.world?.free();
  }
}
