import * as THREE from 'three';
import { buildVoxelMesh, VoxelBox } from '../engine/VoxelBuilder';
import { InputState } from '../engine/InputManager';
import { SLOPE_ANGLE_RAD, Terrain } from '../world/Terrain';

export interface TrickResult {
  name: string;
  points: number;
  combo: number;
}

const TRICK_NAMES = ['360° SPIN', 'SPREAD EAGLE', 'BACKFLIP', 'DAFFY', 'SUPER TUCK 720°'];

export class Skier {
  public readonly group = new THREE.Group();
  public readonly bodyGroup = new THREE.Group();
  public readonly skisGroup = new THREE.Group();
  public readonly fpViewGroup = new THREE.Group();

  // World position & velocity (downhill is -Z)
  public x = 0;
  public y = 0;
  public z = 0;
  public heightAboveGround = 0;
  public vy = 0;
  public speed = 0;
  public carveAngle = 0; // rad: -left, +right
  public airborne = false;
  public boosting = false;

  // Crash & stunt state
  public crashTimer = 0;
  public invulnTimer = 0;
  public trickCount = 0;
  public trickSpin = 0;
  public trickFlip = 0;
  public trickAnimTimer = 0;
  public activeTrickKind = 0;
  public grabbedByYeti = false;

  // Animated body parts
  private leftArm: THREE.Mesh;
  private rightArm: THREE.Mesh;
  private torsoMesh: THREE.Mesh;
  private fpLeftPole: THREE.Mesh;
  private fpRightPole: THREE.Mesh;
  private fpSkis: THREE.Mesh;

  private readonly maxNormalSpeed = 26.5;
  private readonly maxBoostSpeed = 35.5;

