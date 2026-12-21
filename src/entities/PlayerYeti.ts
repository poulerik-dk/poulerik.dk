import * as THREE from 'three';
import { InputState } from '../engine/InputManager';
import { buildVoxelMesh } from '../engine/VoxelBuilder';
import { SLOPE_ANGLE_RAD, Terrain } from '../world/Terrain';
import { WorldManager } from '../world/WorldManager';

interface SonicRing {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  x: number;
  y: number;
  z: number;
  age: number;
  maxAge: number;
  maxScale: number;
  active: boolean;
}

/**
 * Playable Abominable Snowman for Snemand Hunt mode!
 * Supports both 3rd-person monster chase view and 1st-person towering Yeti claws view.
 */
export class PlayerYeti {
  public readonly group = new THREE.Group();
  public readonly bodyGroup = new THREE.Group();
  public readonly fpClawsGroup = new THREE.Group();
  public readonly effectsGroup = new THREE.Group();

  public x = 0;
  public y = 0;
  public z = 0;
  public heightAboveGround = 0;
  public vy = 0;
  public speed = 0;
  public carveAngle = 0;
  public airborne = false;
  public boosting = false;
  public gloating = false;
  public cameraBobOffset = 0; // vertical 1st-person crouch/hop offset during teabagging & gloating!

  // Articulated 3rd-person joints
  private readonly torso = new THREE.Group();
  private readonly head = new THREE.Group();
  private readonly jaw = new THREE.Group();
  private readonly leftArm = new THREE.Group();
  private readonly rightArm = new THREE.Group();
  private readonly leftLeg = new THREE.Group();
  private readonly rightLeg = new THREE.Group();

  // 1st-person shaggy Yeti arms & claws
  private readonly fpLeftClaw: THREE.Mesh;
  private readonly fpRightClaw: THREE.Mesh;

  private readonly waveRings: SonicRing[] = [];
  private waveCursor = 0;

  private stridePhase = 0;
  private lastFootstepHalf = 0;
  private chompAnimTimer = 0;
  private autoGloatTimer = 0;
  private gloatPhase = 0;
  private gloatLaughCooldown = 0;
  private wasGloating = false;
  private stubToeTimer = 0;
  private sneezeTimer = 12;
  private sneezeAnimTimer = 0;
  public sadEnding = false;
  private pounceCooldown = 0;
  private sprintLaughCooldown = 0;
  private wasBoosting = false;

  private readonly maxNormalSpeed = 28.5;
  private readonly maxSprintSpeed = 36.8;

