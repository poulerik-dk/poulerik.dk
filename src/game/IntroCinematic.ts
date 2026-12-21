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

/**
 * Short (~6.4s) skippable 3D voxel opening cinematic showing WHY Den afskyelige snemand
 * chases skiers: peaceful mountain dad outside his cozy cabin -> rude skier smashes his
 * mailbox -> reckless skier knocks down Lille Snemand (his child!) -> Dad Snemand ROARS!
 */
export class IntroCinematic {
  public readonly group = new THREE.Group();
  public active = false;

  private elapsed = 0;
  private readonly totalDuration = 6.4;

  private readonly cabin: { group: THREE.Group; smokePuffs: THREE.Mesh[] };
  private readonly mailbox: THREE.Group;
  private readonly baby: ReturnType<typeof createBabyYetiRig>;
  private readonly dizzyStars = new THREE.Group();

  // Far Snemand (calm dad -> angry roar!)
  private readonly dadGroup = new THREE.Group();
  private readonly dadTorso = new THREE.Group();
  private readonly dadHead = new THREE.Group();
  private readonly dadJaw = new THREE.Group();
  private readonly dadBrows = new THREE.Mesh();
  private readonly dadAngryEyes: THREE.Mesh;
  private readonly dadLeftArm = new THREE.Group();
  private readonly dadRightArm = new THREE.Group();

  // Two rude skiers tearing through his yard
  private readonly rudeSkier1: THREE.Group;
  private readonly rudeSkier2: THREE.Group;

  // Expanding roar ring
  private readonly roarRing: THREE.Mesh;
  private readonly roarRingMat: THREE.MeshBasicMaterial;

  // Event triggers (fire once per beat)
  private mailboxSmashed = false;
  private dadSneezed = false;
  private babyHit = false;
  private dadRoared = false;

  private readonly originX = 0;
  private readonly originZ = -18;
  private originY = 0;

  private readonly camPos = new THREE.Vector3();
  private readonly camLook = new THREE.Vector3();

  constructor() {
    // 1. Cozy cabin + mailbox
    this.cabin = createYetiCabinMesh();
    this.cabin.group.position.set(-2.4, 0, 5.2);
    this.cabin.group.rotation.y = 0.24;
    this.group.add(this.cabin.group);

    this.mailbox = createMailboxMesh();
    this.mailbox.position.set(2.3, 0, 1.4);
    this.group.add(this.mailbox);

    // 2. Adorable Lille Snemand (Baby Yeti)
    this.baby = createBabyYetiRig();
    this.baby.group.position.set(1.2, 0, -0.3);
    this.baby.group.rotation.y = -0.25;
    this.group.add(this.baby.group);

    // Cute spinning dizzy stars above baby's head after being bumped!
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const star = buildVoxelMesh(
        [{ x: Math.cos(a) * 0.45, y: 0, z: Math.sin(a) * 0.45, w: 0.14, h: 0.14, d: 0.14, color: 0xfacc15 }],
        false
      );
      this.dizzyStars.add(star);
    }
    this.dizzyStars.position.set(1.2, 1.35, -0.3);
    this.dizzyStars.visible = false;
    this.group.add(this.dizzyStars);

    // 3. Far Snemand wearing his cozy red-and-white Danish wool scarf & patched mittens!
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
      // Cozy red-and-white striped wool scarf wrapped around Dad Snemand's neck!
      { x: 0, y: 1.56, z: -0.04, w: 1.34, h: 0.26, d: 1.04, color: 0xdc2626 },
      { x: -0.35, y: 1.56, z: -0.57, w: 0.28, h: 0.28, d: 0.08, color: 0xf8fafc },
      { x: 0.28, y: 1.56, z: -0.57, w: 0.28, h: 0.28, d: 0.08, color: 0xf8fafc },
      { x: 0.48, y: 1.12, z: -0.58, w: 0.3, h: 0.72, d: 0.14, color: 0xdc2626 },
      { x: 0.48, y: 0.95, z: -0.6, w: 0.32, h: 0.16, d: 0.16, color: 0xf8fafc },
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

    // Angry glowing red eye overlay (flashes on when Lille Snemand gets hit!)
    this.dadAngryEyes = buildVoxelMesh(
      [
        { x: -0.28, y: 0.45, z: -0.58, w: 0.18, h: 0.14, d: 0.08, color: 0xef4444 },
        { x: 0.28, y: 0.45, z: -0.58, w: 0.18, h: 0.14, d: 0.08, color: 0xef4444 },
      ],
      false
    );
    this.dadAngryEyes.visible = false;

    // Articulated chunky brow bar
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

    // Shaggy arms with cute mismatched patched winter cuffs (red & mustard!)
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
    this.dadGroup.position.set(-1.1, 0, -0.1);
    this.group.add(this.dadGroup);

    // 4. Two rude skiers invading the yard
    this.rudeSkier1 = createVoxelRival(false, 2); // Purple jacket skier (mailbox smasher!)
    this.rudeSkier1.visible = false;
    this.rudeSkier2 = createVoxelRival(false, 1); // Bright orange skier (hits Lille Snemand!)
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
    this.elapsed = 0;
    this.mailboxSmashed = false;
    this.dadSneezed = false;
    this.babyHit = false;
    this.dadRoared = false;