  constructor() {
    // 1. Chunky voxel twin-tip skis (visible in 3rd-person)
    const skiBoxes: VoxelBox[] = [
      // Left ski + upturned tip
      { x: -0.24, y: 0.06, z: 0.0, w: 0.16, h: 0.08, d: 1.75, color: 0xe63946 },
      { x: -0.24, y: 0.13, z: -0.92, w: 0.16, h: 0.12, d: 0.22, color: 0xfacc15 },
      // Right ski + upturned tip
      { x: 0.24, y: 0.06, z: 0.0, w: 0.16, h: 0.08, d: 1.75, color: 0xe63946 },
      { x: 0.24, y: 0.13, z: -0.92, w: 0.16, h: 0.12, d: 0.22, color: 0xfacc15 },
    ];
    this.skisGroup.add(buildVoxelMesh(skiBoxes));

    // 2. Chunky voxel skier body (classic royal-blue jacket + red beanie!)
    const bodyBoxes: VoxelBox[] = [
      // Ski boots
      { x: -0.24, y: 0.22, z: 0.04, w: 0.22, h: 0.26, d: 0.34, color: 0x1e293b },
      { x: 0.24, y: 0.22, z: 0.04, w: 0.22, h: 0.26, d: 0.34, color: 0x1e293b },
      // Navy ski pants
      { x: -0.22, y: 0.62, z: 0.04, w: 0.26, h: 0.58, d: 0.28, color: 0x1d3557 },
      { x: 0.22, y: 0.62, z: 0.04, w: 0.26, h: 0.58, d: 0.28, color: 0x1d3557 },
      // Royal-blue puffer jacket + crisp white retro stripe
      { x: 0, y: 1.18, z: 0.02, w: 0.68, h: 0.68, d: 0.42, color: 0x1d7dfa },
      { x: 0, y: 1.16, z: 0.02, w: 0.71, h: 0.14, d: 0.45, color: 0xf8fafc },
      // Red scarf
      { x: 0, y: 1.54, z: 0.04, w: 0.46, h: 0.14, d: 0.42, color: 0xe63946 },
      // Head
      { x: 0, y: 1.78, z: 0.0, w: 0.48, h: 0.44, d: 0.46, color: 0xffd1aa },
      // Chunky ski goggles
      { x: 0, y: 1.82, z: -0.22, w: 0.46, h: 0.17, d: 0.12, color: 0x0f172a },
      { x: -0.11, y: 1.82, z: -0.26, w: 0.16, h: 0.1, d: 0.06, color: 0x38bdf8 },
      { x: 0.11, y: 1.82, z: -0.26, w: 0.16, h: 0.1, d: 0.06, color: 0x38bdf8 },
      // Iconic red knit beanie + pom-pom
      { x: 0, y: 2.04, z: 0.0, w: 0.52, h: 0.22, d: 0.5, color: 0xe63946 },
      { x: 0, y: 2.2, z: 0.02, w: 0.2, h: 0.18, d: 0.2, color: 0xf8fafc },
    ];
    this.torsoMesh = buildVoxelMesh(bodyBoxes);
    this.bodyGroup.add(this.torsoMesh);

    // Arms + ski poles
    const armPoleBoxes = (side: -1 | 1): VoxelBox[] => [
      { x: side * 0.14, y: -0.18, z: -0.12, w: 0.22, h: 0.48, d: 0.22, color: 0x1d7dfa },
      // Red glove
      { x: side * 0.18, y: -0.44, z: -0.24, w: 0.2, h: 0.18, d: 0.2, color: 0xe63946 },
      // Pole shaft angled backward
      { x: side * 0.2, y: -0.62, z: 0.24, w: 0.06, h: 0.06, d: 1.25, color: 0xe2e8f0 },
      // Pole snow basket
      { x: side * 0.2, y: -0.62, z: 0.78, w: 0.16, h: 0.16, d: 0.06, color: 0x1e293b },
    ];
    this.leftArm = buildVoxelMesh(armPoleBoxes(-1));
    this.leftArm.position.set(-0.36, 1.42, 0);
    this.rightArm = buildVoxelMesh(armPoleBoxes(1));
    this.rightArm.position.set(0.36, 1.42, 0);
    this.bodyGroup.add(this.leftArm, this.rightArm);

    this.group.add(this.skisGroup, this.bodyGroup);

    // 3. Dedicated 1st-Person Viewmodel (chunky ski tips + gloved poles framed at bottom of helmet cam)
    this.fpSkis = buildVoxelMesh(
      [
        // Left ski tip stretching forward (-Z)
        { x: -0.34, y: -0.95, z: -1.45, w: 0.18, h: 0.09, d: 1.6, color: 0xe63946 },
        { x: -0.34, y: -0.84, z: -2.28, w: 0.18, h: 0.18, d: 0.26, color: 0xfacc15 },
        // Right ski tip
        { x: 0.34, y: -0.95, z: -1.45, w: 0.18, h: 0.09, d: 1.6, color: 0xe63946 },
        { x: 0.34, y: -0.84, z: -2.28, w: 0.18, h: 0.18, d: 0.26, color: 0xfacc15 },
      ],
      false
    );

    this.fpLeftPole = buildVoxelMesh(
      [
        { x: 0, y: 0, z: 0, w: 0.18, h: 0.18, d: 0.22, color: 0xe63946 },
        { x: -0.02, y: -0.06, z: -0.45, w: 0.05, h: 0.05, d: 0.95, color: 0xe2e8f0 },
        { x: -0.02, y: -0.06, z: -0.86, w: 0.14, h: 0.14, d: 0.05, color: 0x0f172a },
      ],
      false
    );
    this.fpLeftPole.position.set(-0.62, -0.44, -0.68);
    this.fpLeftPole.rotation.set(-0.22, -0.18, 0.12);

    this.fpRightPole = buildVoxelMesh(
      [
        { x: 0, y: 0, z: 0, w: 0.18, h: 0.18, d: 0.22, color: 0xe63946 },
        { x: 0.02, y: -0.06, z: -0.45, w: 0.05, h: 0.05, d: 0.95, color: 0xe2e8f0 },
        { x: 0.02, y: -0.06, z: -0.86, w: 0.14, h: 0.14, d: 0.05, color: 0x0f172a },
      ],
      false
    );
    this.fpRightPole.position.set(0.62, -0.44, -0.68);
    this.fpRightPole.rotation.set(-0.22, 0.18, -0.12);

    this.fpViewGroup.add(this.fpSkis, this.fpLeftPole, this.fpRightPole);
    this.fpViewGroup.visible = false;
  }

  public reset(terrain: Terrain): void {
    this.x = 0;
    this.z = 0;
    this.y = terrain.getHeightAt(0, 0);
    this.heightAboveGround = 0;
    this.vy = 0;
    this.speed = 0;
    this.carveAngle = 0;
    this.airborne = false;
    this.boosting = false;
    this.crashTimer = 0;
    this.invulnTimer = 0;
    this.trickCount = 0;
    this.trickSpin = 0;
    this.trickFlip = 0;
    this.trickAnimTimer = 0;
    this.grabbedByYeti = false;
    this.group.visible = true;
    this.syncVisuals(0, 0);
  }