  constructor() {
    const furDark = 0x6b7a8c;
    const furMid = 0x8b9bad;
    const furLight = 0xb5c3d1;
    const frostTip = 0xe8f1fa;
    const mouthRed = 0xb91c1c;
    const eyeGlow = 0xef4444;
    const toothWhite = 0xfefce8;
    const clawDark = 0x334155;

    // 1. Chunky voxel 3rd-person Yeti body with cozy red-and-white striped Danish wool scarf!
    const torsoMesh = buildVoxelMesh([
      { x: 0, y: 0.72, z: 0, w: 1.48, h: 1.45, d: 0.96, color: furMid },
      { x: 0, y: 1.38, z: -0.04, w: 1.88, h: 0.44, d: 1.06, color: furLight },
      { x: 0, y: 1.62, z: -0.02, w: 1.56, h: 0.16, d: 0.84, color: frostTip },
      { x: -0.66, y: 0.25, z: 0.28, w: 0.42, h: 0.56, d: 0.45, color: furDark },
      { x: 0.66, y: 0.25, z: 0.28, w: 0.42, h: 0.56, d: 0.45, color: furDark },
      { x: 0, y: 0.12, z: -0.34, w: 1.25, h: 0.44, d: 0.36, color: furDark },
      { x: 0, y: 0.95, z: -0.52, w: 0.98, h: 0.78, d: 0.26, color: furLight },
      // Cozy red-and-white wool scarf + trailing end
      { x: 0, y: 1.54, z: -0.04, w: 1.34, h: 0.24, d: 1.04, color: 0xdc2626 },
      { x: -0.34, y: 1.54, z: 0.52, w: 0.26, h: 0.26, d: 0.08, color: 0xf8fafc },
      { x: 0.28, y: 1.54, z: 0.52, w: 0.26, h: 0.26, d: 0.08, color: 0xf8fafc },
      { x: 0.46, y: 1.08, z: 0.54, w: 0.28, h: 0.72, d: 0.14, color: 0xdc2626 },
      { x: 0.46, y: 0.92, z: 0.56, w: 0.3, h: 0.15, d: 0.16, color: 0xf8fafc },
    ]);
    this.torso.add(torsoMesh);

    const headMesh = buildVoxelMesh([
      { x: 0, y: 0.44, z: 0, w: 1.18, h: 0.76, d: 1.02, color: furLight },
      { x: 0, y: 0.92, z: 0.04, w: 0.94, h: 0.3, d: 0.88, color: furDark },
      { x: -0.32, y: 1.06, z: 0, w: 0.28, h: 0.24, d: 0.34, color: frostTip },
      { x: 0.28, y: 1.08, z: -0.08, w: 0.3, h: 0.28, d: 0.34, color: furMid },
      { x: 0, y: 0.62, z: -0.54, w: 1.04, h: 0.22, d: 0.22, color: furDark },
      { x: -0.28, y: 0.45, z: -0.53, w: 0.24, h: 0.2, d: 0.12, color: 0x0f172a },
      { x: 0.28, y: 0.45, z: -0.53, w: 0.24, h: 0.2, d: 0.12, color: 0x0f172a },
      { x: -0.28, y: 0.45, z: -0.57, w: 0.14, h: 0.12, d: 0.08, color: eyeGlow },
      { x: 0.28, y: 0.45, z: -0.57, w: 0.14, h: 0.12, d: 0.08, color: eyeGlow },
      { x: 0, y: 0.16, z: -0.44, w: 0.88, h: 0.24, d: 0.32, color: mouthRed },
      { x: -0.3, y: 0.04, z: -0.54, w: 0.14, h: 0.18, d: 0.12, color: toothWhite },
      { x: 0.0, y: 0.06, z: -0.54, w: 0.14, h: 0.14, d: 0.12, color: toothWhite },
      { x: 0.3, y: 0.04, z: -0.54, w: 0.14, h: 0.18, d: 0.12, color: toothWhite },
    ]);
    this.head.position.set(0, 1.56, -0.08);
    this.head.add(headMesh);

    const jawMesh = buildVoxelMesh([
      { x: 0, y: -0.14, z: -0.24, w: 0.96, h: 0.28, d: 0.72, color: furMid },
      { x: 0, y: -0.02, z: -0.34, w: 0.76, h: 0.12, d: 0.46, color: mouthRed },
      { x: -0.26, y: 0.06, z: -0.52, w: 0.14, h: 0.16, d: 0.12, color: toothWhite },
      { x: 0.0, y: 0.05, z: -0.52, w: 0.14, h: 0.14, d: 0.12, color: toothWhite },
      { x: 0.26, y: 0.06, z: -0.52, w: 0.14, h: 0.16, d: 0.12, color: toothWhite },
    ]);
    this.jaw.position.set(0, 0.08, -0.02);
    this.jaw.add(jawMesh);
    this.head.add(this.jaw);
    this.torso.add(this.head);

    const buildArm = (side: -1 | 1, cuffColor: number): THREE.Mesh =>
      buildVoxelMesh([
        { x: side * 0.12, y: -0.42, z: 0, w: 0.42, h: 0.94, d: 0.42, color: furDark },
        { x: side * 0.16, y: -1.16, z: -0.1, w: 0.48, h: 0.88, d: 0.48, color: furMid },
        { x: side * 0.17, y: -1.48, z: -0.14, w: 0.56, h: 0.24, d: 0.56, color: cuffColor },
        { x: side * 0.18, y: -1.72, z: -0.18, w: 0.54, h: 0.34, d: 0.54, color: furLight },
        { x: side * 0.06, y: -1.94, z: -0.36, w: 0.12, h: 0.24, d: 0.16, color: clawDark },
        { x: side * 0.22, y: -1.94, z: -0.36, w: 0.12, h: 0.24, d: 0.16, color: clawDark },
        { x: side * 0.36, y: -1.94, z: -0.36, w: 0.12, h: 0.24, d: 0.16, color: clawDark },
      ]);

    this.leftArm.position.set(-1.02, 1.38, 0);
    this.leftArm.add(buildArm(-1, 0xdc2626));
    this.rightArm.position.set(1.02, 1.38, 0);
    this.rightArm.add(buildArm(1, 0xeab308));
    this.torso.add(this.leftArm, this.rightArm);

    const buildLeg = (): THREE.Mesh =>
      buildVoxelMesh([
        { x: 0, y: -0.48, z: 0, w: 0.52, h: 1.0, d: 0.52, color: furDark },
        { x: 0, y: -1.04, z: -0.14, w: 0.64, h: 0.34, d: 0.96, color: furMid },
        { x: -0.18, y: -1.12, z: -0.62, w: 0.14, h: 0.16, d: 0.18, color: clawDark },
        { x: 0.0, y: -1.12, z: -0.62, w: 0.14, h: 0.16, d: 0.18, color: clawDark },
        { x: 0.18, y: -1.12, z: -0.62, w: 0.14, h: 0.16, d: 0.18, color: clawDark },
      ]);

    this.leftLeg.position.set(-0.46, 0, 0);
    this.leftLeg.add(buildLeg());
    this.rightLeg.position.set(0.46, 0, 0);
    this.rightLeg.add(buildLeg());

    this.bodyGroup.position.set(0, 1.24, 0);
    this.bodyGroup.add(this.torso, this.leftLeg, this.rightLeg);
    this.group.add(this.bodyGroup);
    this.group.visible = false;

    // 2. Dedicated 1st-Person Yeti Claws Viewmodel with matching red/yellow winter cuffs!
    const buildFpClaw = (side: -1 | 1, cuffColor: number): THREE.Mesh =>
      buildVoxelMesh(
        [
          { x: 0, y: -0.06, z: 0.15, w: 0.34, h: 0.32, d: 0.72, color: furDark },
          { x: side * -0.03, y: 0.01, z: -0.32, w: 0.38, h: 0.3, d: 0.24, color: furMid },
          { x: side * -0.035, y: 0.04, z: -0.44, w: 0.44, h: 0.32, d: 0.22, color: cuffColor },
          { x: side * -0.04, y: 0.06, z: -0.64, w: 0.42, h: 0.24, d: 0.32, color: furLight },
          { x: side * -0.04, y: 0.19, z: -0.58, w: 0.36, h: 0.08, d: 0.24, color: frostTip },
          { x: -0.14, y: 0.05, z: -0.88, w: 0.09, h: 0.14, d: 0.24, color: clawDark },
          { x: 0.0, y: 0.07, z: -0.92, w: 0.09, h: 0.14, d: 0.26, color: clawDark },
          { x: 0.14, y: 0.05, z: -0.88, w: 0.09, h: 0.14, d: 0.24, color: clawDark },
        ],
        false
      );

    this.fpLeftClaw = buildFpClaw(-1, 0xdc2626);
    this.fpLeftClaw.position.set(-0.74, -0.56, -0.56);
    this.fpLeftClaw.rotation.set(0.18, -0.22, -0.14);

    this.fpRightClaw = buildFpClaw(1, 0xeab308);
    this.fpRightClaw.position.set(0.74, -0.56, -0.56);
    this.fpRightClaw.rotation.set(0.18, 0.22, 0.14);

    this.fpClawsGroup.add(this.fpLeftClaw, this.fpRightClaw);
    this.fpClawsGroup.visible = false;

    // 3. Pooled 3D sonic shockwave rings for pounce landings & skier snatches
    const ringGeo = new THREE.RingGeometry(0.72, 1.0, 8);
    ringGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 4; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.effectsGroup.add(mesh);
      this.waveRings.push({
        mesh,
        mat,
        x: 0,
        y: 0,
        z: 0,
        age: 0,
        maxAge: 0.52,
        maxScale: 7,
        active: false,
      });
    }
  }

  public emitSonicRing(color: number, maxScale = 7.5, maxAge = 0.52): void {
    const ring = this.waveRings[this.waveCursor];
    this.waveCursor = (this.waveCursor + 1) % this.waveRings.length;
    ring.x = this.x;
    ring.y = this.y - this.heightAboveGround + 0.16;
    ring.z = this.z;
    ring.age = 0;
    ring.maxAge = maxAge;
    ring.maxScale = maxScale;
    ring.active = true;
    ring.mat.color.setHex(color);
    ring.mat.opacity = 0.78;
    ring.mesh.position.set(ring.x, ring.y, ring.z);
    ring.mesh.rotation.set(SLOPE_ANGLE_RAD, 0, 0);
    ring.mesh.scale.setScalar(0.95);
    ring.mesh.visible = true;
  }

  private updateSonicRings(dt: number): void {
    for (const ring of this.waveRings) {
      if (!ring.active) continue;
      ring.age += dt;
      if (ring.age >= ring.maxAge) {
        ring.active = false;
        ring.mesh.visible = false;
        continue;
      }
      const p = ring.age / ring.maxAge;
      const eased = 1 - Math.pow(1 - p, 2);
      ring.mesh.scale.setScalar(0.95 + eased * ring.maxScale);
      ring.mat.opacity = (1 - p) * 0.74;
    }
  }

  public reset(terrain: Terrain, active: boolean): void {
    this.x = 0;
    this.z = 0;
    this.y = terrain.getHeightAt(0, 0);
    this.heightAboveGround = 0;
    this.vy = 0;
    this.speed = active ? 16 : 0;
    this.carveAngle = 0;
    this.airborne = false;
    this.boosting = false;
    this.gloating = false;
    this.cameraBobOffset = 0;
    this.stridePhase = 0;
    this.lastFootstepHalf = 0;
    this.chompAnimTimer = 0;
    this.autoGloatTimer = 0;
    this.gloatPhase = 0;
    this.gloatLaughCooldown = 0;
    this.wasGloating = false;
    this.stubToeTimer = 0;
    this.sneezeTimer = 11 + Math.random() * 5;
    this.sneezeAnimTimer = 0;
    this.sadEnding = false;
    this.pounceCooldown = 0;
    this.sprintLaughCooldown = 0.8;
    this.wasBoosting = false;

    this.group.visible = active;
    if (!active) {
      this.fpClawsGroup.visible = false;
    }
    for (const ring of this.waveRings) {
      ring.active = false;
      ring.mesh.visible = false;
    }
    this.syncVisuals(0);
  }

  public setFirstPersonVisibility(isFirstPerson: boolean, modeActive: boolean): void {
    if (!modeActive) {
      this.group.visible = false;
      this.fpClawsGroup.visible = false;
      return;
    }
    this.group.visible = !isFirstPerson;
    this.fpClawsGroup.visible = isFirstPerson;
  }

  public triggerChomp(): void {
    this.chompAnimTimer = 0.55;
    this.autoGloatTimer = 0.85;
    this.emitSonicRing(0xfacc15, 8.8, 0.56);
  }

  public enterSadHungryPose(): void {
    this.sadEnding = true;
    this.speed = 0;
    this.gloating = false;
    this.boosting = false;
    this.syncVisuals(0);
  }

  public update(
    dt: number,
    input: InputState,
    terrain: Terrain,
    world: WorldManager,
    callbacks: {
      onPounce: () => void;
      onLand: () => void;
      onStomp: () => void;
      onSprintLaugh: () => void;
      onGloatLaugh: () => void;
      onStubToe: () => void;
      onSneeze: () => void;
      onSmashTree: () => void;
    }
  ): void {
    this.updateSonicRings(dt);
    if (this.sadEnding) {
      this.syncVisuals(dt);
      return;
    }

    this.pounceCooldown = Math.max(0, this.pounceCooldown - dt);
    this.sprintLaughCooldown = Math.max(0, this.sprintLaughCooldown - dt);
    this.gloatLaughCooldown = Math.max(0, this.gloatLaughCooldown - dt);
    this.chompAnimTimer = Math.max(0, this.chompAnimTimer - dt);
    this.autoGloatTimer = Math.max(0, this.autoGloatTimer - dt);
    this.stubToeTimer = Math.max(0, this.stubToeTimer - dt);
    this.sneezeAnimTimer = Math.max(0, this.sneezeAnimTimer - dt);

    // Occasional snow-sneeze while hunting
    this.sneezeTimer -= dt;
    if (this.sneezeTimer <= 0 && !this.airborne && this.stubToeTimer <= 0) {
      this.sneezeTimer = 13 + Math.random() * 6;
      this.sneezeAnimTimer = 0.5;
      world.emitBurst(this.x, this.y + 2.5, this.z - 0.9, 12, 0xffffff, 7, 5, 0.9);
      callbacks.onSneeze();
    }

    // Gloat / teabagging state
    const manualGloat = input.gloat && this.stubToeTimer <= 0;
    this.gloating = manualGloat || this.autoGloatTimer > 0;
    if (manualGloat && (!this.wasGloating || this.gloatLaughCooldown <= 0)) {
      this.gloatLaughCooldown = 0.95;
      this.emitSonicRing(0xfacc15, 7.2, 0.45);
      callbacks.onGloatLaugh();
    }
    this.wasGloating = manualGloat;

    const maxCarve = 1.15;
    const targetAngle = input.steer * maxCarve;
    const steerLerp = this.airborne ? 4.2 : 10.5;
    this.carveAngle += (targetAngle - this.carveAngle) * Math.min(1, steerLerp * dt);

    this.boosting = input.boost && !input.brake && !manualGloat && this.stubToeTimer <= 0;
    if (this.boosting && !this.wasBoosting && this.sprintLaughCooldown <= 0) {
      this.sprintLaughCooldown = 3.2;
      callbacks.onSprintLaugh();
    }
    this.wasBoosting = this.boosting;

    const targetMax =
      this.stubToeTimer > 0
        ? 11
        : manualGloat
          ? 9.5
          : this.boosting
            ? this.maxSprintSpeed
            : this.maxNormalSpeed;
    const accel = this.boosting ? 32 : 21;
    if (input.brake && !this.airborne) {
      this.speed = Math.max(8, this.speed - 28 * dt);
    } else if ((manualGloat || this.stubToeTimer > 0) && !this.airborne) {
      this.speed += (targetMax - this.speed) * Math.min(1, 6.5 * dt);
    } else {
      this.speed += (accel - (this.speed / targetMax) * 14) * dt;
      if (this.speed > targetMax) {
        this.speed += (targetMax - this.speed) * Math.min(1, 4.5 * dt);
      }
      this.speed = Math.max(12, this.speed);
    }

    // Yeti Pounce / Leap!
    if (input.jumpPressed && !this.airborne && this.pounceCooldown <= 0 && this.stubToeTimer <= 0) {
      this.airborne = true;
      this.vy = 9.4;
      this.speed = Math.min(this.maxSprintSpeed + 4, this.speed + 5.5);
      this.pounceCooldown = 0.65;
      this.emitSonicRing(0xef4444, 6.5, 0.45);
      callbacks.onPounce();
    }

    const vx = Math.sin(this.carveAngle) * this.speed;
    const vz = -Math.cos(this.carveAngle) * this.speed;
    this.x += vx * dt;
    this.z += vz * dt;

    if (this.x < -64) {
      this.x = -64;
      this.carveAngle = Math.max(0.15, this.carveAngle);
    } else if (this.x > 64) {
      this.x = 64;
      this.carveAngle = Math.min(-0.15, this.carveAngle);
    }

    const groundY = terrain.getHeightAt(this.x, this.z);
    if (this.airborne) {
      this.vy -= 26 * dt;
      this.heightAboveGround += this.vy * dt;
      if (this.heightAboveGround <= 0) {
        this.heightAboveGround = 0;
        this.airborne = false;
        this.vy = 0;
        this.emitSonicRing(0xef4444, 8.2, 0.52);
        world.emitBurst(this.x, groundY + 0.3, this.z, 16, 0xf4f9ff, 9, 6, 1.2);
        callbacks.onLand();
      }
    }

    this.y = groundY + this.heightAboveGround;

    // Smashes pine trees effortlessly — but kicking a boulder triggers a clumsy stubbed-toe hop!
    const smashRadius = this.airborne ? 2.2 : 1.75;
    for (const obs of world.obstacles) {
      if (!obs.active || obs.smashed) continue;
      const dz = obs.z - this.z;
      if (Math.abs(dz) > 3.8) continue;
      const dx = obs.x - this.x;
      if (Math.abs(dx) > 3.8) continue;

      if (obs.kind === 'ramp') {
        if (!this.airborne && dx * dx + dz * dz < 2.2 * 2.2) {
          this.airborne = true;
          this.vy = 12.2;
          callbacks.onPounce();
        }
        continue;
      }
      if (obs.kind === 'mogul') continue;

      if (dx * dx + dz * dz < (obs.radius + smashRadius) ** 2) {
        obs.smashed = true;
        world.updateObstacleMatrix(obs);
        if (obs.kind === 'rock' && !this.airborne && this.stubToeTimer <= 0) {
          this.stubToeTimer = 0.58;
          world.emitBurst(obs.x, obs.y + 0.9, obs.z, 12, 0x8893a0, 7, 6, 1.1);
          callbacks.onStubToe();
        } else {
          const isRock = obs.kind === 'rock';
          const chipColor = isRock ? 0x8893a0 : 0x2ea057;
          world.emitBurst(obs.x, obs.y + 1.5, obs.z, 10, chipColor, 8.5, 7.5, 1.15);
          if (!isRock) {
            world.emitBurst(obs.x, obs.y + 0.85, obs.z, 7, 0x6b4423, 7, 6.5, 0.95);
          }
          world.emitBurst(obs.x, obs.y + 1.0, obs.z, 8, 0xf4f9ff, 8, 6, 1.0);
          callbacks.onSmashTree();
        }
      }
    }

    if (!this.airborne && this.stubToeTimer <= 0) {
      if (this.gloating) {
        this.gloatPhase += dt * 15.0;
      } else {
        this.gloatPhase = 0;
      }
      this.stridePhase += dt * (this.boosting ? 15.5 : 12.0);
      const halfStep = Math.floor(this.stridePhase / Math.PI);
      if (halfStep !== this.lastFootstepHalf) {
        this.lastFootstepHalf = halfStep;
        const footSide = halfStep % 2 === 0 ? -0.58 : 0.58;
        terrain.addYetiFootprint(this.x + footSide, this.z, -this.carveAngle);
        world.emitBurst(this.x + footSide, groundY + 0.2, this.z, 4, 0xdbeafe, 4, 3.5, 0.9);
        callbacks.onStomp();
      }
    }

    this.syncVisuals(dt);
  }

  private syncVisuals(_dt: number): void {
    const stride = Math.sin(this.stridePhase);
    const chompPulse = this.chompAnimTimer > 0 ? Math.abs(Math.sin(this.chompAnimTimer * 18)) : 0;

    if (this.sadEnding) {
      // Slumped sadly in the snow when going hungry at the end of a hunt!
      this.cameraBobOffset = -0.85;
      this.group.position.set(this.x, this.y - 0.55, this.z);
      this.bodyGroup.position.y = 1.05;
      this.torso.rotation.set(-0.48, 0, 0);
      this.head.rotation.set(0.45, 0, 0);
      this.leftArm.rotation.set(-0.25, 0, -0.15);
      this.rightArm.rotation.set(-0.25, 0, 0.15);
      this.leftLeg.rotation.set(-1.1, 0, -0.2);
      this.rightLeg.rotation.set(-1.1, 0, 0.2);
      this.jaw.rotation.x = 0.08;
      return;
    }

    if (this.stubToeTimer > 0 && !this.airborne) {
      // Hilarious one-footed stubbed-toe hop!
      const hop = Math.abs(Math.sin(this.stubToeTimer * 22)) * 0.65;
      this.cameraBobOffset = hop * 0.45;
      this.group.position.set(this.x, this.y + hop, this.z);
      this.bodyGroup.position.y = 1.24;
      this.torso.rotation.set(-0.32, 0, Math.sin(this.stubToeTimer * 24) * 0.24);
      this.leftLeg.rotation.set(-1.15, 0, 0);
      this.rightLeg.rotation.set(0.2, 0, 0);
      this.leftArm.rotation.set(-0.65, 0.3, 0.2);
      this.rightArm.rotation.set(-0.65, -0.3, -0.2);
      this.jaw.rotation.x = 0.55;
      this.fpLeftClaw.position.set(-0.78, -0.68 + hop * 0.25, -0.52);
      this.fpRightClaw.position.set(0.78, -0.68 + hop * 0.25, -0.52);
      return;
    }

    this.head.rotation.x =
      this.sneezeAnimTimer > 0 ? Math.sin(this.sneezeAnimTimer * 18) * 0.48 : 0;

    if (this.gloating && !this.airborne) {
      // Alternating rapid comedic teabag squats + jubilant gloat hops!
      const cycle = this.gloatPhase % (Math.PI * 4);
      const isSquatBeat = cycle < Math.PI * 2;
      if (isSquatBeat) {
        const crouch = (1 - Math.cos(this.gloatPhase)) * 0.5; // 0..1 deep teabag crouch!
        this.cameraBobOffset = -crouch * 0.92;
        this.group.position.set(this.x, this.y - crouch * 0.48, this.z);
        this.bodyGroup.position.y = 1.24 - crouch * 0.24;
        this.group.rotation.set(-SLOPE_ANGLE_RAD * 0.4, -this.carveAngle, 0);
        this.torso.rotation.set(-0.2 - crouch * 0.3, 0, Math.sin(this.gloatPhase * 0.5) * 0.14);
        this.leftLeg.rotation.set(-crouch * 1.1, 0, -crouch * 0.42);
        this.rightLeg.rotation.set(-crouch * 1.1, 0, crouch * 0.42);
        this.leftArm.rotation.set(-2.3 + crouch * 0.85, 0, -0.52 - crouch * 0.24);
        this.rightArm.rotation.set(-2.3 + crouch * 0.85, 0, 0.52 + crouch * 0.24);
        this.jaw.rotation.x = 0.26 + crouch * 0.52;

        // 1st-person claws pump triumphantly up and down while teabagging!
        this.fpLeftClaw.position.set(-0.7, -0.44 - crouch * 0.18, -0.58);
        this.fpRightClaw.position.set(0.7, -0.44 - crouch * 0.18, -0.58);
        this.fpLeftClaw.rotation.set(0.24 + crouch * 0.35, -0.18, -0.2);
        this.fpRightClaw.rotation.set(0.24 + crouch * 0.35, 0.18, 0.2);
      } else {
        const hop = Math.abs(Math.sin(this.gloatPhase * 0.85));
        this.cameraBobOffset = hop * 0.72;
        this.group.position.set(this.x, this.y + hop * 1.18, this.z);
        this.bodyGroup.position.y = 1.24;
        this.group.rotation.set(-SLOPE_ANGLE_RAD * 0.3, -this.carveAngle, Math.sin(this.gloatPhase) * 0.12);
        this.torso.rotation.set(0, 0, Math.sin(this.gloatPhase) * 0.15);
        this.leftLeg.rotation.set(Math.sin(this.gloatPhase) * 0.35, 0, 0);
        this.rightLeg.rotation.set(-Math.sin(this.gloatPhase) * 0.35, 0, 0);
        // Overhead victory arm-wave!
        this.leftArm.rotation.set(-2.75, 0, -0.48 + Math.sin(this.gloatPhase) * 0.45);
        this.rightArm.rotation.set(-2.75, 0, 0.48 - Math.sin(this.gloatPhase) * 0.45);
        this.jaw.rotation.x = 0.3 + hop * 0.45;

        // 1st-person claws wave high in jubilation!
        this.fpLeftClaw.position.set(-0.68, -0.32 + hop * 0.24, -0.62);
        this.fpRightClaw.position.set(0.68, -0.32 + hop * 0.24, -0.62);
        this.fpLeftClaw.rotation.set(0.45 + hop * 0.25, -0.26, -0.32);
        this.fpRightClaw.rotation.set(0.45 + hop * 0.25, 0.26, 0.32);
      }
      return;
    }

    this.cameraBobOffset = 0;
    this.bodyGroup.position.y = 1.24;
    const bounce = this.airborne ? 0 : Math.abs(Math.cos(this.stridePhase)) * 0.55;

    this.group.position.set(this.x, this.y + bounce, this.z);
    this.group.rotation.set(
      this.airborne ? 0.14 : -SLOPE_ANGLE_RAD * 0.45,
      -this.carveAngle,
      -this.carveAngle * 0.18
    );

    this.torso.rotation.x = this.airborne ? -0.36 : -0.22 + Math.sin(this.stridePhase * 2) * 0.08;
    this.torso.rotation.z = stride * 0.13;

    if (this.airborne || this.chompAnimTimer > 0) {
      const scoop =
        this.chompAnimTimer > 0 ? Math.sin((this.chompAnimTimer / 0.55) * Math.PI) * 0.6 : 0;
      this.leftArm.rotation.set(-1.65 - scoop * 0.4, 0.35 + scoop, -0.32 + scoop * 0.5);
      this.rightArm.rotation.set(-1.65 - scoop * 0.4, -0.35 - scoop, 0.32 - scoop * 0.5);
    } else {
      this.leftArm.rotation.set(-2.2 + stride * 0.85, 0, -0.34 - Math.abs(stride) * 0.32);
      this.rightArm.rotation.set(-2.2 - stride * 0.85, 0, 0.34 + Math.abs(stride) * 0.32);
    }

    this.leftLeg.rotation.set(this.airborne ? -0.45 : stride * 0.88, 0, 0);
    this.rightLeg.rotation.set(this.airborne ? 0.35 : -stride * 0.88, 0, 0);
    this.jaw.rotation.x = 0.22 + chompPulse * 0.62 + (this.boosting ? 0.25 : 0);

    const lungeZ = this.airborne ? -0.28 : 0;
    const chompScoop =
      this.chompAnimTimer > 0 ? Math.sin((this.chompAnimTimer / 0.55) * Math.PI) : 0;
    const armSwing = this.airborne ? 0 : stride * 0.12;

    this.fpLeftClaw.position.set(
      -0.74 + chompScoop * 0.34,
      -0.54 + armSwing + (this.airborne ? 0.16 : 0),
      -0.56 + lungeZ - chompScoop * 0.18
    );
    this.fpLeftClaw.rotation.set(
      0.18 + armSwing * 1.1 + chompScoop * 0.25,
      -0.22 + chompScoop * 0.45,
      -0.14 - this.carveAngle * 0.15
    );

    this.fpRightClaw.position.set(
      0.74 - chompScoop * 0.34,
      -0.54 - armSwing + (this.airborne ? 0.16 : 0),
      -0.56 + lungeZ - chompScoop * 0.18
    );
    this.fpRightClaw.rotation.set(
      0.18 - armSwing * 1.1 + chompScoop * 0.25,
      0.22 - chompScoop * 0.45,
      0.14 - this.carveAngle * 0.15
    );
  }

  public rebase(deltaZ: number, deltaY: number): void {
    this.z += deltaZ;
    this.y += deltaY;
    this.group.position.z += deltaZ;
    this.group.position.y += deltaY;
    for (const ring of this.waveRings) {
      if (!ring.active) continue;
      ring.z += deltaZ;
      ring.y += deltaY;
      ring.mesh.position.z += deltaZ;
      ring.mesh.position.y += deltaY;
    }
  }
}
