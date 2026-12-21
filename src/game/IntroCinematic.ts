import * as THREE from 'three';
import { AudioEngine } from '../engine/AudioEngine';
import { buildVoxelMesh } from '../engine/VoxelBuilder';
import { Terrain } from '../world/Terrain';
import {
  createBabyYetiRig,
  createMailboxMesh,
  createVoxelRival,
  createYetiCabinMesh,
} from '../world/VoxelAssets';
import { WorldManager } from '../world/WorldManager';

function smoothstep(x: number): number {
  const c = Math.max(0, Math.min(1, x));
  return c * c * (3 - 2 * c);
}

/**
 * Zoomed-out (~6.8s) skippable 3D voxel opening cinematic set right at the start
 * of the slope (z = 0) that smoothly orbits from Dad Snemand's protective roar
 * directly behind his shoulders into playable Snemand Hunt mode with zero cut!
 */
export class IntroCinematic {
  public readonly group = new THREE.Group();
  public active = false;
  public backdropVisible = false;

  private elapsed = 0;
  private readonly totalDuration = 11.5;

  private readonly cabin: { group: THREE.Group; smokePuffs: THREE.Mesh[] };
  private readonly mailbox: THREE.Group;
  private readonly baby: ReturnType<typeof createBabyYetiRig>;
  private readonly dizzyStars = new THREE.Group();

  // Far Snemand standing at (0, 0, 0) — seamlessly replaced by PlayerYeti on handoff!
  private readonly dadGroup = new THREE.Group();
  private readonly dadTorso = new THREE.Group();
  private readonly dadHead = new THREE.Group();
  private readonly dadJaw = new THREE.Group();
  private readonly dadBrows = new THREE.Group();
  private readonly dadAngryEyes: THREE.Mesh;
  private readonly dadLeftArm = new THREE.Group();
  private readonly dadRightArm = new THREE.Group();

  private readonly rudeSkier1: THREE.Group;
  private readonly rudeSkier2: THREE.Group;

  private readonly roarRing: THREE.Mesh;
  private readonly roarRingMat: THREE.MeshBasicMaterial;

  private mailboxSmashed = false;
  private dadSneezed = false;
  private babyHit = false;
  private dadRoared = false;

  private readonly originX = 0;
  private readonly originZ = 0;
  private originY = 0;

  public readonly camPos = new THREE.Vector3();
  public readonly camLook = new THREE.Vector3();

  private readonly p0 = new THREE.Vector3();
  private readonly p1 = new THREE.Vector3();
  private readonly p2 = new THREE.Vector3();
  private readonly l0 = new THREE.Vector3();
  private readonly l1 = new THREE.Vector3();

  constructor() {
    // 1. Cozy Snow Cabin perched just uphill behind Dad (+Z)
    this.cabin = createYetiCabinMesh();
    this.cabin.group.position.set(-3.4, 1.4, 7.6);
    this.cabin.group.rotation.y = 0.28;
    this.group.add(this.cabin.group);

    this.mailbox = createMailboxMesh();
    this.mailbox.position.set(3.4, 0.55, 2.6);
    this.group.add(this.mailbox);

    // 2. Adorable Lille Snemand (Baby Yeti) right beside Dad
    this.baby = createBabyYetiRig();
    this.baby.group.position.set(1.85, 0.05, 0.25);
    this.baby.group.rotation.y = -0.25;
    this.group.add(this.baby.group);

    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const star = buildVoxelMesh(
        [
          {
            x: Math.cos(a) * 0.48,
            y: 0,
            z: Math.sin(a) * 0.48,
            w: 0.15,
            h: 0.15,
            d: 0.15,
            color: 0xfacc15,
          },
        ],
        false
      );
      this.dizzyStars.add(star);
    }
    this.dizzyStars.position.set(1.85, 1.45, 0.25);
    this.dizzyStars.visible = false;
    this.group.add(this.dizzyStars);

    // 3. Far Snemand wearing his cozy red-and-white Danish wool scarf & patched cuffs
    const furDark = 0x6b7a8c;
    const furMid = 0x8b9bad;
    const furLight = 0xb5c3d1;
    const frostTip = 0xe8f1fa;

