import * as THREE from 'three';
import { buildVoxelMesh } from '../engine/VoxelBuilder';
import { Skier } from './Skier';
import { SLOPE_ANGLE_RAD, Terrain } from '../world/Terrain';
import { WorldManager } from '../world/WorldManager';

export type YetiState = 'dormant' | 'ambush' | 'chasing' | 'exhausted' | 'eating';
export type YetiVocalState = 'none' | 'roar' | 'laugh' | 'growl';

interface SonicWaveRing {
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

export class AbominableSnowman {
  public readonly group = new THREE.Group();
  public readonly effectsGroup = new THREE.Group();
  public state: YetiState = 'dormant';

  public x = 0;
  public y = 0;
  public z = 0;
  public nextTriggerDist = 2000;
  public survivedCount = 0;

  // Live acoustic pulse (0..1) & vocalization state for the visual sound-proximity cue
  public soundPulse = 0;
  public vocalState: YetiVocalState = 'none';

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

  // Pooled 3D expanding acoustic shockwave rings in the snow
  private readonly waveRings: SonicWaveRing[] = [];
  private waveCursor = 0;

  private stridePhase = 0;
  private lastFootstepHalf = 0;
  private stateTimer = 0;
  private outrunTimer = 0;
  private chompPlayed = false;
  private victoryLaughPlayed = false;

  // Voice, evil laugh, clumsy stubbed toe & sneeze timers
  private laughTimer = 1.6;
  private growlTimer = 2.4;
  private vocalAnimTimer = 0;
  private stubToeTimer = 0;
  private sneezeTimer = 10.5;
  private sneezeAnimTimer = 0;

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

    // Torso, shaggy fur tufts & cozy red-and-white striped Danish wool scarf!
    const torsoMesh = buildVoxelMesh([
      { x: 0, y: 0.72, z: 0, w: 1.48, h: 1.45, d: 0.96, color: furMid },
      { x: 0, y: 1.38, z: -0.04, w: 1.88, h: 0.44, d: 1.06, color: furLight },
      { x: 0, y: 1.62, z: -0.02, w: 1.56, h: 0.16, d: 0.84, color: frostTip },
      { x: -0.66, y: 0.25, z: 0.28, w: 0.42, h: 0.56, d: 0.45, color: furDark },
      { x: 0.66, y: 0.25, z: 0.28, w: 0.42, h: 0.56, d: 0.45, color: furDark },
      { x: 0, y: 0.12, z: -0.34, w: 1.25, h: 0.44, d: 0.36, color: furDark },
      { x: 0, y: 0.95, z: -0.52, w: 0.98, h: 0.78, d: 0.26, color: furLight },
      // Cozy red-and-white wool scarf + trailing scarf end
      { x: 0, y: 1.54, z: -0.04, w: 1.34, h: 0.24, d: 1.04, color: 0xdc2626 },
      { x: -0.34, y: 1.54, z: -0.57, w: 0.26, h: 0.26, d: 0.08, color: 0xf8fafc },
      { x: 0.28, y: 1.54, z: -0.57, w: 0.26, h: 0.26, d: 0.08, color: 0xf8fafc },
      { x: 0.48, y: 1.12, z: -0.58, w: 0.28, h: 0.68, d: 0.14, color: 0xdc2626 },
      { x: 0.48, y: 0.96, z: -0.6, w: 0.3, h: 0.15, d: 0.16, color: 0xf8fafc },
    ]);
    this.torso.add(torsoMesh);

