import * as THREE from 'three';
import { AudioEngine } from '../engine/AudioEngine';
import { buildVoxelMesh } from '../engine/VoxelBuilder';
import { SLOPE_ANGLE_RAD, Terrain } from '../world/Terrain';
import {
  createBabyYetiRig,
  createCocoaMugMesh,
  createLanternPostMesh,
  createLetterEnvelopeMesh,
  createMailboxMesh,
  createMiniSnowmanMesh,
  createVoxelGeometrySet,
  createVoxelRival,
  createYardFenceMesh,
  createYetiCabinMesh,
} from '../world/VoxelAssets';
import { WorldManager } from '../world/WorldManager';

function smoothstep(x: number): number {
  const c = Math.max(0, Math.min(1, x));
  return c * c * (3 - 2 * c);
}

interface FlyingEnvelope {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
}

/**
 * Movie-quality (~12.2s) skippable 3D voxel opening cinematic set right at Dad Snemand's
 * cozy mountain homestead (z = 0), escalating from a peaceful cocoa morning to mailbox
 * vandalism and Lille Snemand getting bonked — culminating in a crimson-eyed sonic roar
 * and a zero-cut Bezier orbit directly behind Dad's shoulders into Snemand Hunt!
 */
export class IntroCinematic {
  public readonly group = new THREE.Group();
  public active = false;
  public backdropVisible = false;

  /** Atmospheric mood tint: -0.7 cozy morning -> 0 neutral -> +0.85 dramatic fury */
  public mood = -0.65;
  /** Widescreen letterbox progress: 1 = full cinema bars, 0 = retracted for gameplay */
  public letterboxAmount = 1;
  /** Desired cinematic camera FOV offset (subtle push-in on tender/roar beats) */
  public fovOffset = 0;

  private elapsed = 0;
  private readonly totalDuration = 12.2;

  private readonly cabin: { group: THREE.Group; smokePuffs: THREE.Mesh[] };
  private readonly lantern: THREE.Group;
  private readonly lanternLight: THREE.PointLight;
  private readonly fenceLeft: THREE.Group;
  private readonly fenceRight: THREE.Group;
  private readonly yardTrees: { mesh: THREE.Mesh; x: number; z: number }[] = [];

  private readonly mailbox: THREE.Group;
  private readonly envelopes: FlyingEnvelope[] = [];
  private readonly miniSnowman: THREE.Group;
  private readonly cocoa: { group: THREE.Group; steamPuffs: THREE.Mesh[] };
  private cocoaFlying = false;
  private cocoaPos = new THREE.Vector3();
  private cocoaVel = new THREE.Vector3();

  private readonly baby: ReturnType<typeof createBabyYetiRig>;
  private readonly dizzyStars = new THREE.Group();

  // Far Snemand standing at (0, 0, 0) — seamlessly replaced by PlayerYeti on handoff!
  private readonly dadGroup = new THREE.Group();
  private readonly dadTorso = new THREE.Group();
  private readonly dadHead = new THREE.Group();
  private readonly dadJaw = new THREE.Group();
  private readonly dadBrows = new THREE.Group();
  private readonly dadAngryEyes: THREE.Mesh;
  private readonly dadEyeLight: THREE.PointLight;
  private readonly dadLeftArm = new THREE.Group();
  private readonly dadRightArm = new THREE.Group();

  private readonly rudeSkier1: THREE.Group;
  private readonly rudeSkier2: THREE.Group;

  // Double-ring sonic roar shockwaves
  private readonly roarRing: THREE.Mesh;
  private readonly roarRingMat: THREE.MeshBasicMaterial;
  private readonly roarRing2: THREE.Mesh;
  private readonly roarRing2Mat: THREE.MeshBasicMaterial;

  private chimePlayed = false;
  private whoosh1Played = false;
  private mailboxSmashed = false;
  private dadSneezed = false;
  private whoosh2Played = false;
  private snowmanSmashed = false;
  private babyHit = false;
  private stingerPlayed = false;
  private dadRoared = false;
  private sprayTimer = 0;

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
    // 1. Cozy Snow Cabin perched uphill behind Dad (+Z)
    this.cabin = createYetiCabinMesh();
    this.cabin.group.position.set(-3.6, 1.4, 7.8);
    this.cabin.group.rotation.y = 0.26;
    this.group.add(this.cabin.group);