    const legs = buildVoxelMesh([
      { x: -0.46, y: 0.56, z: 0, w: 0.52, h: 1.0, d: 0.52, color: furDark },
      { x: -0.46, y: 0.16, z: -0.14, w: 0.64, h: 0.34, d: 0.96, color: furMid },
      { x: 0.46, y: 0.56, z: 0, w: 0.52, h: 1.0, d: 0.52, color: furDark },
      { x: 0.46, y: 0.16, z: -0.14, w: 0.64, h: 0.34, d: 0.96, color: furMid },
    ]);

    const torsoMesh = buildVoxelMesh([
      { x: 0, y: 0.72, z: 0, w: 1.48, h: 1.45, d: 0.96, color: furMid },
      { x: 0, y: 1.38, z: -0.04, w: 1.88, h: 0.44, d: 1.06, color: furLight },
      { x: 0, y: 1.62, z: -0.02, w: 1.56, h: 0.16, d: 0.84, color: frostTip },
      // Cozy red-and-white wool scarf + trailing ends on front & back
      { x: 0, y: 1.54, z: -0.04, w: 1.34, h: 0.26, d: 1.04, color: 0xdc2626 },
      { x: -0.35, y: 1.54, z: -0.57, w: 0.28, h: 0.28, d: 0.08, color: 0xf8fafc },
      { x: 0.28, y: 1.54, z: -0.57, w: 0.28, h: 0.28, d: 0.08, color: 0xf8fafc },
      { x: 0.48, y: 1.1, z: -0.58, w: 0.3, h: 0.72, d: 0.14, color: 0xdc2626 },
      { x: 0.48, y: 0.94, z: -0.6, w: 0.32, h: 0.16, d: 0.16, color: 0xf8fafc },
      { x: 0.46, y: 1.08, z: 0.54, w: 0.28, h: 0.72, d: 0.14, color: 0xdc2626 },
      { x: 0.46, y: 0.92, z: 0.56, w: 0.3, h: 0.15, d: 0.16, color: 0xf8fafc },
    ]);
    this.dadTorso.position.set(0, 1.08, 0);
    this.dadTorso.add(torsoMesh);

    const headMesh = buildVoxelMesh([
      { x: 0, y: 0.44, z: 0, w: 1.18, h: 0.76, d: 1.02, color: furLight },
      { x: 0, y: 0.92, z: 0.04, w: 0.94, h: 0.3, d: 0.88, color: furDark },
      // Calm gentle eyes initially
      { x: -0.28, y: 0.45, z: -0.53, w: 0.22, h: 0.2, d: 0.1, color: 0x0f172a },
      { x: 0.28, y: 0.45, z: -0.53, w: 0.22, h: 0.2, d: 0.1, color: 0x0f172a },
      { x: -0.31, y: 0.49, z: -0.57, w: 0.08, h: 0.08, d: 0.06, color: 0xffffff },
      { x: 0.25, y: 0.49, z: -0.57, w: 0.08, h: 0.08, d: 0.06, color: 0xffffff },
      { x: 0, y: 0.16, z: -0.44, w: 0.88, h: 0.24, d: 0.32, color: 0xb91c1c },
      { x: -0.28, y: 0.04, z: -0.54, w: 0.14, h: 0.16, d: 0.12, color: 0xfefce8 },
      { x: 0.28, y: 0.04, z: -0.54, w: 0.14, h: 0.16, d: 0.12, color: 0xfefce8 },
    ]);

    this.dadAngryEyes = buildVoxelMesh(
      [
        { x: -0.28, y: 0.45, z: -0.58, w: 0.18, h: 0.14, d: 0.08, color: 0xef4444 },
        { x: 0.28, y: 0.45, z: -0.58, w: 0.18, h: 0.14, d: 0.08, color: 0xef4444 },
      ],
      false
    );
    this.dadAngryEyes.visible = false;

    const browMesh = buildVoxelMesh(
      [{ x: 0, y: 0, z: 0, w: 1.06, h: 0.22, d: 0.24, color: furDark }],
      false
    );
    this.dadBrows.add(browMesh);
    this.dadBrows.position.set(0, 0.68, -0.54);