    // Head with fierce shaggy brow, glowing red eyes & upper fangs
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
      { x: -0.08, y: 0.06, z: -0.54, w: 0.12, h: 0.14, d: 0.12, color: toothWhite },
      { x: 0.12, y: 0.06, z: -0.54, w: 0.12, h: 0.14, d: 0.12, color: toothWhite },
      { x: 0.3, y: 0.04, z: -0.54, w: 0.14, h: 0.18, d: 0.12, color: toothWhite },
    ]);
    this.head.position.set(0, 1.56, -0.08);
    this.head.add(headMesh);

    // Hinged lower jaw with lower teeth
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

    // Long, lanky SkiFree flailing arms with mismatched cozy winter cuffs & claws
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

    // Tiny iconic SkiFree toothpick held in right hand after eating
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

    // 4 pooled octagonal retro-voxel sonic shockwave rings in the snow
    const ringGeo = new THREE.RingGeometry(0.72, 1.0, 8);
    ringGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 4; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xfef08a,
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
        maxAge: 0.55,
        maxScale: 6,
        active: false,
      });
    }
  }

  private emitSonicRing(
    x: number,
    y: number,
    z: number,
    color: number,
    maxScale: number,
    maxAge: number
  ): void {
    const ring = this.waveRings[this.waveCursor];
    this.waveCursor = (this.waveCursor + 1) % this.waveRings.length;
    ring.x = x;
    ring.y = y + 0.16;
    ring.z = z;
    ring.age = 0;
    ring.maxAge = maxAge;
    ring.maxScale = maxScale;
    ring.active = true;
    ring.mat.color.setHex(color);
    ring.mat.opacity = 0.78;
    ring.mesh.position.set(ring.x, ring.y, ring.z);
    ring.mesh.rotation.set(SLOPE_ANGLE_RAD, 0, 0);
    ring.mesh.scale.setScalar(0.9);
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
      ring.mesh.scale.setScalar(0.9 + eased * ring.maxScale);
      ring.mat.opacity = (1 - p) * 0.72;
    }
  }

  public reset(): void {
    this.state = 'dormant';
    this.nextTriggerDist = 2000;
    this.survivedCount = 0;
    this.stateTimer = 0;
    this.outrunTimer = 0;
    this.stridePhase = 0;
    this.chompPlayed = false;
    this.victoryLaughPlayed = false;
    this.soundPulse = 0;
    this.vocalState = 'none';
    this.vocalAnimTimer = 0;
    this.laughTimer = 1.4;
    this.growlTimer = 2.2;
    this.stubToeTimer = 0;
    this.sneezeTimer = 10.5;
    this.sneezeAnimTimer = 0;
    this.group.visible = false;
    this.toothpick.visible = false;
    this.capturedSkierProp.visible = false;
    for (const ring of this.waveRings) {
      ring.active = false;
      ring.mesh.visible = false;
    }
  }

  public getDistanceTo(skier: Skier): number {
    return Math.hypot(this.x - skier.x, this.z - skier.z);
  }

  public getStereoPan(skier: Skier): number {
    return Math.max(-0.85, Math.min(0.85, (this.x - skier.x) / 18));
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
    onRoar: (pan: number) => void
  ): void {
    this.state = 'ambush';
    this.stateTimer = 0;
    this.outrunTimer = 0;
    this.chompPlayed = false;
    this.victoryLaughPlayed = false;
    this.laughTimer = 1.35;
    this.growlTimer = 2.3;
    this.stubToeTimer = 0;
    this.sneezeTimer = 9 + Math.random() * 5;
    this.sneezeAnimTimer = 0;
    this.soundPulse = 1.0;
    this.vocalState = 'roar';
    this.vocalAnimTimer = 0.72;
    this.toothpick.visible = false;
    this.capturedSkierProp.visible = false;

    const side = Math.random() < 0.5 ? -1 : 1;
    this.x = skier.x + side * 22;
    this.z = skier.z - 16;
    this.y = terrain.getHeightAt(this.x, this.z);

    this.group.visible = true;
    this.group.position.set(this.x, this.y, this.z);
    world.emitBurst(this.x, this.y + 1.5, this.z, 18, 0xf4f9ff, 9, 8, 1.4);
    this.emitSonicRing(this.x, this.y, this.z, 0xef4444, 10.5, 0.65);
    onRoar(this.getStereoPan(skier));
  }

  public update(
    dt: number,
    skier: Skier,
    terrain: Terrain,
    world: WorldManager,
    callbacks: {
      onRoar: (pan: number) => void;
      onLaugh: (proximity: number, pan: number, isVictory: boolean) => void;
      onGrowl: (proximity: number, pan: number) => void;
      onStomp: (proximity: number, pan: number) => void;
      onStubToe?: (pan: number) => void;
      onSneeze?: (pan: number) => void;
      onExhausted?: (pan: number) => void;
      onCatchSkier: (pan: number) => void;
      onChomp: (pan: number) => void;
      onOutran: () => void;
    }
  ): void {
    this.updateSonicRings(dt);

    // Decay visual acoustic pulse smoothly
    this.soundPulse = Math.max(0, this.soundPulse - dt * 2.4);
    if (this.vocalAnimTimer > 0) {
      this.vocalAnimTimer -= dt;
      if (this.vocalState === 'laugh') {
        const syllableWave = Math.abs(Math.sin(this.vocalAnimTimer * 16));
        this.soundPulse = Math.max(this.soundPulse, 0.45 + syllableWave * 0.55);
      }
      if (this.vocalAnimTimer <= 0) {
        this.vocalState = 'none';
      }
    }

    const distance = terrain.getDistanceMeters(skier.z);

    if (this.state === 'dormant') {
      if (distance >= this.nextTriggerDist) {
        this.spawnAmbush(skier, terrain, world, callbacks.onRoar);
      }
      return;
    }

    this.stateTimer += dt;
    const pan = this.getStereoPan(skier);

    if (this.state === 'ambush') {
      const dx = skier.x - this.x;
      const dz = skier.z - this.z;
      this.group.rotation.y = Math.atan2(-dx, -dz);

      const hop = Math.sin(Math.min(1, this.stateTimer / 0.55) * Math.PI) * 1.6;
      this.y = terrain.getHeightAt(this.x, this.z);
      this.group.position.set(this.x, this.y + hop, this.z);

      this.leftArm.rotation.set(-2.5, 0, -0.55);
      this.rightArm.rotation.set(-2.5, 0, 0.55);
      this.jaw.rotation.x = 0.68;
      this.torso.rotation.x = -0.12;

      if (this.stateTimer >= 0.55) {
        this.state = 'chasing';
        this.stateTimer = 0;
      }
      return;
    }

    if (this.state === 'exhausted') {
      // Slumped over panting with hands on knees after the skier outruns him!
      this.y = terrain.getHeightAt(this.x, this.z);
      const pant = Math.sin(this.stateTimer * 7.5);
      this.group.position.set(this.x, this.y - 0.15, this.z);
      this.pelvis.position.y = 1.15;
      this.torso.rotation.set(-0.68 + pant * 0.08, 0, 0);
      this.head.rotation.set(0.35 + pant * 0.06, 0, 0);
      this.leftArm.rotation.set(-0.55, 0, -0.12);
      this.rightArm.rotation.set(-0.55, 0, 0.12);
      this.leftLeg.rotation.set(-0.22, 0, -0.1);
      this.rightLeg.rotation.set(-0.22, 0, 0.1);
      this.jaw.rotation.x = 0.35 + Math.abs(pant) * 0.2;

      if (this.stateTimer > 2.6 || skier.z < this.z - 120) {
        this.state = 'dormant';
        this.group.visible = false;
        this.pelvis.position.y = 1.24;
        this.head.rotation.set(0, 0, 0);
        this.soundPulse = 0;
        this.vocalState = 'none';
        this.survivedCount++;
        this.nextTriggerDist = distance + 2000;
        callbacks.onOutran();
      }
      return;
    }

    if (this.state === 'chasing') {
      this.stubToeTimer = Math.max(0, this.stubToeTimer - dt);
      this.sneezeAnimTimer = Math.max(0, this.sneezeAnimTimer - dt);

      const leadZ = skier.z - Math.min(8, skier.speed * 0.25);
      const dx = skier.x - this.x;
      const dz = leadZ - this.z;
      const distToLead = Math.hypot(dx, dz) || 1;

      const distToSkier = this.getDistanceTo(skier);
      const proximity = this.getThreatLevel(skier);
      const boostEscape = skier.boosting && distToSkier > 28;
      let effectiveSpeed = boostEscape
        ? this.chaseSpeed * 0.98
        : distToSkier > 44
          ? this.chaseSpeed + 3.2
          : this.chaseSpeed;

      // Clumsy stubbed-toe hop briefly slows him down!
      if (this.stubToeTimer > 0) {
        effectiveSpeed *= 0.38;
      }

      this.x += (dx / distToLead) * effectiveSpeed * dt;
      this.z += (dz / distToLead) * effectiveSpeed * dt;
      this.y = terrain.getHeightAt(this.x, this.z);

      const faceYaw = Math.atan2(-dx, -dz);
      this.group.rotation.y = faceYaw;

      // Smashes pine trees effortlessly — but stubbing a toe on a boulder makes him hop & yelp "AV!"
      for (const obs of world.obstacles) {
        if (!obs.active || obs.smashed || obs.kind === 'ramp' || obs.kind === 'mogul') continue;
        const odx = obs.x - this.x;
        const odz = obs.z - this.z;
        if (odx * odx + odz * odz < (obs.radius + 1.45) ** 2) {
          obs.smashed = true;
          world.updateObstacleMatrix(obs);
          if (obs.kind === 'rock' && this.stubToeTimer <= 0) {
            this.stubToeTimer = 0.65;
            world.emitBurst(obs.x, obs.y + 0.8, obs.z, 12, 0x8893a0, 7, 6, 1.1);
            callbacks.onStubToe?.(pan);
          } else {
            world.emitBurst(obs.x, obs.y + 1.4, obs.z, 10, 0x2ea057, 7, 7, 1.2);
            world.emitBurst(obs.x, obs.y + 1.0, obs.z, 8, 0xf4f9ff, 8, 6, 1.1);
          }
        }
      }

      // Occasional comedic snow-sneeze ("ATJUU!")
      this.sneezeTimer -= dt;
      if (this.sneezeTimer <= 0 && this.vocalAnimTimer <= 0 && this.stubToeTimer <= 0) {
        this.sneezeTimer = 11 + Math.random() * 6;
        this.sneezeAnimTimer = 0.52;
        world.emitBurst(this.x, this.y + 2.5, this.z - 0.8, 12, 0xffffff, 7, 5, 0.9);
        callbacks.onSneeze?.(pan);
      }

      // Periodic villainous evil laugh & close-range growls
      this.laughTimer -= dt * (1 + proximity * 0.45);
      if (this.laughTimer <= 0 && this.vocalAnimTimer <= 0 && this.stubToeTimer <= 0) {
        this.laughTimer = 3.4 + Math.random() * 1.8;
        this.vocalState = 'laugh';
        this.vocalAnimTimer = 1.08;
        this.soundPulse = 1.0;
        this.emitSonicRing(this.x, this.y, this.z, 0xfacc15, 8.8, 0.62);
        callbacks.onLaugh(proximity, pan, false);
      }

      this.growlTimer -= dt;
      if (this.growlTimer <= 0 && distToSkier < 18 && this.vocalAnimTimer <= 0 && this.stubToeTimer <= 0) {
        this.growlTimer = 2.0 + Math.random() * 1.2;
        this.vocalState = 'growl';
        this.vocalAnimTimer = 0.45;
        this.soundPulse = Math.max(this.soundPulse, 0.78);
        this.emitSonicRing(this.x, this.y, this.z, 0xf97316, 6.2, 0.48);
        callbacks.onGrowl(proximity, pan);
      }

      // Frantic bounding lope (or one-footed stubbed-toe hop!)
      if (this.stubToeTimer > 0) {
        const hop = Math.abs(Math.sin(this.stubToeTimer * 22)) * 0.7;
        this.group.position.set(this.x, this.y + hop, this.z);
        this.torso.rotation.set(-0.35, 0, Math.sin(this.stubToeTimer * 24) * 0.25);
        this.leftLeg.rotation.set(-1.15, 0, 0); // clutching stubbed foot!
        this.rightLeg.rotation.set(0.2, 0, 0);
        this.leftArm.rotation.set(-0.6, 0.3, 0.2);
        this.rightArm.rotation.set(-0.6, -0.3, -0.2);
        this.jaw.rotation.x = 0.58;
      } else {
        this.stridePhase += dt * 13.5;
        const stride = Math.sin(this.stridePhase);
        const bounce = Math.abs(Math.cos(this.stridePhase)) * 0.62;

        this.group.position.set(this.x, this.y + bounce, this.z);
        this.torso.rotation.x = -0.24 + Math.sin(this.stridePhase * 2) * 0.08;
        this.torso.rotation.z = stride * 0.14;
        this.head.rotation.x =
          this.sneezeAnimTimer > 0 ? Math.sin(this.sneezeAnimTimer * 18) * 0.48 : 0;

        this.leftArm.rotation.set(-2.25 + stride * 0.85, 0, -0.35 - Math.abs(stride) * 0.35);
        this.rightArm.rotation.set(-2.25 - stride * 0.85, 0, 0.35 + Math.abs(stride) * 0.35);

        this.leftLeg.rotation.set(stride * 0.92, 0, 0);
        this.rightLeg.rotation.set(-stride * 0.92, 0, 0);

        if (this.vocalState === 'laugh') {
          this.jaw.rotation.x = 0.24 + Math.abs(Math.sin(this.vocalAnimTimer * 18)) * 0.56;
        } else {
          this.jaw.rotation.x = 0.28 + Math.abs(stride) * 0.32;
        }

        const halfStep = Math.floor(this.stridePhase / Math.PI);
        if (halfStep !== this.lastFootstepHalf) {
          this.lastFootstepHalf = halfStep;
          const footSide = halfStep % 2 === 0 ? -0.55 : 0.55;
          terrain.addYetiFootprint(this.x + footSide, this.z, faceYaw);
          world.emitBurst(this.x + footSide, this.y + 0.2, this.z, 4, 0xdbeafe, 4, 3.5, 0.9);
          this.soundPulse = Math.max(this.soundPulse, 0.32 + proximity * 0.68);
          this.emitSonicRing(
            this.x + footSide,
            this.y,
            this.z,
            proximity > 0.65 ? 0xef4444 : 0x93c5fd,
            3.2 + proximity * 3.8,
            0.42
          );
          callbacks.onStomp(proximity, pan);
        }
      }

      // Check catch condition
      if (distToSkier < 2.35 && skier.heightAboveGround < 2.4 && this.stubToeTimer <= 0) {
        this.state = 'eating';
        this.stateTimer = 0;
        this.chompPlayed = false;
        this.victoryLaughPlayed = false;
        this.soundPulse = 1.0;
        this.vocalState = 'roar';
        this.vocalAnimTimer = 0.65;
        skier.grabbedByYeti = true;
        skier.group.visible = false;
        skier.fpViewGroup.visible = false;
        this.capturedSkierProp.visible = true;
        this.group.rotation.y = 0;
        world.emitBurst(this.x, this.y + 1.8, this.z, 16, 0xe63946, 7, 8, 1.0);
        world.emitBurst(this.x, this.y + 1.5, this.z, 16, 0xf8fafc, 8, 7, 1.1);
        this.emitSonicRing(this.x, this.y, this.z, 0xef4444, 11, 0.7);
        callbacks.onCatchSkier(pan);
        return;
      }

      // If player pulls far ahead using Fast Mode, Yeti slumps over exhausted & panting!
      if (skier.z < this.z - 58) {
        this.outrunTimer += dt;
        if (this.outrunTimer > 1.8) {
          this.state = 'exhausted';
          this.stateTimer = 0;
          this.soundPulse = 0;
          this.vocalState = 'none';
          callbacks.onExhausted?.(pan);
        }
      } else {
        this.outrunTimer = Math.max(0, this.outrunTimer - dt);
      }
      return;
    }

    if (this.state === 'eating') {
      this.y = terrain.getHeightAt(this.x, this.z);
      if (this.stateTimer < 1.35) {
        if (!this.chompPlayed && this.stateTimer > 0.25) {
          this.chompPlayed = true;
          callbacks.onChomp(0);
        }
        const chomp = Math.abs(Math.sin(this.stateTimer * 12));
        this.group.position.set(this.x, this.y, this.z);
        this.torso.rotation.set(0.08, 0, Math.sin(this.stateTimer * 10) * 0.08);
        this.leftArm.rotation.set(-1.35, 0.35, 0.35);
        this.rightArm.rotation.set(-1.35, -0.35, -0.35);
        this.leftLeg.rotation.x = 0;
        this.rightLeg.rotation.x = 0;
        this.jaw.rotation.x = 0.1 + chomp * 0.72;

        const swallow = Math.max(0.01, 1 - this.stateTimer / 1.15);
        this.capturedSkierProp.scale.setScalar(swallow);
        this.capturedSkierProp.position.set(
          0,
          1.55 + (1 - swallow) * 0.2,
          -0.85 + (1 - swallow) * 0.4
        );
      } else {
        // Phase B: Triumphant evil laugh + comedic teabagging squats & SkiFree victory jumps + toothpick!
        if (!this.victoryLaughPlayed) {
          this.victoryLaughPlayed = true;
          this.vocalState = 'laugh';
          this.vocalAnimTimer = 1.1;
          this.emitSonicRing(this.x, this.y, this.z, 0xfacc15, 9.5, 0.65);
          callbacks.onLaugh(1, 0, true);
        }

        this.capturedSkierProp.visible = false;
        const tAfter = this.stateTimer - 1.35;
        this.toothpick.visible = tAfter > 2.2;

        // Alternate between rapid teabagging squats (first 1.6s, then every other cycle) and joyful victory jumps!
        const inTeabagWindow = tAfter % 2.8 < 1.35;
        if (inTeabagWindow) {
          const squatPhase = tAfter * 14.5;
          const crouch = (1 - Math.cos(squatPhase)) * 0.5; // 0..1 deep squat!
          this.group.position.set(this.x, this.y - crouch * 0.52, this.z);
          this.pelvis.position.y = 1.24 - crouch * 0.22;
          this.torso.rotation.set(-0.18 - crouch * 0.28, 0, Math.sin(squatPhase * 0.5) * 0.14);
          // Knees bend deep & splay outward for unmistakable teabag squat!
          this.leftLeg.rotation.set(-crouch * 1.05, 0, -crouch * 0.38);
          this.rightLeg.rotation.set(-crouch * 1.05, 0, crouch * 0.38);
          // Smug chest-thump / arms pumping up and down with every squat!
          this.leftArm.rotation.set(-2.35 + crouch * 0.85, 0, -0.55 - crouch * 0.25);
          this.rightArm.rotation.set(-2.35 + crouch * 0.85, 0, 0.55 + crouch * 0.25);
          this.jaw.rotation.x = 0.25 + crouch * 0.55;
        } else {
          this.pelvis.position.y = 1.24;
          const hopPhase = tAfter * 10.5;
          const hopHeight = Math.abs(Math.sin(hopPhase)) * 1.28;
          this.group.position.set(this.x, this.y + hopHeight, this.z);

          this.torso.rotation.set(0, 0, Math.sin(hopPhase) * 0.14);
          this.leftLeg.rotation.set(Math.sin(hopPhase) * 0.35, 0, 0);
          this.rightLeg.rotation.set(-Math.sin(hopPhase) * 0.35, 0, 0);
          this.jaw.rotation.x =
            this.vocalState === 'laugh'
              ? 0.25 + Math.abs(Math.sin(this.vocalAnimTimer * 18)) * 0.55
              : 0.25 + Math.abs(Math.sin(hopPhase * 0.5)) * 0.18;

          if (this.toothpick.visible) {
            this.leftArm.rotation.set(-2.5, 0, -0.35 + Math.sin(hopPhase) * 0.3);
            this.rightArm.rotation.set(-1.65 + Math.sin(hopPhase * 1.4) * 0.14, -0.42, -0.2);
          } else {
            this.leftArm.rotation.set(-2.75, 0, -0.45 + Math.sin(hopPhase) * 0.45);
            this.rightArm.rotation.set(-2.75, 0, 0.45 - Math.sin(hopPhase) * 0.45);
          }
        }
      }
    }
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
