import * as THREE from 'three';
import { buildVoxelMesh } from '../engine/VoxelBuilder';
import { Skier } from './Skier';
import { Terrain } from '../world/Terrain';
import { WorldManager } from '../world/WorldManager';

export type YetiState = 'dormant' | 'ambush' | 'chasing' | 'eating';

export class AbominableSnowman {
  public readonly group = new THREE.Group();
  public state: YetiState = 'dormant';

  public x = 0;
  public y = 0;
  public z = 0;
  public nextTriggerDist = 2000;
  public survivedCount = 0;

  // Hierarchical voxel rig joints
  private readonly pelvis = new THREE.Group();
  private readonly torso = new THREE.Group();
  private readonly head = new THREE.Group();
  private readonly jaw = new THREE.Group();
  private readonly leftArm = new THREE.Group();
  private readonly rightArm = new THREE.Group();
  private readonly leftLeg = new THREE.Group();
  private readonly rightLeg = new THREE.Group();
  private readonly toothpick: THREE.Mesh;
  private readonly capturedSkierProp: THREE.Mesh;

  private stridePhase = 0;
  private lastFootstepHalf = 0;
  private stateTimer = 0;
  private outrunTimer = 0;
  private chompPlayed = false;

  // Classic SkiFree speed balance: faster than normal cruise (26.5), slower than Fast Mode (35.5)!
  private readonly chaseSpeed = 30.8;