  public setFirstPersonVisibility(isFirstPerson: boolean): void {
    // Hide skier's own 3P mesh in 1st person so camera never clips head/torso
    this.bodyGroup.visible = !isFirstPerson && !this.grabbedByYeti;
    this.skisGroup.visible = !isFirstPerson && !this.grabbedByYeti;
    this.fpViewGroup.visible = isFirstPerson && !this.grabbedByYeti;
  }

  public launchFromRamp(): void {
    if (this.airborne) return;
    this.airborne = true;
    this.vy = 11.8 + this.speed * 0.17;
    this.trickCount = 0;
    this.trickSpin = 0;
    this.trickFlip = 0;
  }

  public bounceMogul(): void {
    if (this.airborne) return;
    this.airborne = true;
    this.vy = 5.4 + this.speed * 0.06;
  }

  public crash(): boolean {
    if (this.crashTimer > 0 || this.invulnTimer > 0 || this.grabbedByYeti) return false;
    this.crashTimer = 0.85;
    this.invulnTimer = 1.35;
    this.speed = Math.min(this.speed * 0.2, 4);
    this.vy = 0;
    this.airborne = false;
    this.heightAboveGround = 0;
    this.trickCount = 0;
    this.trickSpin = 0;
    this.trickFlip = 0;
    return true;
  }

  public update(
    dt: number,
    input: InputState,
    terrain: Terrain,
    time: number,
    callbacks: {
      onJump: (isRamp: boolean) => void;
      onTrick: (res: TrickResult) => void;
      onLand: (clean: boolean, trickPoints: number) => void;
      onCrash: () => void;
    }
  ): void {
    if (this.grabbedByYeti) return;

    if (this.invulnTimer > 0) this.invulnTimer -= dt;

    if (this.crashTimer > 0) {
      this.crashTimer -= dt;
      this.speed = Math.max(0, this.speed - 22 * dt);
      const vx = Math.sin(this.carveAngle) * this.speed;
      const vz = -Math.cos(this.carveAngle) * this.speed;
      this.x += vx * dt;
      this.z += vz * dt;
      this.y = terrain.getHeightAt(this.x, this.z);
      this.syncVisuals(dt, time);
      return;
    }

    // Steering response (slightly tighter on snow, gentler in mid-air)
    const maxCarve = 1.06; // ~60 degrees
    const targetAngle = input.steer * maxCarve;
    const steerLerp = this.airborne ? 2.5 : 8.5;
    this.carveAngle += (targetAngle - this.carveAngle) * Math.min(1, steerLerp * dt);

    // Speed & downhill acceleration
    this.boosting = input.boost && !input.brake;
    const downhillAlignment = Math.cos(this.carveAngle);
    const carveDrag = Math.abs(Math.sin(this.carveAngle));

    const targetMax = this.boosting ? this.maxBoostSpeed : this.maxNormalSpeed;
    const accel = (this.boosting ? 25 : 15.5) * downhillAlignment;
    const drag = (0.38 + carveDrag * 0.85) * (this.speed / targetMax);

    if (input.brake && !this.airborne) {
      this.speed = Math.max(4.5, this.speed - 28 * dt);
    } else {
      this.speed += (accel - drag * 11) * dt;
      if (this.speed > targetMax) {
        this.speed += (targetMax - this.speed) * Math.min(1, 3.8 * dt);
      }
      this.speed = Math.max(6.5, this.speed);
    }

    // Jump or mid-air trick trigger
    if (input.jumpPressed) {
      if (!this.airborne) {
        this.airborne = true;
        this.vy = 7.4;
        this.trickCount = 0;
        this.trickSpin = 0;
        this.trickFlip = 0;
        callbacks.onJump(false);
      } else if (this.heightAboveGround > 0.65 && this.trickAnimTimer <= 0.05) {
        this.trickCount++;
        this.activeTrickKind = (this.trickCount - 1) % TRICK_NAMES.length;
        this.trickAnimTimer = 0.42;
        const points = 50 * this.trickCount;
        callbacks.onTrick({
          name: TRICK_NAMES[this.activeTrickKind],
          points,
          combo: this.trickCount,
        });
      }
    }

    // Advance horizontal position
    const vx = Math.sin(this.carveAngle) * this.speed;
    const vz = -Math.cos(this.carveAngle) * this.speed;
    this.x += vx * dt;
    this.z += vz * dt;

    // Soft mountain boundary walls (±72m) so players stay in the scenic valley
    if (this.x < -72) {
      this.x = -72;
      this.carveAngle = Math.max(0.15, this.carveAngle);
    } else if (this.x > 72) {
      this.x = 72;
      this.carveAngle = Math.min(-0.15, this.carveAngle);
    }

    const groundY = terrain.getHeightAt(this.x, this.z);

    if (this.airborne) {
      this.vy -= 26.5 * dt;
      this.heightAboveGround += this.vy * dt;

      if (this.trickAnimTimer > 0) {
        this.trickAnimTimer = Math.max(0, this.trickAnimTimer - dt);
        if (this.activeTrickKind === 0 || this.activeTrickKind === 4) {
          this.trickSpin += Math.PI * 2 * (dt / 0.42);
        } else if (this.activeTrickKind === 2) {
          this.trickFlip += Math.PI * 2 * (dt / 0.42);
        }
      }

      if (this.heightAboveGround <= 0) {
        this.heightAboveGround = 0;
        this.airborne = false;
        this.vy = 0;
        // If you started a flip/spin way too late right as you hit the snow, wipeout!
        const failedLanding = this.trickAnimTimer > 0.19 && this.trickCount > 0;
        if (failedLanding) {
          this.crash();
          callbacks.onLand(false, 0);
          callbacks.onCrash();
        } else {
          const bonus = this.trickCount > 0 ? this.trickCount * 40 : 0;
          callbacks.onLand(true, bonus);
        }
        this.trickSpin = 0;
        this.trickFlip = 0;
        this.trickAnimTimer = 0;
        this.trickCount = 0;
      }
    }

    this.y = groundY + this.heightAboveGround;
    this.syncVisuals(dt, time);
  }