    // Warm flickering porch lantern post + real amber PointLight
    this.lantern = createLanternPostMesh();
    this.lantern.position.set(-0.2, 0, 4.7);
    this.lantern.rotation.y = -0.35;
    this.group.add(this.lantern);

    this.lanternLight = new THREE.PointLight(0xffb44c, 1.8, 14, 1.6);
    this.lanternLight.position.set(0.2, 2.3, 4.7);
    this.group.add(this.lanternLight);

    // Snowy wooden yard fences framing Dad's peaceful mountain clearing
    this.fenceLeft = createYardFenceMesh(4);
    this.fenceLeft.rotation.y = 0.22;
    this.group.add(this.fenceLeft);

    this.fenceRight = createYardFenceMesh(3);
    this.fenceRight.rotation.y = -0.25;
    this.group.add(this.fenceRight);

    // Lush framing snow-capped alpine pines around & uphill behind the homestead clearing
    const geoSet = createVoxelGeometrySet();
    const treeMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    const treeSpots = [
      { x: -10.5, z: 10.5, scale: 1.25, snow: true },
      { x: -12.4, z: 3.4, scale: 1.05, snow: false },
      { x: 9.8, z: 9.2, scale: 1.3, snow: true },
      { x: 11.6, z: 1.8, scale: 1.0, snow: true },
      { x: -8.6, z: -4.2, scale: 0.92, snow: true },
      // Distant alpine forest ridge behind the cabin
      { x: -15.5, z: 21.0, scale: 1.55, snow: true },
      { x: -6.2, z: 24.5, scale: 1.45, snow: false },
      { x: 4.5, z: 22.0, scale: 1.5, snow: true },
      { x: 15.0, z: 19.5, scale: 1.4, snow: false },
    ];
    for (const spot of treeSpots) {
      const m = new THREE.Mesh(spot.snow ? geoSet.treeSnow : geoSet.treeTall, treeMat);
      m.castShadow = true;
      m.scale.setScalar(spot.scale);
      this.group.add(m);
      this.yardTrees.push({ mesh: m, x: spot.x, z: spot.z });
    }

    // Mailbox + 3 hidden mail envelopes that flutter out when smashed!
    this.mailbox = createMailboxMesh();
    this.mailbox.position.set(3.4, 0.55, 2.6);
    this.group.add(this.mailbox);

    for (let i = 0; i < 3; i++) {
      const env = createLetterEnvelopeMesh();
      env.visible = false;
      this.group.add(env);
      this.envelopes.push({
        mesh: env,
        vx: 2.2 + i * 1.4,
        vy: 3.6 + i * 1.1,
        vz: -1.4 - i * 0.9,
        rx: 5 + i * 2.1,
        ry: 4.2 + i * 1.5,
        rz: 6.1 - i * 1.2,
      });
    }

    // Tiny carrot-nosed mini-snowman built by Lille Snemand!
    this.miniSnowman = createMiniSnowmanMesh();
    this.group.add(this.miniSnowman);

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

    // Glowing unlit crimson rage eyes + subtle red eye-flash point light
    const angryEyeMat = new THREE.MeshBasicMaterial({ color: 0xff2b2b });
    const eyeGeoL = new THREE.BoxGeometry(0.2, 0.15, 0.09);
    eyeGeoL.translate(-0.28, 0.45, -0.59);
    const eyeGeoR = new THREE.BoxGeometry(0.2, 0.15, 0.09);
    eyeGeoR.translate(0.28, 0.45, -0.59);
    this.dadAngryEyes = new THREE.Mesh(eyeGeoL, angryEyeMat);
    const rightEyeMesh = new THREE.Mesh(eyeGeoR, angryEyeMat);
    this.dadAngryEyes.add(rightEyeMesh);
    this.dadAngryEyes.visible = false;

    this.dadEyeLight = new THREE.PointLight(0xff2b2b, 0, 7, 1.8);
    this.dadEyeLight.position.set(0, 0.45, -0.95);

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
    this.dadHead.add(headMesh, this.dadAngryEyes, this.dadEyeLight, this.dadBrows, this.dadJaw);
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

    // Hot cocoa mug held peacefully by Dad until Rude Skier #1 ruins his morning!
    this.cocoa = createCocoaMugMesh();
    this.group.add(this.cocoa.group);