    const jawMesh = buildVoxelMesh([
      { x: 0, y: -0.14, z: -0.24, w: 0.96, h: 0.28, d: 0.72, color: furMid },
      { x: -0.24, y: 0.06, z: -0.52, w: 0.14, h: 0.14, d: 0.12, color: 0xfefce8 },
      { x: 0.24, y: 0.06, z: -0.52, w: 0.14, h: 0.14, d: 0.12, color: 0xfefce8 },
    ]);
    this.dadJaw.position.set(0, 0.08, -0.02);
    this.dadJaw.add(jawMesh);

    this.dadHead.position.set(0, 1.62, -0.08);
    this.dadHead.add(headMesh, this.dadAngryEyes, this.dadBrows, this.dadJaw);
    this.dadTorso.add(this.dadHead);

    const buildDadArm = (side: -1 | 1, cuffColor: number): THREE.Mesh =>
      buildVoxelMesh([
        { x: side * 0.12, y: -0.42, z: 0, w: 0.42, h: 0.94, d: 0.42, color: furDark },
        { x: side * 0.16, y: -1.16, z: -0.1, w: 0.48, h: 0.88, d: 0.48, color: furMid },
        { x: side * 0.18, y: -1.5, z: -0.15, w: 0.56, h: 0.24, d: 0.56, color: cuffColor },
        { x: side * 0.18, y: -1.74, z: -0.18, w: 0.54, h: 0.34, d: 0.54, color: furLight },
      ]);

    this.dadLeftArm.position.set(-1.02, 1.38, 0);
    this.dadLeftArm.add(buildDadArm(-1, 0xdc2626));
    this.dadRightArm.position.set(1.02, 1.38, 0);
    this.dadRightArm.add(buildDadArm(1, 0xeab308));
    this.dadTorso.add(this.dadLeftArm, this.dadRightArm);

    this.dadGroup.add(legs, this.dadTorso);
    this.dadGroup.position.set(0, 0, 0);
    this.group.add(this.dadGroup);

    // 4. Two rude skiers invading the yard
    this.rudeSkier1 = createVoxelRival(false, 2);
    this.rudeSkier1.visible = false;
    this.rudeSkier2 = createVoxelRival(false, 1);
    this.rudeSkier2.visible = false;
    this.group.add(this.rudeSkier1, this.rudeSkier2);

    // 5. Roar sonic ring
    const ringGeo = new THREE.RingGeometry(0.75, 1.05, 8);
    ringGeo.rotateX(-Math.PI / 2);
    this.roarRingMat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.roarRing = new THREE.Mesh(ringGeo, this.roarRingMat);
    this.roarRing.visible = false;
    this.group.add(this.roarRing);