  private syncVisuals(_dt: number, time: number): void {
    this.group.position.set(this.x, this.y, this.z);

    if (this.crashTimer > 0) {
      // Comical voxel faceplant tumble!
      this.group.rotation.set(
        -Math.PI * 0.44,
        -this.carveAngle + Math.sin(this.crashTimer * 18) * 0.3,
        Math.sin(this.crashTimer * 14) * 0.25
      );
      return;
    }

    const leanRoll = -this.carveAngle * 0.34;
    const slopePitch = this.airborne ? Math.min(0.28, this.vy * 0.025) : -SLOPE_ANGLE_RAD;
    const tuckOffset = this.boosting && !this.airborne ? -0.22 : 0;

    this.group.rotation.set(
      slopePitch + this.trickFlip,
      -this.carveAngle + this.trickSpin,
      leanRoll
    );

    // Tuck body lower when boosting
    this.bodyGroup.position.y = tuckOffset;
    this.bodyGroup.rotation.x = this.boosting && !this.airborne ? -0.32 : 0;

    // Spread-eagle / pole animation
    const spread = this.airborne && this.trickAnimTimer > 0 && this.activeTrickKind === 1 ? 1.15 : 0;
    const poleSway = Math.sin(time * (this.boosting ? 16 : 9)) * 0.08;
    this.leftArm.rotation.z = -spread - 0.14 + poleSway;
    this.rightArm.rotation.z = spread + 0.14 - poleSway;

    // Animate 1st-person viewmodel (skis & poles)
    const fpCarveTilt = -this.carveAngle * 0.22;
    const fpAirLift = this.airborne ? Math.min(0.32, this.heightAboveGround * 0.06) : 0;
    const fpTrickKick = this.trickAnimTimer > 0 ? Math.sin((this.trickAnimTimer / 0.42) * Math.PI) * 0.35 : 0;
    this.fpSkis.position.set(0, fpAirLift + fpTrickKick, this.boosting ? 0.18 : 0);
    this.fpSkis.rotation.set(
      fpAirLift * 0.8 + fpTrickKick * 1.1,
      -this.carveAngle * 0.28,
      fpCarveTilt
    );

    const poleBob = this.airborne ? 0.12 : Math.sin(time * (this.boosting ? 18 : 10)) * 0.025;
    this.fpLeftPole.position.y = -0.44 + poleBob + (this.boosting ? 0.08 : 0);
    this.fpRightPole.position.y = -0.44 - poleBob + (this.boosting ? 0.08 : 0);
    this.fpLeftPole.rotation.z = 0.12 + fpCarveTilt - spread * 0.4;
    this.fpRightPole.rotation.z = -0.12 + fpCarveTilt + spread * 0.4;
  }

  public rebase(deltaZ: number, deltaY: number): void {
    this.z += deltaZ;
    this.y += deltaY;
    this.group.position.z += deltaZ;
    this.group.position.y += deltaY;
  }
}