    this.originY = terrain.getHeightAt(this.originX, this.originZ);
    this.group.position.set(this.originX, this.originY, this.originZ);
    this.group.visible = true;

    // Reset props & actors
    this.mailbox.position.set(2.3, 0, 1.4);
    this.mailbox.rotation.set(0, 0, 0);
    this.mailbox.visible = true;

    this.baby.group.position.set(1.2, 0, -0.3);
    this.baby.body.position.set(0, 0, 0);
    this.baby.body.rotation.set(0, 0, 0);
    this.baby.beanie.rotation.set(0, 0, 0);
    this.dizzyStars.visible = false;

    this.dadGroup.position.set(-1.1, 0, -0.1);
    this.dadGroup.rotation.set(0, 0.18, 0);
    this.dadHead.rotation.set(0, 0, 0);
    this.dadJaw.rotation.x = 0.05;
    this.dadBrows.position.y = 0.68;
    this.dadBrows.rotation.z = 0;
    this.dadAngryEyes.visible = false;

    this.rudeSkier1.visible = false;
    this.rudeSkier2.visible = false;
    this.roarRing.visible = false;
  }

  public stop(): void {
    this.active = false;
    this.group.visible = false;
  }

  public update(
    dt: number,
    camera: THREE.PerspectiveCamera,
    world: WorldManager,
    audio: AudioEngine,
    onDone: () => void
  ): void {
    if (!this.active) return;
    this.elapsed += dt;
    const t = this.elapsed;

    // Animate cozy chimney smoke
    this.cabin.smokePuffs.forEach((puff, i) => {
      const cycle = (t * 0.7 + i * 0.33) % 1;
      puff.position.set(
        1.65 + Math.sin(t * 2 + i) * 0.25,
        6.1 + cycle * 2.8,
        0.8 + cycle * 0.4
      );
      const s = 0.55 + cycle * 0.9;
      puff.scale.setScalar(s);
    });

    // --- BEAT 1 (0.0s - 1.7s): Peaceful morning outside cabin ---
    if (t < 1.7) {
      const wave = Math.sin(t * 6);
      this.dadLeftArm.rotation.set(-0.2, 0, -0.15);
      this.dadRightArm.rotation.set(-1.9, 0, 0.35 + wave * 0.25);
      this.dadTorso.rotation.set(0, 0, Math.sin(t * 2.5) * 0.04);

      this.baby.body.position.y = Math.abs(Math.sin(t * 7)) * 0.22;
      this.baby.leftArm.rotation.z = -0.35 + wave * 0.35;
      this.baby.rightArm.rotation.z = 0.35 - wave * 0.35;
    }

    // --- BEAT 2 (1.6s - 3.1s): Rude Skier #1 smashes mailbox & sprays snow! ---
    if (t >= 1.5 && t <= 3.4) {
      const p = (t - 1.5) / 1.7;
      this.rudeSkier1.visible = true;
      const sx = -10 + p * 22;
      const sz = 4.2 - p * 5.2;
      this.rudeSkier1.position.set(sx, 0.1, sz);
      this.rudeSkier1.rotation.set(0.12, -1.25, -0.2);

      // Smash mailbox at p ~ 0.56 (x ~ 2.3)
      if (!this.mailboxSmashed && sx >= 2.0) {
        this.mailboxSmashed = true;
        audio.playCrash();
        world.emitBurst(
          this.originX + 2.3,
          this.originY + 1.0,
          this.originZ + 1.4,
          14,
          0x2563eb,
          8,
          7,
          1.0
        );
        world.emitBurst(
          this.originX - 0.8,
          this.originY + 1.6,
          this.originZ - 0.2,
          12,
          0xf8fbff,
          6,
          5,
          0.95
        );
      }
      if (this.mailboxSmashed) {
        const after = t - 2.45;
        this.mailbox.position.set(2.3 + after * 4.5, Math.max(0.2, 0.9 - after * 1.4), 1.4 - after * 1.8);
        this.mailbox.rotation.set(after * 7, after * 5, after * 8);
      }

      // Far Snemand sneezes snow off his face!
      if (!this.dadSneezed && t >= 2.55) {
        this.dadSneezed = true;
        audio.playYetiSneeze(0);
        world.emitBurst(
          this.originX - 1.1,
          this.originY + 2.4,
          this.originZ - 0.8,
          10,
          0xffffff,
          6,
          4,
          0.9
        );
      }
      if (t >= 2.55 && t < 3.1) {
        this.dadHead.rotation.x = Math.sin((t - 2.55) * 18) * 0.4;
      }
    } else {
      this.rudeSkier1.visible = false;
    }

    // --- BEAT 3 (3.0s - 4.7s): Reckless Skier #2 hits Lille Snemand!! ---
    if (t >= 2.95 && t <= 4.9) {
      const p = (t - 2.95) / 1.75;
      this.rudeSkier2.visible = true;
      const sx = 11 - p * 23;
      const sz = 2.6 - p * 6.0;
      this.rudeSkier2.position.set(sx, 0.1, sz);
      this.rudeSkier2.rotation.set(0.15, 1.3, 0.22);

      if (!this.babyHit && sx <= 1.8) {
        this.babyHit = true;
        audio.playCrash();
        audio.playBabyWhimper(0.2);
        world.emitBurst(
          this.originX + 1.2,
          this.originY + 0.9,
          this.originZ - 0.3,
          16,
          0xf8fbff,
          7,
          6,
          1.0
        );
        world.emitBurst(
          this.originX + 1.2,
          this.originY + 1.3,
          this.originZ - 0.3,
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

    // Baby Snemand tumbles & sits rubbing his head with crooked beanie & dizzy stars!
    if (this.babyHit) {
      const after = t - 3.68;
      if (after < 0.45) {
        const k = after / 0.45;
        this.baby.body.position.set(-k * 0.4, Math.sin(k * Math.PI) * 0.9, -k * 0.5);
        this.baby.body.rotation.set(-k * 1.1, k * 2.2, k * 0.5);
      } else {
        this.baby.body.position.set(-0.4, -0.1, -0.5);
        this.baby.body.rotation.set(-0.55, 0.4, 0.12);
        this.baby.beanie.rotation.set(0.2, 0, 0.42); // crooked little blue beanie!
        this.baby.leftArm.rotation.z = -1.3 + Math.sin(t * 14) * 0.2;
        this.baby.rightArm.rotation.z = 1.3 - Math.sin(t * 14) * 0.2;
        this.dizzyStars.visible = true;
        this.dizzyStars.position.set(0.8, 1.35, -0.8);
        this.dizzyStars.rotation.y = t * 5.5;
      }
    }

    // --- BEAT 4 (4.2s - 6.4s): Dad looks at his child, then ERUPTS in righteous fury! ---
    if (t >= 4.1 && t < 4.95) {
      // Looks sadly down at Lille Snemand
      this.dadHead.rotation.set(0.32, -0.55, 0);
      this.dadLeftArm.rotation.set(-0.6, 0, -0.1);
      this.dadRightArm.rotation.set(-0.8, 0, 0.2);
    } else if (t >= 4.95) {
      // Whips head toward the downhill slope -> EYES BLAZE CRIMSON -> MASSIVE ROAR!
      this.dadHead.rotation.set(-0.18, 0, 0);
      this.dadGroup.rotation.y = 0;
      this.dadBrows.position.y = 0.56;
      this.dadAngryEyes.visible = true;
      this.dadJaw.rotation.x = 0.72;

      const ragePhase = (t - 4.95) * 14;
      this.dadLeftArm.rotation.set(-2.65, 0, -0.45 + Math.sin(ragePhase) * 0.25);
      this.dadRightArm.rotation.set(-2.65, 0, 0.45 - Math.sin(ragePhase) * 0.25);
      this.dadTorso.rotation.x = -0.15;

      if (!this.dadRoared) {
        this.dadRoared = true;
        audio.playYetiRoar(0);
        this.roarRing.visible = true;
        this.roarRing.position.set(-1.1, 0.2, -0.1);
      }

      const rp = Math.min(1, (t - 4.95) / 0.85);
      this.roarRing.scale.setScalar(1 + rp * 11);
      this.roarRingMat.opacity = (1 - rp) * 0.8;
    }

    // --- Cinematic Camera Choreography ---
    const wx = this.originX;
    const wy = this.originY;
    const wz = this.originZ;
    let shake = 0;

    if (t < 3.4) {
      // Warm wide establishing shot framing cabin, mailbox, Dad & Baby Snemand
      const drift = t * 0.45;
      this.camPos.set(wx + 2.2 - drift * 0.5, wy + 3.8, wz - 9.8 + drift * 0.4);
      this.camLook.set(wx - 0.3, wy + 1.8, wz + 0.6);
    } else if (t < 4.95) {
      // Push in closer on knocked-over Lille Snemand and shocked Dad Snemand
      const k = Math.min(1, (t - 3.4) / 0.9);
      this.camPos.set(wx + 0.4, wy + 2.9 - k * 0.4, wz - 7.6 + k * 1.4);
      this.camLook.set(wx + 0.1, wy + 1.3, wz - 0.2);
      if (t >= 3.65 && t < 3.95) shake = 0.35;
    } else {
      // Dramatic low-angle close-up as Dad Snemand roars toward the camera!
      const k = Math.min(1, (t - 4.95) / 0.7);
      this.camPos.set(wx - 1.1, wy + 2.3 + k * 0.5, wz - 5.2 - k * 1.2);
      this.camLook.set(wx - 1.1, wy + 2.55, wz - 0.1);
      shake = Math.max(0, 0.55 * (1 - (t - 4.95) / 1.1));
    }

    const sx = shake > 0 ? (Math.random() - 0.5) * shake : 0;
    const sy = shake > 0 ? (Math.random() - 0.5) * shake : 0;
    camera.position.set(this.camPos.x + sx, this.camPos.y + sy, this.camPos.z);
    camera.lookAt(this.camLook);

    if (t >= this.totalDuration) {
      this.stop();
      onDone();
    }
  }
}