  constructor() {
    const furDark = 0x6b7a8c;
    const furMid = 0x8b9bad;
    const furLight = 0xb5c3d1;
    const frostTip = 0xe8f1fa;
    const mouthRed = 0xb91c1c;
    const eyeGlow = 0xef4444;
    const toothWhite = 0xfefce8;
    const clawDark = 0x334155;

    // Torso & shaggy fur tufts (tall, slightly lanky classic SkiFree proportions)
    const torsoMesh = buildVoxelMesh([
      // Core shaggy chest/belly
      { x: 0, y: 0.72, z: 0, w: 1.48, h: 1.45, d: 0.96, color: furMid },
      // Broad hunched shoulders with frosty snow caps
      { x: 0, y: 1.38, z: -0.04, w: 1.88, h: 0.44, d: 1.06, color: furLight },
      { x: 0, y: 1.62, z: -0.02, w: 1.56, h: 0.16, d: 0.84, color: frostTip },
      // Shaggy voxel fur skirt & chest tufts
      { x: -0.66, y: 0.25, z: 0.28, w: 0.42, h: 0.56, d: 0.45, color: furDark },
      { x: 0.66, y: 0.25, z: 0.28, w: 0.42, h: 0.56, d: 0.45, color: furDark },
      { x: 0, y: 0.12, z: -0.34, w: 1.25, h: 0.44, d: 0.36, color: furDark },
      { x: 0, y: 0.95, z: -0.52, w: 0.98, h: 0.78, d: 0.26, color: furLight },
    ]);
    this.torso.add(torsoMesh);

    // Head with fierce shaggy brow, glowing red eyes & upper fangs
    const headMesh = buildVoxelMesh([
      // Upper skull
      { x: 0, y: 0.44, z: 0, w: 1.18, h: 0.76, d: 1.02, color: furLight },
      // Wild shaggy voxel hair crest on top
      { x: 0, y: 0.92, z: 0.04, w: 0.94, h: 0.3, d: 0.88, color: furDark },
      { x: -0.32, y: 1.06, z: 0, w: 0.28, h: 0.24, d: 0.34, color: frostTip },
      { x: 0.28, y: 1.08, z: -0.08, w: 0.3, h: 0.28, d: 0.34, color: furMid },
      // Angry projecting brow ridge (faces -Z downhill toward skier!)
      { x: 0, y: 0.62, z: -0.54, w: 1.04, h: 0.22, d: 0.22, color: furDark },
      // Fierce glowing red eyes + dark sockets
      { x: -0.28, y: 0.45, z: -0.53, w: 0.24, h: 0.2, d: 0.12, color: 0x0f172a },
      { x: 0.28, y: 0.45, z: -0.53, w: 0.24, h: 0.2, d: 0.12, color: 0x0f172a },
      { x: -0.28, y: 0.45, z: -0.57, w: 0.14, h: 0.12, d: 0.08, color: eyeGlow },
      { x: 0.28, y: 0.45, z: -0.57, w: 0.14, h: 0.12, d: 0.08, color: eyeGlow },
      // Open crimson mouth roof
      { x: 0, y: 0.16, z: -0.44, w: 0.88, h: 0.24, d: 0.32, color: mouthRed },
      // Sharp upper voxel fangs
      { x: -0.3, y: 0.04, z: -0.54, w: 0.14, h: 0.18, d: 0.12, color: toothWhite },
      { x: -0.08, y: 0.06, z: -0.54, w: 0.12, h: 0.14, d: 0.12, color: toothWhite },
      { x: 0.12, y: 0.06, z: -0.54, w: 0.12, h: 0.14, d: 0.12, color: toothWhite },
      { x: 0.3, y: 0.04, z: -0.54, w: 0.14, h: 0.18, d: 0.12, color: toothWhite },
    ]);
    this.head.position.set(0, 1.56, -0.08);
    this.head.add(headMesh);

    // Hinged lower jaw with lower teeth!
    const jawMesh = buildVoxelMesh([
      { x: 0, y: -0.14, z: -0.24, w: 0.96, h: 0.28, d: 0.72, color: furMid },
      { x: 0, y: -0.02, z: -0.34, w: 0.76, h: 0.12, d: 0.46, color: mouthRed },
      // Lower jagged teeth
      { x: -0.26, y: 0.06, z: -0.52, w: 0.14, h: 0.16, d: 0.12, color: toothWhite },
      { x: 0.0, y: 0.05, z: -0.52, w: 0.14, h: 0.14, d: 0.12, color: toothWhite },
      { x: 0.26, y: 0.06, z: -0.52, w: 0.14, h: 0.16, d: 0.12, color: toothWhite },
    ]);
    this.jaw.position.set(0, 0.08, -0.02);
    this.jaw.add(jawMesh);
    this.head.add(this.jaw);
    this.torso.add(this.head);

    // Long, lanky SkiFree flailing arms with shaggy cuffs & claws
    const buildArm = (side: -1 | 1): THREE.Mesh =>
      buildVoxelMesh([
        // Upper arm
        { x: side * 0.12, y: -0.42, z: 0, w: 0.42, h: 0.94, d: 0.42, color: furDark },
        // Shaggy forearm
        { x: side * 0.16, y: -1.16, z: -0.1, w: 0.48, h: 0.88, d: 0.48, color: furMid },
        // Giant voxel mitt & claws
        { x: side * 0.18, y: -1.68, z: -0.18, w: 0.56, h: 0.42, d: 0.56, color: furLight },
        { x: side * 0.06, y: -1.94, z: -0.36, w: 0.12, h: 0.24, d: 0.16, color: clawDark },
        { x: side * 0.22, y: -1.94, z: -0.36, w: 0.12, h: 0.24, d: 0.16, color: clawDark },
        { x: side * 0.36, y: -1.94, z: -0.36, w: 0.12, h: 0.24, d: 0.16, color: clawDark },
      ]);

    this.leftArm.position.set(-1.02, 1.38, 0);
    this.leftArm.add(buildArm(-1));

    this.rightArm.position.set(1.02, 1.38, 0);
    this.rightArm.add(buildArm(1));

    // Tiny iconic SkiFree toothpick held in right hand after eating!
    this.toothpick = buildVoxelMesh(
      [{ x: 0, y: 0, z: 0, w: 0.08, h: 0.08, d: 0.72, color: 0xfde68a }],
      false
    );
    this.toothpick.position.set(0.18, -1.72, -0.58);
    this.toothpick.visible = false;
    this.rightArm.add(this.toothpick);

    // Mini captured-skier prop for the chomp sequence
    this.capturedSkierProp = buildVoxelMesh(
      [
        { x: 0, y: 0, z: 0, w: 0.56, h: 0.62, d: 0.38, color: 0x1d7dfa },
        { x: 0, y: 0.48, z: 0, w: 0.42, h: 0.4, d: 0.4, color: 0xffd1aa },
        { x: 0, y: 0.72, z: 0, w: 0.46, h: 0.2, d: 0.44, color: 0xe63946 },
        { x: -0.14, y: -0.52, z: 0, w: 0.2, h: 0.52, d: 0.22, color: 0x1d3557 },
        { x: 0.14, y: -0.52, z: 0, w: 0.2, h: 0.52, d: 0.22, color: 0x1d3557 },
      ],
      false
    );
    this.capturedSkierProp.position.set(0, 1.4, -0.92);
    this.capturedSkierProp.visible = false;
    this.torso.add(this.capturedSkierProp);

    this.torso.add(this.leftArm, this.rightArm);

    // Chunky loping legs & giant Yeti feet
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

    this.pelvis.position.set(0, 1.24, 0);
    this.pelvis.add(this.torso, this.leftLeg, this.rightLeg);
    this.group.add(this.pelvis);

    this.group.visible = false;
  }