    this.dadGroup.add(legs, this.dadTorso);
    this.dadGroup.position.set(0, 0, 0);
    this.group.add(this.dadGroup);

    // 4. Two rude skiers invading the yard
    this.rudeSkier1 = createVoxelRival(false, 2);
    this.rudeSkier1.visible = false;
    this.rudeSkier2 = createVoxelRival(false, 1);
    this.rudeSkier2.visible = false;
    this.group.add(this.rudeSkier1, this.rudeSkier2);

    // 5. Double-ring crimson + frost sonic roar shockwaves (slope-aligned to hug the 15° snow)
    const ringGeo = new THREE.RingGeometry(0.68, 1.15, 12);
    ringGeo.rotateX(-Math.PI / 2);
    this.roarRingMat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.roarRing = new THREE.Mesh(ringGeo, this.roarRingMat);
    this.roarRing.rotation.x = SLOPE_ANGLE_RAD;
    this.roarRing.visible = false;

    this.roarRing2Mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.roarRing2 = new THREE.Mesh(ringGeo, this.roarRing2Mat);
    this.roarRing2.rotation.x = SLOPE_ANGLE_RAD;
    this.roarRing2.visible = false;
    this.group.add(this.roarRing, this.roarRing2);

    this.group.visible = false;
  }

  public start(terrain: Terrain): void {
    this.active = true;
    this.backdropVisible = true;
    this.elapsed = 0;
    this.mood = -0.65;
    this.letterboxAmount = 1;
    this.fovOffset = 0;

    this.chimePlayed = false;
    this.whoosh1Played = false;
    this.mailboxSmashed = false;
    this.dadSneezed = false;
    this.whoosh2Played = false;
    this.snowmanSmashed = false;
    this.babyHit = false;
    this.stingerPlayed = false;
    this.dadRoared = false;
    this.cocoaFlying = false;
    this.sprayTimer = 0;

    this.originY = terrain.getHeightAt(this.originX, this.originZ);
    this.group.position.set(this.originX, this.originY, this.originZ);
    this.group.visible = true;

    const groundRel = (rx: number, rz: number) =>
      terrain.getHeightAt(this.originX + rx, this.originZ + rz) - this.originY;

    // Ground cabin, lantern, fences, yard pines, mailbox, mini-snowman & baby on the 15° slope
    this.cabin.group.position.set(-3.6, groundRel(-3.6, 7.8) - 0.35, 7.8);

    const lanY = groundRel(-0.15, 4.7);
    this.lantern.position.set(-0.15, lanY - 0.08, 4.7);
    this.lanternLight.position.set(0.32, lanY + 1.65, 4.7);
    this.lanternLight.intensity = 1.8;

    this.fenceLeft.position.set(-7.6, groundRel(-7.6, 2.5) - 0.05, 2.5);
    this.fenceRight.position.set(6.4, groundRel(6.4, 3.1) - 0.05, 3.1);

    for (const tree of this.yardTrees) {
      tree.mesh.position.set(tree.x, groundRel(tree.x, tree.z) - 0.15, tree.z);
    }

    this.mailbox.position.set(3.4, groundRel(3.4, 2.6), 2.6);
    this.mailbox.rotation.set(0, 0, 0);
    this.mailbox.visible = true;

    for (const env of this.envelopes) {
      env.mesh.visible = false;
    }

    this.miniSnowman.position.set(3.25, groundRel(3.25, -0.15), -0.15);
    this.miniSnowman.rotation.set(0, -0.35, 0);
    this.miniSnowman.scale.setScalar(1);
    this.miniSnowman.visible = true;

    const babyY = groundRel(1.85, 0.25);
    this.baby.group.position.set(1.85, babyY, 0.25);
    this.baby.body.position.set(0, 0, 0);
    this.baby.body.rotation.set(0, 0, 0);
    this.baby.beanie.rotation.set(0, 0, 0);
    this.dizzyStars.visible = false;

    this.dadGroup.visible = true;
    this.dadGroup.position.set(0, 0, 0);
    this.dadGroup.rotation.set(0, 0.14, 0);
    this.dadTorso.rotation.set(0, 0, 0);
    this.dadHead.rotation.set(0, 0, 0);
    this.dadJaw.rotation.x = 0.05;
    this.dadBrows.position.y = 0.68;
    this.dadAngryEyes.visible = false;
    this.dadEyeLight.intensity = 0;

    this.cocoa.group.visible = true;
    this.cocoa.group.position.set(-1.18, 1.98, -0.78);
    this.cocoa.group.rotation.set(0, 0, 0);

    this.rudeSkier1.visible = false;
    this.rudeSkier2.visible = false;
    this.roarRing.visible = false;
    this.roarRing2.visible = false;
  }

  /**
   * Keeps the cozy Snow Cabin, lantern, fences & Baby Snemand waving behind you as you launch!
   */
  public finishIntoBackdrop(): void {
    this.active = false;
    this.mood = 0;
    this.letterboxAmount = 0;
    this.fovOffset = 0;
    this.dadGroup.visible = false;
    this.dadEyeLight.intensity = 0;
    this.rudeSkier1.visible = false;
    this.rudeSkier2.visible = false;
    this.roarRing.visible = false;
    this.roarRing2.visible = false;
    this.backdropVisible = true;
  }

  public stop(): void {
    this.active = false;
    this.mood = 0;
    this.letterboxAmount = 0;
    this.fovOffset = 0;
    this.backdropVisible = false;
    this.group.visible = false;
  }

  public updateBackdrop(time: number, playerZ: number): void {
    if (!this.backdropVisible || !this.group.visible) return;
    this.animateChimneySmoke(time);
    this.lanternLight.intensity = 1.65 + Math.sin(time * 9.5) * 0.25 + Math.sin(time * 17.3) * 0.12;
    if (this.dizzyStars.visible) {
      this.dizzyStars.rotation.y = time * 5.5;
    }
    if (playerZ < -60) {
      this.backdropVisible = false;
      this.group.visible = false;
    }
  }

  private animateChimneySmoke(t: number): void {
    this.cabin.smokePuffs.forEach((puff, i) => {
      const cycle = (t * 0.65 + i * 0.33) % 1;
      puff.position.set(
        1.65 + Math.sin(t * 2.1 + i) * 0.28 + cycle * 0.55,
        6.1 + cycle * 3.1,
        0.8 + cycle * 0.45
      );
      puff.scale.setScalar(0.55 + cycle * 0.95);
    });
  }

  private animateCocoaSteam(t: number): void {
    this.cocoa.steamPuffs.forEach((puff, i) => {
      const cycle = (t * 1.15 + i * 0.5) % 1;
      puff.visible = !this.cocoaFlying;
      puff.position.set(Math.sin(t * 4 + i) * 0.06, 0.26 + cycle * 0.45, 0);
      puff.scale.setScalar(0.65 + cycle * 0.7);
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

    // Brief dramatic slow-mo punch right as Lille Snemand gets bonked!
    const inSlowMo = this.elapsed >= 5.95 && this.elapsed < 6.26;
    const stepDt = inSlowMo ? dt * 0.42 : dt;
    this.elapsed += stepDt;
    const t = this.elapsed;

    this.animateChimneySmoke(t);
    this.animateCocoaSteam(t);
    this.lanternLight.intensity = 1.75 + Math.sin(t * 10.2) * 0.25 + Math.sin(t * 19.1) * 0.12;

    if (!this.chimePlayed && t >= 0.15) {
      this.chimePlayed = true;
      audio.playHearthChime();
    }

    // --- BEAT 1 (0.0s - 2.8s): Cozy golden alpine morning outside the smoking cabin ---
    if (t < 2.8) {
      const wave = Math.sin(t * 5.2);
      // Left arm comfortably holds steaming red Danish cocoa mug; right arm waves warmly!
      this.dadLeftArm.rotation.set(-1.12, 0.12, -0.14);
      this.dadRightArm.rotation.set(-1.92, 0, 0.35 + wave * 0.26);
      this.dadTorso.rotation.set(0, 0, Math.sin(t * 2.2) * 0.04);
      this.cocoa.group.position.set(-1.16, 2.02 + Math.sin(t * 2.2) * 0.04, -0.94);

      // Lille Snemand happily bounces next to his carrot-nosed mini-snowman
      this.baby.body.position.y = Math.abs(Math.sin(t * 6.4)) * 0.26;
      this.baby.leftArm.rotation.z = -0.35 + wave * 0.4;
      this.baby.rightArm.rotation.z = 0.35 - wave * 0.4;
    }

    // --- BEAT 2 (2.4s - 5.2s): Rude Skier #1 carves through the yard, smashes mailbox & ruins cocoa! ---
    if (t >= 2.4 && t <= 5.2) {
      if (!this.whoosh1Played && t >= 2.75) {
        this.whoosh1Played = true;
        audio.playWhoosh(-0.35);
      }

      const p = (t - 2.4) / 2.45;
      this.rudeSkier1.visible = p <= 1.05;
      const sx = -16 + p * 32;
      const sz = 8.0 - p * 9.5;
      const sy = terrain.getHeightAt(this.originX + sx, this.originZ + sz) - this.originY;
      this.rudeSkier1.position.set(sx, sy + 0.05, sz);
      this.rudeSkier1.rotation.set(0.14, -1.18, -0.24);

      // Continuous carving powder spray behind Rude Skier #1
      this.sprayTimer -= stepDt;
      if (this.rudeSkier1.visible && this.sprayTimer <= 0) {
        this.sprayTimer = 0.045;
        world.emitBurst(this.originX + sx, this.originY + sy + 0.25, this.originZ + sz, 2, 0xf4f9ff, 3.2, 2.6, 0.72);
      }

      if (!this.mailboxSmashed && sx >= 2.8) {
        this.mailboxSmashed = true;
        audio.playCrash();
        world.emitBurst(
          this.originX + 3.4,
          this.originY + this.mailbox.position.y + 1.0,
          this.originZ + 2.6,
          16,
          0x2563eb,
          8,
          7,
          1.0
        );
        world.emitBurst(
          this.originX + 3.4,
          this.originY + this.mailbox.position.y + 0.8,
          this.originZ + 2.6,
          8,
          0x7c4d2b,
          6,
          6,
          0.9
        );
        world.emitBurst(
          this.originX,
          this.originY + 1.9,
          this.originZ,
          16,
          0xf8fbff,
          7,
          6,
          1.0
        );

        // Scatter the 3 voxel mail envelopes from the smashed mailbox!
        for (const env of this.envelopes) {
          env.mesh.visible = true;
          env.mesh.position.set(3.4, this.mailbox.position.y + 1.25, 2.6);
        }
      }

      if (this.mailboxSmashed) {
        const after = Math.min(1.8, t - 3.85);
        this.mailbox.position.x = 3.4 + after * 3.8;
        this.mailbox.position.z = 2.6 - after * 1.9;
        this.mailbox.rotation.set(after * 6, after * 4.5, after * 7);

        for (let i = 0; i < this.envelopes.length; i++) {
          const env = this.envelopes[i];
          const dtEnv = Math.max(0, t - 3.85);
          const ex = 3.4 + env.vx * dtEnv;
          const ez = 2.6 + env.vz * dtEnv;
          const groundY = terrain.getHeightAt(this.originX + ex, this.originZ + ez) - this.originY + 0.08;
          const ey = Math.max(groundY, this.mailbox.position.y + 1.25 + env.vy * dtEnv - 4.2 * dtEnv * dtEnv);
          env.mesh.position.set(ex, ey, ez);
          if (ey > groundY + 0.02) {
            env.mesh.rotation.set(dtEnv * env.rx, dtEnv * env.ry, dtEnv * env.rz);
          }
        }
      }

      // Dad gets snow-blasted, drops his steaming cocoa mug, and sneezes ("ATJUU!")
      if (!this.dadSneezed && t >= 4.0) {
        this.dadSneezed = true;
        this.cocoaFlying = true;
        this.cocoaPos.copy(this.cocoa.group.position);
        this.cocoaVel.set(-3.2, 4.6, -2.4);
        audio.playYetiSneeze(0);
        world.emitBurst(this.originX, this.originY + 2.5, this.originZ - 0.8, 14, 0xffffff, 6.5, 4.5, 0.95);
      }
      if (t >= 4.0 && t < 4.9) {
        this.dadHead.rotation.x = Math.sin((t - 4.0) * 16) * 0.44;
        this.dadLeftArm.rotation.set(-0.85, 0, -0.35);
        this.dadRightArm.rotation.set(-0.85, 0, 0.35);
      }
    } else {
      this.rudeSkier1.visible = false;
    }

    // Physics arc for Dad's spilled red cocoa mug
    if (this.cocoaFlying) {
      this.cocoaVel.y -= 14.5 * stepDt;
      this.cocoaPos.addScaledVector(this.cocoaVel, stepDt);
      const mugGround =
        terrain.getHeightAt(this.originX + this.cocoaPos.x, this.originZ + this.cocoaPos.z) -
        this.originY +
        0.18;
      if (this.cocoaPos.y <= mugGround) {
        this.cocoaPos.y = mugGround;
        this.cocoaVel.multiplyScalar(0.35);
        this.cocoaVel.y = 0;
      } else {
        this.cocoa.group.rotation.x += stepDt * 7.5;
        this.cocoa.group.rotation.z += stepDt * 5.2;
      }
      this.cocoa.group.position.copy(this.cocoaPos);
    }

    // --- BEAT 3 (5.0s - 7.8s): Reckless Skier #2 smashes mini-snowman & bonks Lille Snemand!! ---
    if (t >= 5.0 && t <= 7.7) {
      if (!this.whoosh2Played && t >= 5.3) {
        this.whoosh2Played = true;
        audio.playWhoosh(0.45);
      }

      const p = (t - 5.0) / 2.35;
      this.rudeSkier2.visible = p <= 1.05;
      const sx = 16 - p * 32;
      const sz = 5.4 - p * 11.5;
      const sy = terrain.getHeightAt(this.originX + sx, this.originZ + sz) - this.originY;
      this.rudeSkier2.position.set(sx, sy + 0.05, sz);
      this.rudeSkier2.rotation.set(0.16, 1.15, 0.25);

      this.sprayTimer -= stepDt;
      if (this.rudeSkier2.visible && this.sprayTimer <= 0) {
        this.sprayTimer = 0.04;
        world.emitBurst(this.originX + sx, this.originY + sy + 0.25, this.originZ + sz, 2, 0xf4f9ff, 3.6, 2.8, 0.72);
      }

      // First plows straight through Lille Snemand's adorable mini-snowman!
      if (!this.snowmanSmashed && sx <= 4.1) {
        this.snowmanSmashed = true;
        this.miniSnowman.visible = false;
        world.emitBurst(
          this.originX + 3.25,
          this.originY + this.miniSnowman.position.y + 0.65,
          this.originZ - 0.15,
          16,
          0xffffff,
          7,
          6,
          1.0
        );
        world.emitBurst(
          this.originX + 3.25,
          this.originY + this.miniSnowman.position.y + 1.0,
          this.originZ - 0.15,
          5,
          0xf97316,
          6,
          7,
          0.9
        );
      }

      // Then clips Lille Snemand!!
      if (!this.babyHit && sx <= 2.35) {
        this.babyHit = true;
        audio.playCrash();
        audio.playBabyWhimper(0.2);
        world.emitBurst(
          this.originX + 1.85,
          this.originY + 1.0,
          this.originZ + 0.25,
          18,
          0xf8fbff,
          7.5,
          6.5,
          1.05
        );
        world.emitBurst(
          this.originX + 1.85,
          this.originY + 1.4,
          this.originZ + 0.25,
          10,
          0xfacc15,
          5.5,
          6.5,
          0.85
        );
      }
    } else {
      this.rudeSkier2.visible = false;
    }

    if (this.babyHit) {
      const after = t - 6.0;
      if (after < 0.55) {
        const k = Math.max(0, after) / 0.55;
        this.baby.body.position.set(-k * 0.35, Math.sin(k * Math.PI) * 0.95, -k * 0.45);
        this.baby.body.rotation.set(-k * 1.15, k * 2.2, k * 0.5);
      } else if (t < 8.6) {
        // Dazed on the snow with crooked beanie & spinning golden dizzy stars
        this.baby.body.position.set(-0.35, -0.1, -0.45);
        this.baby.body.rotation.set(-0.55, 0.4, 0.12);
        this.baby.beanie.rotation.set(0.2, 0, 0.44);
        this.baby.leftArm.rotation.z = -1.3 + Math.sin(t * 12) * 0.22;
        this.baby.rightArm.rotation.z = 1.3 - Math.sin(t * 12) * 0.22;
        this.dizzyStars.visible = true;
        this.dizzyStars.position.set(1.5, this.baby.group.position.y + 1.42, -0.2);
        this.dizzyStars.rotation.y = t * 5.2;
      } else {
        // Once Dad roars to defend him, Lille Snemand hops upright cheering his dad on!
        const cheer = smoothstep((t - 8.6) / 0.5);
        this.baby.body.position.set(
          -0.35 * (1 - cheer * 0.3),
          -0.1 * (1 - cheer) + Math.abs(Math.sin(t * 11)) * 0.28 * cheer,
          -0.45
        );
        this.baby.body.rotation.set(-0.55 * (1 - cheer), 0.4 * (1 - cheer), 0.12 * (1 - cheer));
        this.baby.beanie.rotation.set(0.15, 0, 0.34);
        this.baby.leftArm.rotation.z = -2.35 + Math.sin(t * 16) * 0.28;
        this.baby.rightArm.rotation.z = 2.35 - Math.sin(t * 16) * 0.28;
        this.dizzyStars.visible = false;
      }
    }

    // --- BEAT 4 (6.5s - 10.2s): Tender Dad check -> Tension swell -> CRIMSON-EYED SONIC ROAR! ---
    if (t >= 6.5 && t < 8.4) {
      const lean = smoothstep((t - 6.5) / 0.65);
      this.dadTorso.rotation.set(-0.28 * lean, -0.35 * lean, 0);
      this.dadHead.rotation.set(0.36 * lean, -0.42 * lean, 0);
      this.dadLeftArm.rotation.set(-0.75 * lean, 0, -0.15);
      this.dadRightArm.rotation.set(-1.15 * lean, 0, 0.32 * lean);

      // Rising bass-horn tension stinger right before Dad snaps!
      if (!this.stingerPlayed && t >= 7.55) {
        this.stingerPlayed = true;
        audio.playCinematicStinger();
      }
    } else if (t >= 8.4) {
      // Straightens up to towering rage, eyes blaze crimson, double sonic shockwave ROAR!
      this.dadTorso.rotation.set(-0.2, 0, 0);
      this.dadHead.rotation.set(-0.16, 0, 0);
      this.dadGroup.rotation.y = 0;
      this.dadBrows.position.y = 0.54;
      this.dadAngryEyes.visible = true;
      this.dadEyeLight.intensity = 2.6 + Math.sin((t - 8.4) * 24) * 0.6;
      this.dadJaw.rotation.x = 0.74;

      const ragePhase = (t - 8.4) * 14.5;
      this.dadLeftArm.rotation.set(-2.65, 0, -0.44 + Math.sin(ragePhase) * 0.28);
      this.dadRightArm.rotation.set(-2.65, 0, 0.44 - Math.sin(ragePhase) * 0.28);

      if (!this.dadRoared) {
        this.dadRoared = true;
        audio.playYetiRoar(0);
        audio.playYetiStomp(1.0, 0);
        this.roarRing.visible = true;
        this.roarRing.position.set(0, 0.42, 0);
        this.roarRing2.visible = true;
        this.roarRing2.position.set(0, 0.48, 0);
        // Dramatic radial snow blast from Dad's mighty stomp + roaring breath!
        world.emitBurst(this.originX, this.originY + 0.4, this.originZ, 24, 0xf8fbff, 11, 5.5, 1.15);
        world.emitBurst(this.originX, this.originY + 2.5, this.originZ - 0.9, 12, 0xef4444, 6, 4, 0.85);
      }

      const rp1 = Math.min(1, (t - 8.4) / 1.15);
      this.roarRing.scale.setScalar(1 + rp1 * 15);
      this.roarRingMat.opacity = (1 - rp1) * 0.85;

      const rp2 = Math.max(0, Math.min(1, (t - 8.62) / 1.1));
      this.roarRing2.scale.setScalar(1 + rp2 * 13);
      this.roarRing2Mat.opacity = rp2 > 0 ? (1 - rp2) * 0.72 : 0;
    }

    // --- Atmospheric Mood, Letterbox Retraction & Dynamic Cinematic FOV ---
    if (t < 5.2) {
      this.mood = -0.65;
      this.letterboxAmount = 1;
      this.fovOffset = 0;
    } else if (t < 8.4) {
      const k = smoothstep((t - 5.2) / 3.0);
      this.mood = -0.65 + k * 0.85; // warms -> crisp tension
      this.letterboxAmount = 1;
      this.fovOffset = -k * 6.5; // intimate cinematic lens push-in on tender Dad moment
    } else if (t < 10.2) {
      const k = smoothstep((t - 8.4) / 0.55);
      this.mood = 0.2 + k * 0.7; // dramatic alpine fury tint!
      this.letterboxAmount = 1;
      this.fovOffset = -6.5 + k * 2.5;
    } else {
      const s = smoothstep((t - 10.2) / (this.totalDuration - 10.2));
      this.mood = 0.9 * (1 - s);
      this.letterboxAmount = 1 - s; // cinema letterbox bars glide smoothly open!
      this.fovOffset = -4.0 * (1 - s) + Math.sin(s * Math.PI) * 3.5; // heroic launch swell
    }

    // --- Zoomed-Out Movie Camera + Silky 2.0s Orbit Directly Behind Dad's Shoulders! ---
    const wx = this.originX;
    const wy = this.originY;
    const wz = this.originZ;
    let shake = 0;

    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    const wideScale = aspect < 1 ? 1.32 : 1.0;

    if (t < 5.2) {
      // Sweeping wide establishing crane glide across the snow clearing, smoking cabin & yard
      const drift = smoothstep(t / 5.2);
      this.camPos.set(
        wx + (6.6 - drift * 3.6) * wideScale,
        wy + (8.6 - drift * 1.2) * wideScale,
        wz - (20.2 - drift * 3.2) * wideScale
      );
      this.camLook.set(wx - 0.3 + drift * 0.3, wy + 2.0, wz + 2.5 - drift * 0.6);
      if (t >= 3.85 && t < 4.15) shake = 0.24;
    } else if (t < 8.4) {
      // Dramatic medium shot framing Lille Snemand getting bonked & Dad leaning down to check on him
      const k = smoothstep((t - 5.2) / 1.45);
      this.p0.set(wx + 3.0 * wideScale, wy + 7.4 * wideScale, wz - 17.0 * wideScale);
      this.p1.set(wx + 2.0 * wideScale, wy + 5.7 * wideScale, wz - 14.2 * wideScale);
      this.camPos.lerpVectors(this.p0, this.p1, k);
      this.l0.set(wx, wy + 2.0, wz + 1.9);
      this.l1.set(wx + 0.75, wy + 1.45, wz + 0.35);
      this.camLook.lerpVectors(this.l0, this.l1, k);
      if (t >= 5.95 && t < 6.4) shake = 0.42;
    } else if (t < 10.2) {
      // Heroic low-angle roar framing Dad's blazing red eyes, cheering baby, cabin & double shockwave!
      const k = smoothstep((t - 8.4) / 0.85);
      this.p0.set(wx + 2.0 * wideScale, wy + 5.7 * wideScale, wz - 14.2 * wideScale);
      this.p1.set(wx + 0.5 * wideScale, wy + 5.2 * wideScale, wz - 13.0 * wideScale);
      this.camPos.lerpVectors(this.p0, this.p1, k);
      this.l0.set(wx + 0.75, wy + 1.45, wz + 0.35);
      this.l1.set(wx, wy + 2.15, wz);
      this.camLook.lerpVectors(this.l0, this.l1, k);
      shake = Math.max(0, 0.58 * (1 - (t - 8.4) / 1.05));
    } else {
      // BEAT 5 (10.2s - 12.2s): Silky 2.0s Bezier whip-orbit straight into playable Snemand Hunt!
      const s = smoothstep((t - 10.2) / (this.totalDuration - 10.2));
      const inv = 1 - s;
      this.p0.set(wx + 0.5 * wideScale, wy + 5.2 * wideScale, wz - 13.0 * wideScale);
      this.p1.set(wx + 16.5 * wideScale, wy + 8.9, wz + 2.8);
      this.p2.set(wx, wy + 9.8, wz + 15.2);

      this.camPos.set(
        inv * inv * this.p0.x + 2 * inv * s * this.p1.x + s * s * this.p2.x,
        inv * inv * this.p0.y + 2 * inv * s * this.p1.y + s * s * this.p2.y,
        inv * inv * this.p0.z + 2 * inv * s * this.p1.z + s * s * this.p2.z
      );

      this.l0.set(wx, wy + 2.15, wz);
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