    this.group.visible = false;
  }

  public start(terrain: Terrain): void {
    this.active = true;
    this.backdropVisible = true;
    this.elapsed = 0;
    this.mailboxSmashed = false;
    this.dadSneezed = false;
    this.babyHit = false;
    this.dadRoared = false;

    this.originY = terrain.getHeightAt(this.originX, this.originZ);
    this.group.position.set(this.originX, this.originY, this.originZ);
    this.group.visible = true;

    // Ground cabin, mailbox & baby accurately on the 15° mountain slope
    const cabinY = terrain.getHeightAt(this.originX - 3.4, this.originZ + 7.6) - this.originY;
    this.cabin.group.position.set(-3.4, cabinY - 0.3, 7.6);

    const mbY = terrain.getHeightAt(this.originX + 3.4, this.originZ + 2.6) - this.originY;
    this.mailbox.position.set(3.4, mbY, 2.6);
    this.mailbox.rotation.set(0, 0, 0);
    this.mailbox.visible = true;

    const babyY = terrain.getHeightAt(this.originX + 1.85, this.originZ + 0.25) - this.originY;
    this.baby.group.position.set(1.85, babyY, 0.25);
    this.baby.body.position.set(0, 0, 0);
    this.baby.body.rotation.set(0, 0, 0);
    this.baby.beanie.rotation.set(0, 0, 0);
    this.dizzyStars.visible = false;

    this.dadGroup.visible = true;
    this.dadGroup.position.set(0, 0, 0);
    this.dadGroup.rotation.set(0, 0.14, 0);
    this.dadHead.rotation.set(0, 0, 0);
    this.dadJaw.rotation.x = 0.05;
    this.dadBrows.position.y = 0.68;
    this.dadAngryEyes.visible = false;

    this.rudeSkier1.visible = false;
    this.rudeSkier2.visible = false;
    this.roarRing.visible = false;
  }

  /**
   * Keeps the cozy Snow Cabin & Baby Snemand waving behind you as you launch into Snemand hunt!
   */
  public finishIntoBackdrop(): void {
    this.active = false;
    this.dadGroup.visible = false;
    this.rudeSkier1.visible = false;
    this.rudeSkier2.visible = false;
    this.roarRing.visible = false;
    this.backdropVisible = true;
  }

  public stop(): void {
    this.active = false;
    this.backdropVisible = false;
    this.group.visible = false;
  }

  public updateBackdrop(time: number, playerZ: number): void {
    if (!this.backdropVisible || !this.group.visible) return;
    this.animateChimneySmoke(time);
    if (this.dizzyStars.visible) {
      this.dizzyStars.rotation.y = time * 5.5;
    }
    if (playerZ < -55) {
      this.backdropVisible = false;
      this.group.visible = false;
    }
  }

  private animateChimneySmoke(t: number): void {
    this.cabin.smokePuffs.forEach((puff, i) => {
      const cycle = (t * 0.7 + i * 0.33) % 1;
      puff.position.set(
        1.65 + Math.sin(t * 2 + i) * 0.25,
        6.1 + cycle * 2.8,
        0.8 + cycle * 0.4
      );
      puff.scale.setScalar(0.55 + cycle * 0.9);
    });
  }

  public update(
    dt: number,
    camera: THREE.PerspectiveCamera,
    terrain: Terrain,
    world: WorldManager,
    audio: AudioEngine,
    onDone: () => void
  ): void {
    if (!this.active) return;
    this.elapsed += dt;
    const t = this.elapsed;

    this.animateChimneySmoke(t);

    // --- BEAT 1 (0.0s - 2.8s): Wide peaceful alpine morning outside the cozy cabin ---
    if (t < 2.8) {
      const wave = Math.sin(t * 5.2);
      this.dadLeftArm.rotation.set(-0.2, 0, -0.15);
      this.dadRightArm.rotation.set(-1.9, 0, 0.35 + wave * 0.25);
      this.dadTorso.rotation.set(0, 0, Math.sin(t * 2.2) * 0.04);

      this.baby.body.position.y = Math.abs(Math.sin(t * 6.2)) * 0.24;
      this.baby.leftArm.rotation.z = -0.35 + wave * 0.35;
      this.baby.rightArm.rotation.z = 0.35 - wave * 0.35;
    }

    // --- BEAT 2 (2.4s - 5.2s): Rude Skier #1 blasts across the yard & smashes the mailbox! ---
    if (t >= 2.4 && t <= 5.2) {
      const p = (t - 2.4) / 2.45;
      this.rudeSkier1.visible = p <= 1.05;
      const sx = -16 + p * 32;
      const sz = 8.0 - p * 9.5;
      const sy = terrain.getHeightAt(this.originX + sx, this.originZ + sz) - this.originY;
      this.rudeSkier1.position.set(sx, sy + 0.05, sz);
      this.rudeSkier1.rotation.set(0.14, -1.18, -0.22);

      if (!this.mailboxSmashed && sx >= 2.8) {
        this.mailboxSmashed = true;
        audio.playCrash();
        world.emitBurst(
          this.originX + 3.4,
          this.originY + this.mailbox.position.y + 1.0,
          this.originZ + 2.6,
          14,
          0x2563eb,
          8,
          7,
          1.0
        );
        world.emitBurst(
          this.originX,
          this.originY + 1.8,
          this.originZ,
          12,
          0xf8fbff,
          6,
          5,
          0.95
        );
      }
      if (this.mailboxSmashed) {
        const after = Math.min(1.6, t - 3.85);
        this.mailbox.position.x = 3.4 + after * 3.6;
        this.mailbox.position.z = 2.6 - after * 1.9;
        this.mailbox.rotation.set(after * 6, after * 4.5, after * 7);
      }

      if (!this.dadSneezed && t >= 4.05) {
        this.dadSneezed = true;
        audio.playYetiSneeze(0);
        world.emitBurst(this.originX, this.originY + 2.5, this.originZ - 0.8, 12, 0xffffff, 6, 4, 0.9);
      }
      if (t >= 4.05 && t < 4.85) {
        this.dadHead.rotation.x = Math.sin((t - 4.05) * 16) * 0.42;
        this.dadLeftArm.rotation.set(-0.85, 0, -0.25);
        this.dadRightArm.rotation.set(-0.85, 0, 0.25);
      }
    } else {
      this.rudeSkier1.visible = false;
    }

    // --- BEAT 3 (5.0s - 7.8s): Reckless Skier #2 blasts in and hits Lille Snemand!! ---
    if (t >= 5.0 && t <= 7.7) {
      const p = (t - 5.0) / 2.35;
      this.rudeSkier2.visible = p <= 1.05;
      const sx = 16 - p * 32;
      const sz = 5.4 - p * 11.5;
      const sy = terrain.getHeightAt(this.originX + sx, this.originZ + sz) - this.originY;
      this.rudeSkier2.position.set(sx, sy + 0.05, sz);
      this.rudeSkier2.rotation.set(0.16, 1.15, 0.24);

      if (!this.babyHit && sx <= 2.3) {
        this.babyHit = true;
        audio.playCrash();
        audio.playBabyWhimper(0.2);
        world.emitBurst(
          this.originX + 1.85,
          this.originY + 1.0,
          this.originZ + 0.25,
          16,
          0xf8fbff,
          7,
          6,
          1.0
        );
        world.emitBurst(
          this.originX + 1.85,
          this.originY + 1.4,
          this.originZ + 0.25,
          8,
          0xfacc15,
          5,
          6,
          0.8
        );
      }
    } else {
      this.rudeSkier2.visible = false;
    }

    if (this.babyHit) {
      const after = t - 6.0;
      if (after < 0.55) {
        const k = Math.max(0, after) / 0.55;
        this.baby.body.position.set(-k * 0.35, Math.sin(k * Math.PI) * 0.92, -k * 0.45);
        this.baby.body.rotation.set(-k * 1.1, k * 2.2, k * 0.5);
      } else {
        this.baby.body.position.set(-0.35, -0.1, -0.45);
        this.baby.body.rotation.set(-0.55, 0.4, 0.12);
        this.baby.beanie.rotation.set(0.2, 0, 0.42);
        this.baby.leftArm.rotation.z = -1.3 + Math.sin(t * 12) * 0.2;
        this.baby.rightArm.rotation.z = 1.3 - Math.sin(t * 12) * 0.2;
        this.dizzyStars.visible = true;
        this.dizzyStars.position.set(1.5, this.baby.group.position.y + 1.42, -0.2);
        this.dizzyStars.rotation.y = t * 5.2;
      }
    }

    // --- BEAT 4 (6.6s - 9.8s): Dad leans tenderly to check Lille Snemand -> ERUPTS in fury! ---
    if (t >= 6.5 && t < 8.4) {
      const lean = smoothstep((t - 6.5) / 0.65);
      this.dadTorso.rotation.set(-0.28 * lean, -0.35 * lean, 0);
      this.dadHead.rotation.set(0.36 * lean, -0.42 * lean, 0);
      this.dadLeftArm.rotation.set(-0.75 * lean, 0, -0.15);
      this.dadRightArm.rotation.set(-1.15 * lean, 0, 0.32 * lean);
    } else if (t >= 8.4) {
      // Straightens up, faces downhill toward the fleeing skiers, eyes blaze crimson -> ROAR!
      this.dadTorso.rotation.set(-0.18, 0, 0);
      this.dadHead.rotation.set(-0.14, 0, 0);
      this.dadGroup.rotation.y = 0;
      this.dadBrows.position.y = 0.56;
      this.dadAngryEyes.visible = true;
      this.dadJaw.rotation.x = 0.7;

      const ragePhase = (t - 8.4) * 14;
      this.dadLeftArm.rotation.set(-2.6, 0, -0.42 + Math.sin(ragePhase) * 0.28);
      this.dadRightArm.rotation.set(-2.6, 0, 0.42 - Math.sin(ragePhase) * 0.28);

      if (!this.dadRoared) {
        this.dadRoared = true;
        audio.playYetiRoar(0);
        this.roarRing.visible = true;
        this.roarRing.position.set(0, 0.2, 0);
      }

      const rp = Math.min(1, (t - 8.4) / 1.15);
      this.roarRing.scale.setScalar(1 + rp * 13);
      this.roarRingMat.opacity = (1 - rp) * 0.8;
    }

    // --- Zoomed-Out Cinematic Camera + Silky 1.7s Orbit Into Snemand Hunt Camera! ---
    const wx = this.originX;
    const wy = this.originY;
    const wz = this.originZ;
    let shake = 0;

    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    const wideScale = aspect < 1 ? 1.32 : 1.0;

    if (t < 5.2) {
      // Wide, airy establishing shot framing the whole snow valley, smoking cabin, mailbox & family
      const drift = t / 5.2;
      this.camPos.set(
        wx + (5.2 - drift * 2.2) * wideScale,
        wy + (7.8 - drift * 0.4) * wideScale,
        wz - (19.0 - drift * 2.0) * wideScale
      );
      this.camLook.set(wx - 0.2, wy + 2.1, wz + 2.4);
    } else if (t < 8.4) {
      // Wide medium shot showing reckless skier hitting Lille Snemand + Dad tenderly checking on him
      const k = smoothstep((t - 5.2) / 1.4);
      this.p0.set(wx + 3.0 * wideScale, wy + 7.4 * wideScale, wz - 17.0 * wideScale);
      this.p1.set(wx + 2.2 * wideScale, wy + 6.0 * wideScale, wz - 14.8 * wideScale);
      this.camPos.lerpVectors(this.p0, this.p1, k);
      this.l0.set(wx - 0.2, wy + 2.1, wz + 2.4);
      this.l1.set(wx + 0.7, wy + 1.5, wz + 0.4);
      this.camLook.lerpVectors(this.l0, this.l1, k);
      if (t >= 5.95 && t < 6.35) shake = 0.35;
    } else if (t < 9.8) {
      // Zoomed-out dramatic roar shot (Dad, Baby, Cabin & red sonic ring all clearly in frame!)
      const k = smoothstep((t - 8.4) / 0.85);
      this.p0.set(wx + 2.2 * wideScale, wy + 6.0 * wideScale, wz - 14.8 * wideScale);
      this.p1.set(wx + 0.6 * wideScale, wy + 5.6 * wideScale, wz - 13.2 * wideScale);
      this.camPos.lerpVectors(this.p0, this.p1, k);
      this.l0.set(wx + 0.7, wy + 1.5, wz + 0.4);
      this.l1.set(wx, wy + 2.1, wz);
      this.camLook.lerpVectors(this.l0, this.l1, k);
      shake = Math.max(0, 0.5 * (1 - (t - 8.4) / 0.95));
    } else {
      // BEAT 5 (9.8s - 11.5s): Silky 1.7s quadratic Bezier orbit right behind Dad into 3rd-person Snemand Hunt!
      const s = smoothstep((t - 9.8) / (this.totalDuration - 9.8));
      const inv = 1 - s;
      this.p0.set(wx + 0.6 * wideScale, wy + 5.6 * wideScale, wz - 13.2 * wideScale);
      this.p1.set(wx + 16.0 * wideScale, wy + 8.8, wz + 2.8);
      this.p2.set(wx, wy + 9.8, wz + 15.2);

      this.camPos.set(
        inv * inv * this.p0.x + 2 * inv * s * this.p1.x + s * s * this.p2.x,
        inv * inv * this.p0.y + 2 * inv * s * this.p1.y + s * s * this.p2.y,
        inv * inv * this.p0.z + 2 * inv * s * this.p1.z + s * s * this.p2.z
      );

      this.l0.set(wx, wy + 2.1, wz);
      this.l1.set(wx, wy - 3.2, wz - 20.0);
      this.camLook.lerpVectors(this.l0, this.l1, s);
    }

    const sx = shake > 0 ? (Math.random() - 0.5) * shake : 0;
    const sy = shake > 0 ? (Math.random() - 0.5) * shake : 0;
    camera.position.set(this.camPos.x + sx, this.camPos.y + sy, this.camPos.z);
    camera.lookAt(this.camLook);

    if (t >= this.totalDuration) {
      this.finishIntoBackdrop();
      onDone();
    }
  }
}