  public reset(): void {
    this.state = 'dormant';
    this.nextTriggerDist = 2000;
    this.survivedCount = 0;
    this.stateTimer = 0;
    this.outrunTimer = 0;
    this.stridePhase = 0;
    this.chompPlayed = false;
    this.group.visible = false;
    this.toothpick.visible = false;
    this.capturedSkierProp.visible = false;
  }

  public getDistanceTo(skier: Skier): number {
    return Math.hypot(this.x - skier.x, this.z - skier.z);
  }

  public getThreatLevel(skier: Skier): number {
    if (this.state !== 'ambush' && this.state !== 'chasing') return 0;
    const dist = this.getDistanceTo(skier);
    return Math.max(0, Math.min(1, 1 - (dist - 4) / 48));
  }

  public spawnAmbush(
    skier: Skier,
    terrain: Terrain,
    world: WorldManager,
    onRoar: () => void
  ): void {
    this.state = 'ambush';
    this.stateTimer = 0;
    this.outrunTimer = 0;
    this.chompPlayed = false;
    this.toothpick.visible = false;
    this.capturedSkierProp.visible = false;

    // Burst from the flank slightly AHEAD-SIDE so players see him leap out of the trees even in 1st-person!
    const side = Math.random() < 0.5 ? -1 : 1;
    this.x = skier.x + side * 22;
    this.z = skier.z - 16;
    this.y = terrain.getHeightAt(this.x, this.z);

    this.group.visible = true;
    this.group.position.set(this.x, this.y, this.z);
    world.emitBurst(this.x, this.y + 1.5, this.z, 18, 0xf4f9ff, 9, 8, 1.4);
    onRoar();
  }

  public update(
    dt: number,
    skier: Skier,
    terrain: Terrain,
    world: WorldManager,
    callbacks: {
      onRoar: () => void;
      onStomp: (proximity: number) => void;
      onCatchSkier: () => void;
      onChomp: () => void;
      onOutran: () => void;
    }
  ): void {
    const distance = terrain.getDistanceMeters(skier.z);

    if (this.state === 'dormant') {
      if (distance >= this.nextTriggerDist) {
        this.spawnAmbush(skier, terrain, world, callbacks.onRoar);
      }
      return;
    }

    this.stateTimer += dt;

    if (this.state === 'ambush') {
      // Dramatic entrance: leap up with arms thrown wide and jaw snapping open!
      const dx = skier.x - this.x;
      const dz = skier.z - this.z;
      this.group.rotation.y = Math.atan2(-dx, -dz);

      const hop = Math.sin(Math.min(1, this.stateTimer / 0.55) * Math.PI) * 1.6;
      this.y = terrain.getHeightAt(this.x, this.z);
      this.group.position.set(this.x, this.y + hop, this.z);

      this.leftArm.rotation.set(-2.5, 0, -0.55);
      this.rightArm.rotation.set(-2.5, 0, 0.55);
      this.jaw.rotation.x = 0.65;
      this.torso.rotation.x = -0.12;

      if (this.stateTimer >= 0.55) {
        this.state = 'chasing';
        this.stateTimer = 0;
      }
      return;
    }

    if (this.state === 'chasing') {
      // Intercept vector aimed slightly ahead of skier so the chase feels relentless
      const leadZ = skier.z - Math.min(8, skier.speed * 0.25);
      const dx = skier.x - this.x;
      const dz = leadZ - this.z;
      const distToLead = Math.hypot(dx, dz) || 1;

      // Rubber-band slightly if way far behind (>60m) unless player is actively boosting!
      const distToSkier = this.getDistanceTo(skier);
      const boostEscape = skier.boosting && distToSkier > 28;
      const effectiveSpeed = boostEscape
        ? this.chaseSpeed * 0.98
        : distToSkier > 44
          ? this.chaseSpeed + 3.2
          : this.chaseSpeed;

      this.x += (dx / distToLead) * effectiveSpeed * dt;
      this.z += (dz / distToLead) * effectiveSpeed * dt;
      this.y = terrain.getHeightAt(this.x, this.z);

      // Face toward the skier
      const faceYaw = Math.atan2(-dx, -dz);
      this.group.rotation.y = faceYaw;

      // Unstoppable Yeti smashes small trees & stumps in his path!
      for (const obs of world.obstacles) {
        if (!obs.active || obs.smashed || obs.kind === 'ramp' || obs.kind === 'mogul') continue;
        const odx = obs.x - this.x;
        const odz = obs.z - this.z;
        if (odx * odx + odz * odz < (obs.radius + 1.45) ** 2) {
          obs.smashed = true;
          world.updateObstacleMatrix(obs);
          world.emitBurst(obs.x, obs.y + 1.4, obs.z, 10, 0x2ea057, 7, 7, 1.2);
          world.emitBurst(obs.x, obs.y + 1.0, obs.z, 8, 0xf4f9ff, 8, 6, 1.1);
        }
      }

      // Frantic bounding lope + classic SkiFree flailing arms!
      this.stridePhase += dt * 13.5;
      const stride = Math.sin(this.stridePhase);
      const bounce = Math.abs(Math.cos(this.stridePhase)) * 0.62;

      this.group.position.set(this.x, this.y + bounce, this.z);
      this.torso.rotation.x = -0.24 + Math.sin(this.stridePhase * 2) * 0.08;
      this.torso.rotation.z = stride * 0.14;

      // Overhead flailing homage to 1991 SkiFree Yeti!
      this.leftArm.rotation.set(-2.25 + stride * 0.85, 0, -0.35 - Math.abs(stride) * 0.35);
      this.rightArm.rotation.set(-2.25 - stride * 0.85, 0, 0.35 + Math.abs(stride) * 0.35);

      this.leftLeg.rotation.x = stride * 0.92;
      this.rightLeg.rotation.x = -stride * 0.92;
      this.jaw.rotation.x = 0.28 + Math.abs(stride) * 0.32;

      // Stamp footprints + bass stomp audio on each footfall
      const halfStep = Math.floor(this.stridePhase / Math.PI);
      if (halfStep !== this.lastFootstepHalf) {
        this.lastFootstepHalf = halfStep;
        const footSide = halfStep % 2 === 0 ? -0.55 : 0.55;
        terrain.addYetiFootprint(this.x + footSide, this.z, faceYaw);
        world.emitBurst(this.x + footSide, this.y + 0.2, this.z, 4, 0xdbeafe, 4, 3.5, 0.9);
        callbacks.onStomp(this.getThreatLevel(skier));
      }

      // Check catch condition (skier can still jump RIGHT over his head if super high!)
      if (distToSkier < 2.35 && skier.heightAboveGround < 2.4) {
        this.state = 'eating';
        this.stateTimer = 0;
        this.chompPlayed = false;
        skier.grabbedByYeti = true;
        skier.group.visible = false;
        skier.fpViewGroup.visible = false;
        this.capturedSkierProp.visible = true;
        // Turn Yeti downhill toward the showcase camera
        this.group.rotation.y = 0;
        world.emitBurst(this.x, this.y + 1.8, this.z, 16, 0xe63946, 7, 8, 1.0);
        world.emitBurst(this.x, this.y + 1.5, this.z, 16, 0xf8fafc, 8, 7, 1.1);
        callbacks.onCatchSkier();
        return;
      }

      // Check if skilled player outran the Yeti using Fast Mode!
      if (skier.z < this.z - 68) {
        this.outrunTimer += dt;
        if (this.outrunTimer > 2.2) {
          this.state = 'dormant';
          this.group.visible = false;
          this.survivedCount++;
          this.nextTriggerDist = distance + 2000;
          callbacks.onOutran();
        }
      } else {
        this.outrunTimer = Math.max(0, this.outrunTimer - dt);
      }
      return;
    }

    if (this.state === 'eating') {
      this.y = terrain.getHeightAt(this.x, this.z);
      if (this.stateTimer < 1.35) {
        // Phase A: Lift skier to open mouth and chomp 3 times!
        if (!this.chompPlayed && this.stateTimer > 0.25) {
          this.chompPlayed = true;
          callbacks.onChomp();
        }
        const chomp = Math.abs(Math.sin(this.stateTimer * 12));
        this.group.position.set(this.x, this.y, this.z);
        this.torso.rotation.set(0.08, 0, Math.sin(this.stateTimer * 10) * 0.08);
        this.leftArm.rotation.set(-1.35, 0.35, 0.35);
        this.rightArm.rotation.set(-1.35, -0.35, -0.35);
        this.leftLeg.rotation.x = 0;
        this.rightLeg.rotation.x = 0;
        this.jaw.rotation.x = 0.1 + chomp * 0.72;

        // Skier shrinks into the jaws!
        const swallow = Math.max(0.01, 1 - this.stateTimer / 1.15);
        this.capturedSkierProp.scale.setScalar(swallow);
        this.capturedSkierProp.position.set(0, 1.55 + (1 - swallow) * 0.2, -0.85 + (1 - swallow) * 0.4);
      } else {
        // Phase B: Iconic SkiFree joyful victory hops + waving arms + toothpick!
        this.capturedSkierProp.visible = false;
        this.toothpick.visible = this.stateTimer > 2.6;

        const hopPhase = (this.stateTimer - 1.35) * 9.5;
        const hopHeight = Math.abs(Math.sin(hopPhase)) * 1.15;
        this.group.position.set(this.x, this.y + hopHeight, this.z);

        this.torso.rotation.set(0, 0, Math.sin(hopPhase) * 0.12);
        this.leftLeg.rotation.x = Math.sin(hopPhase) * 0.32;
        this.rightLeg.rotation.x = -Math.sin(hopPhase) * 0.32;
        this.jaw.rotation.x = 0.25 + Math.abs(Math.sin(hopPhase * 0.5)) * 0.18;

        if (this.toothpick.visible) {
          // Proudly picking teeth with the toothpick while left arm waves!
          this.leftArm.rotation.set(-2.5, 0, -0.35 + Math.sin(hopPhase) * 0.3);
          this.rightArm.rotation.set(-1.65 + Math.sin(hopPhase * 1.4) * 0.14, -0.42, -0.2);
        } else {
          // Classic joyful SkiFree victory arm-waving jumps!
          this.leftArm.rotation.set(-2.7, 0, -0.45 + Math.sin(hopPhase) * 0.45);
          this.rightArm.rotation.set(-2.7, 0, 0.45 - Math.sin(hopPhase) * 0.45);
        }
      }
    }
  }

  public rebase(deltaZ: number, deltaY: number): void {
    this.z += deltaZ;
    this.y += deltaY;
    this.group.position.z += deltaZ;
    this.group.position.y += deltaY;
  }
}
