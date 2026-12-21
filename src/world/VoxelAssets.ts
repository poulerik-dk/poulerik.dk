import * as THREE from 'three';
import { buildVoxelGeometry, buildVoxelMesh, VoxelBox } from '../engine/VoxelBuilder';

export interface VoxelGeometrySet {
  treeSmall: THREE.BufferGeometry;
  treeTall: THREE.BufferGeometry;
  treeSnow: THREE.BufferGeometry;
  treeDead: THREE.BufferGeometry;
  rock: THREE.BufferGeometry;
  stump: THREE.BufferGeometry;
  ramp: THREE.BufferGeometry;
  mogul: THREE.BufferGeometry;
  flagRed: THREE.BufferGeometry;
  flagBlue: THREE.BufferGeometry;
  liftPylon: THREE.BufferGeometry;
  flame: THREE.BufferGeometry;
}

function createSmallTreeGeometry(): THREE.BufferGeometry {
  const boxes: VoxelBox[] = [
    // Trunk
    { x: 0, y: 0.45, z: 0, w: 0.46, h: 0.9, d: 0.46, color: 0x6b4423 },
    // Lower foliage tier
    { x: 0, y: 1.25, z: 0, w: 2.1, h: 0.78, d: 2.1, color: 0x1e6f3d },
    { x: 0, y: 1.95, z: 0, w: 1.6, h: 0.74, d: 1.6, color: 0x258549 },
    { x: 0, y: 2.6, z: 0, w: 1.05, h: 0.68, d: 1.05, color: 0x2ea057 },
    { x: 0, y: 3.15, z: 0, w: 0.52, h: 0.55, d: 0.52, color: 0x38b365 },
  ];
  return buildVoxelGeometry(boxes);
}

function createTallTreeGeometry(): THREE.BufferGeometry {
  const boxes: VoxelBox[] = [
    // Sturdy trunk
    { x: 0, y: 0.75, z: 0, w: 0.62, h: 1.5, d: 0.62, color: 0x5c3a1e },
    // 5 chunky stepped tiers
    { x: 0, y: 1.8, z: 0, w: 2.8, h: 0.92, d: 2.8, color: 0x165c32 },
    { x: 0, y: 2.65, z: 0, w: 2.3, h: 0.88, d: 2.3, color: 0x1d703d },
    { x: 0, y: 3.45, z: 0, w: 1.8, h: 0.84, d: 1.8, color: 0x238248 },
    { x: 0, y: 4.2, z: 0, w: 1.25, h: 0.78, d: 1.25, color: 0x2b9655 },
    { x: 0, y: 4.9, z: 0, w: 0.72, h: 0.72, d: 0.72, color: 0x35ab64 },
    { x: 0, y: 5.45, z: 0, w: 0.36, h: 0.45, d: 0.36, color: 0x43be73 },
  ];
  return buildVoxelGeometry(boxes);
}

function createSnowTreeGeometry(): THREE.BufferGeometry {
  const boxes: VoxelBox[] = [
    { x: 0, y: 0.55, z: 0, w: 0.54, h: 1.1, d: 0.54, color: 0x623d1f },
    // Foliage + crisp white snow voxel caps on each tier
    { x: 0, y: 1.4, z: 0, w: 2.4, h: 0.74, d: 2.4, color: 0x1d6840 },
    { x: 0, y: 1.82, z: 0, w: 2.25, h: 0.22, d: 2.25, color: 0xf0f7ff },
    { x: 0, y: 2.3, z: 0, w: 1.85, h: 0.7, d: 1.85, color: 0x22794b },
    { x: 0, y: 2.7, z: 0, w: 1.72, h: 0.22, d: 1.72, color: 0xf4f9ff },
    { x: 0, y: 3.15, z: 0, w: 1.25, h: 0.66, d: 1.25, color: 0x2a8e58 },
    { x: 0, y: 3.53, z: 0, w: 1.14, h: 0.22, d: 1.14, color: 0xf8fbff },
    { x: 0, y: 3.92, z: 0, w: 0.62, h: 0.58, d: 0.62, color: 0xf4f9ff },
  ];
  return buildVoxelGeometry(boxes);
}

function createDeadTreeGeometry(): THREE.BufferGeometry {
  const boxes: VoxelBox[] = [
    { x: 0, y: 1.0, z: 0, w: 0.48, h: 2.0, d: 0.48, color: 0x6d503a },
    { x: 0.08, y: 2.4, z: 0, w: 0.36, h: 1.1, d: 0.36, color: 0x7a5b42 },
    // Gnarly voxel branches
    { x: -0.62, y: 1.85, z: 0, w: 0.9, h: 0.28, d: 0.28, color: 0x6d503a },
    { x: -0.95, y: 2.25, z: 0, w: 0.28, h: 0.65, d: 0.28, color: 0x7a5b42 },
    { x: 0.65, y: 2.2, z: 0.15, w: 0.88, h: 0.28, d: 0.28, color: 0x6d503a },
    { x: 0.98, y: 2.68, z: 0.15, w: 0.26, h: 0.72, d: 0.26, color: 0x7a5b42 },
    { x: 0.05, y: 2.75, z: -0.5, w: 0.26, h: 0.26, d: 0.75, color: 0x6d503a },
  ];
  return buildVoxelGeometry(boxes);
}

function createRockGeometry(): THREE.BufferGeometry {
  const boxes: VoxelBox[] = [
    { x: 0, y: 0.42, z: 0, w: 1.9, h: 0.86, d: 1.65, color: 0x747e8a },
    { x: -0.32, y: 0.88, z: 0.1, w: 1.15, h: 0.68, d: 1.15, color: 0x8893a0 },
    { x: 0.48, y: 0.68, z: -0.18, w: 0.92, h: 0.56, d: 0.96, color: 0x646e7a },
    // Snow dusting on top
    { x: -0.28, y: 1.26, z: 0.1, w: 0.96, h: 0.16, d: 0.95, color: 0xf0f6ff },
    { x: 0.45, y: 0.99, z: -0.18, w: 0.72, h: 0.14, d: 0.72, color: 0xeaf2fc },
  ];
  return buildVoxelGeometry(boxes);
}

function createStumpGeometry(): THREE.BufferGeometry {
  const boxes: VoxelBox[] = [
    { x: 0, y: 0.36, z: 0, w: 1.05, h: 0.72, d: 1.05, color: 0x694222 },
    { x: -0.48, y: 0.14, z: 0.22, w: 0.45, h: 0.28, d: 0.45, color: 0x5c381c },
    { x: 0.46, y: 0.14, z: -0.25, w: 0.48, h: 0.28, d: 0.44, color: 0x5c381c },
    // Freshly cut wood top ring
    { x: 0, y: 0.74, z: 0, w: 0.88, h: 0.1, d: 0.88, color: 0xd9b382 },
    { x: 0, y: 0.79, z: 0, w: 0.42, h: 0.06, d: 0.42, color: 0xb58955 },
  ];
  return buildVoxelGeometry(boxes);
}

/**
 * Iconic SkiFree rainbow-striped voxel launch ramp!
 * Low on uphill (+Z), rising cleanly toward downhill (-Z) launch lip.
 */
function createRampGeometry(): THREE.BufferGeometry {
  const rainbow = [0xe83b3b, 0xf78c28, 0xf7d834, 0x3ec754, 0x2c8cf5, 0x8c4ae8];
  const boxes: VoxelBox[] = [];
  const stepDepth = 0.56;
  const width = 3.2;

  for (let i = 0; i < rainbow.length; i++) {
    const h = 0.24 + i * 0.22;
    const z = (2.5 - i) * stepDepth; // +Z (entry) -> -Z (launch lip)
    boxes.push({
      x: 0,
      y: h * 0.5,
      z,
      w: width,
      h,
      d: stepDepth + 0.02,
      color: rainbow[i],
      shadeJitter: 0.01,
    });
  }

  // Crisp snow side banks anchoring the ramp
  boxes.push(
    { x: -width * 0.5 - 0.18, y: 0.45, z: 0, w: 0.36, h: 0.9, d: 3.3, color: 0xdbe9f7 },
    { x: width * 0.5 + 0.18, y: 0.45, z: 0, w: 0.36, h: 0.9, d: 3.3, color: 0xdbe9f7 }
  );

  return buildVoxelGeometry(boxes);
}

function createMogulGeometry(): THREE.BufferGeometry {
  const boxes: VoxelBox[] = [
    { x: 0, y: 0.18, z: 0, w: 2.5, h: 0.36, d: 1.9, color: 0xd4e5f7 },
    { x: 0, y: 0.42, z: -0.05, w: 1.65, h: 0.26, d: 1.25, color: 0xe7f2ff },
    { x: 0, y: 0.58, z: -0.08, w: 0.9, h: 0.18, d: 0.72, color: 0xf7fbff },
  ];
  return buildVoxelGeometry(boxes);
}

function createSlalomFlagGeometry(flagColor: number): THREE.BufferGeometry {
  const boxes: VoxelBox[] = [
    // Base snow mound
    { x: 0, y: 0.14, z: 0, w: 0.75, h: 0.28, d: 0.75, color: 0xd6e6f7 },
    // Tall striped pole
    { x: 0, y: 1.55, z: 0, w: 0.18, h: 2.8, d: 0.18, color: 0xf5f8fc },
    { x: 0, y: 0.95, z: 0, w: 0.21, h: 0.35, d: 0.21, color: flagColor },
    { x: 0, y: 1.75, z: 0, w: 0.21, h: 0.35, d: 0.21, color: flagColor },
    // Pennant flag voxels
    { x: 0.62, y: 2.55, z: 0, w: 1.1, h: 0.72, d: 0.12, color: flagColor },
    { x: 1.25, y: 2.55, z: 0, w: 0.32, h: 0.44, d: 0.12, color: flagColor },
  ];
  return buildVoxelGeometry(boxes);
}

function createLiftPylonGeometry(): THREE.BufferGeometry {
  const boxes: VoxelBox[] = [
    // Concrete voxel base
    { x: 0, y: 0.45, z: 0, w: 1.6, h: 0.9, d: 1.6, color: 0x7c8794 },
    // Vertical steel truss mast
    { x: 0, y: 4.9, z: 0, w: 0.68, h: 8.2, d: 0.68, color: 0x4a5568 },
    // Hazard yellow stripe near skier height
    { x: 0, y: 1.8, z: 0, w: 0.76, h: 0.95, d: 0.76, color: 0xf6c42d },
    // Overhead crossbar arm
    { x: 0, y: 8.85, z: 0, w: 4.8, h: 0.52, d: 0.56, color: 0x3b4454 },
    // Pulley wheels on both sides
    { x: -2.15, y: 8.55, z: 0, w: 0.38, h: 0.72, d: 0.72, color: 0x242a34 },
    { x: 2.15, y: 8.55, z: 0, w: 0.38, h: 0.72, d: 0.72, color: 0x242a34 },
  ];
  return buildVoxelGeometry(boxes);
}

function createFlameGeometry(): THREE.BufferGeometry {
  const boxes: VoxelBox[] = [
    { x: 0, y: 1.6, z: 0, w: 1.45, h: 1.2, d: 1.45, color: 0xff5a1f },
    { x: 0.2, y: 2.5, z: -0.15, w: 0.95, h: 1.1, d: 0.95, color: 0xff9e1b },
    { x: -0.15, y: 3.3, z: 0.1, w: 0.58, h: 0.9, d: 0.58, color: 0xffe047 },
  ];
  return buildVoxelGeometry(boxes);
}

export function createVoxelGeometrySet(): VoxelGeometrySet {
  return {
    treeSmall: createSmallTreeGeometry(),
    treeTall: createTallTreeGeometry(),
    treeSnow: createSnowTreeGeometry(),
    treeDead: createDeadTreeGeometry(),
    rock: createRockGeometry(),
    stump: createStumpGeometry(),
    ramp: createRampGeometry(),
    mogul: createMogulGeometry(),
    flagRed: createSlalomFlagGeometry(0xe63946),
    flagBlue: createSlalomFlagGeometry(0x1d7dfa),
    liftPylon: createLiftPylonGeometry(),
    flame: createFlameGeometry(),
  };
}

/**
 * Chunky voxel Ski Lift Chair hanging from overhead cable
 */
export function createLiftChairMesh(): THREE.Group {
  const group = new THREE.Group();
  const chair = buildVoxelMesh(
    [
      // Hanger rod
      { x: 0, y: -0.9, z: 0, w: 0.14, h: 1.8, d: 0.14, color: 0x2f3744 },
      // Seat bench
      { x: 0, y: -1.85, z: 0, w: 1.75, h: 0.22, d: 0.72, color: 0xf5b727 },
      // Backrest
      { x: 0, y: -1.45, z: 0.3, w: 1.75, h: 0.65, d: 0.18, color: 0xe09f1f },
      // Tiny voxel passenger enjoying the ride!
      { x: -0.35, y: -1.35, z: -0.02, w: 0.52, h: 0.65, d: 0.42, color: 0xe63946 },
      { x: -0.35, y: -0.82, z: -0.02, w: 0.4, h: 0.4, d: 0.4, color: 0xffd1aa },
      { x: -0.35, y: -0.58, z: -0.02, w: 0.44, h: 0.22, d: 0.44, color: 0x264653 },
    ],
    false
  );
  group.add(chair);
  return group;
}

/**
 * Classic SkiFree wandering voxel dog!
 */
export function createVoxelDog(): { group: THREE.Group; tail: THREE.Mesh } {
  const group = new THREE.Group();
  const body = buildVoxelMesh([
    // Body
    { x: 0, y: 0.56, z: 0, w: 0.95, h: 0.46, d: 0.46, color: 0xb8763e },
    // White chest spot
    { x: 0.36, y: 0.52, z: 0, w: 0.28, h: 0.36, d: 0.48, color: 0xf4eee6 },
    // Head
    { x: 0.55, y: 0.82, z: 0, w: 0.46, h: 0.42, d: 0.42, color: 0xc9864a },
    // Snout + black nose
    { x: 0.82, y: 0.75, z: 0, w: 0.24, h: 0.22, d: 0.26, color: 0xe8c39e },
    { x: 0.95, y: 0.8, z: 0, w: 0.1, h: 0.1, d: 0.12, color: 0x1b1f24 },
    // Floppy ears
    { x: 0.48, y: 0.82, z: 0.24, w: 0.18, h: 0.3, d: 0.1, color: 0x734420 },
    { x: 0.48, y: 0.82, z: -0.24, w: 0.18, h: 0.3, d: 0.1, color: 0x734420 },
    // 4 chunky paws
    { x: 0.3, y: 0.2, z: 0.14, w: 0.18, h: 0.38, d: 0.16, color: 0x9e6231 },
    { x: 0.3, y: 0.2, z: -0.14, w: 0.18, h: 0.38, d: 0.16, color: 0x9e6231 },
    { x: -0.32, y: 0.2, z: 0.14, w: 0.18, h: 0.38, d: 0.16, color: 0x9e6231 },
    { x: -0.32, y: 0.2, z: -0.14, w: 0.18, h: 0.38, d: 0.16, color: 0x9e6231 },
  ]);
  const tail = buildVoxelMesh([
    { x: -0.14, y: 0.14, z: 0, w: 0.32, h: 0.14, d: 0.14, color: 0xc9864a },
  ]);
  tail.position.set(-0.46, 0.72, 0);
  group.add(body, tail);
  return { group, tail };
}

/**
 * Chunky voxel Rival Snowboarder / NPC Skier cruising (or fleeing!) across the slope
 */
export const RIVAL_PALETTES = [
  { jacket: 0x1d7dfa, beanie: 0xe63946, ski: 0xe63946 },
  { jacket: 0xf97316, beanie: 0x14b8a6, ski: 0x06b6d4 },
  { jacket: 0x8b5cf6, beanie: 0xfacc15, ski: 0xf43f5e },
  { jacket: 0xe63946, beanie: 0xf8fafc, ski: 0xfacc15 },
  { jacket: 0x10b981, beanie: 0xf97316, ski: 0x1d7dfa },
  { jacket: 0xec4899, beanie: 0x38bdf8, ski: 0xfacc15 },
];

export function createVoxelRival(isSnowboarder: boolean, paletteIndex = 0): THREE.Group {
  const group = new THREE.Group();
  const pal = RIVAL_PALETTES[paletteIndex % RIVAL_PALETTES.length];
  const boxes: VoxelBox[] = [
    // Legs
    { x: -0.16, y: 0.52, z: 0, w: 0.24, h: 0.74, d: 0.26, color: 0x1e293b },
    { x: 0.16, y: 0.52, z: 0, w: 0.24, h: 0.74, d: 0.26, color: 0x1e293b },
    // Jacket
    { x: 0, y: 1.18, z: 0, w: 0.68, h: 0.72, d: 0.42, color: pal.jacket },
    // Arms out for balance
    { x: -0.52, y: 1.24, z: 0, w: 0.4, h: 0.22, d: 0.22, color: pal.jacket },
    { x: 0.52, y: 1.24, z: 0, w: 0.4, h: 0.22, d: 0.22, color: pal.jacket },
    // Head + goggles + beanie
    { x: 0, y: 1.76, z: 0, w: 0.48, h: 0.46, d: 0.46, color: 0xffd1aa },
    { x: 0, y: 1.8, z: -0.22, w: 0.44, h: 0.16, d: 0.1, color: 0x0f172a },
    { x: 0, y: 2.04, z: 0, w: 0.52, h: 0.24, d: 0.5, color: pal.beanie },
  ];

  if (isSnowboarder) {
    boxes.push({ x: 0, y: 0.08, z: 0, w: 0.52, h: 0.12, d: 1.78, color: pal.ski });
  } else {
    boxes.push(
      { x: -0.22, y: 0.07, z: -0.05, w: 0.16, h: 0.1, d: 1.82, color: pal.ski },
      { x: 0.22, y: 0.07, z: -0.05, w: 0.16, h: 0.1, d: 1.82, color: pal.ski }
    );
  }

  group.add(buildVoxelMesh(boxes));
  return group;
}

/**
 * Wriggling captured skier prop held in Snemand's claws during the feast animation!
 */
export function createCapturedSkierProp(paletteIndex = 0): THREE.Group {
  const group = new THREE.Group();
  const pal = RIVAL_PALETTES[paletteIndex % RIVAL_PALETTES.length];
  const mesh = buildVoxelMesh(
    [
      // Flailing ski boots & legs
      { x: -0.18, y: -0.34, z: 0.05, w: 0.22, h: 0.52, d: 0.24, color: 0x1e293b },
      { x: 0.18, y: -0.34, z: -0.05, w: 0.22, h: 0.52, d: 0.24, color: 0x1e293b },
      // Skis sticking out comically
      { x: -0.22, y: -0.6, z: 0.05, w: 0.14, h: 0.08, d: 1.25, color: pal.ski },
      { x: 0.22, y: -0.6, z: -0.05, w: 0.14, h: 0.08, d: 1.25, color: pal.ski },
      // Colorful ski jacket
      { x: 0, y: 0.14, z: 0, w: 0.62, h: 0.58, d: 0.38, color: pal.jacket },
      // Arms flailing upward in panic!
      { x: -0.44, y: 0.36, z: 0, w: 0.24, h: 0.44, d: 0.22, color: pal.jacket },
      { x: 0.44, y: 0.36, z: 0, w: 0.24, h: 0.44, d: 0.22, color: pal.jacket },
      // Terrified head + goggles + beanie
      { x: 0, y: 0.64, z: 0, w: 0.42, h: 0.4, d: 0.4, color: 0xffd1aa },
      { x: 0, y: 0.68, z: -0.19, w: 0.38, h: 0.13, d: 0.09, color: 0x0f172a },
      { x: 0, y: 0.88, z: 0, w: 0.46, h: 0.2, d: 0.44, color: pal.beanie },
    ],
    false
  );
  group.add(mesh);
  return group;
}

/**
 * Cozy chunky voxel Snow Cabin with warm glowing window, chimney, and wooden PRIVAT yard sign!
 */
export function createYetiCabinMesh(): {
  group: THREE.Group;
  smokePuffs: THREE.Mesh[];
} {
  const group = new THREE.Group();
  const cabin = buildVoxelMesh([
    // Stone foundation
    { x: 0, y: 0.35, z: 0, w: 6.0, h: 0.7, d: 5.2, color: 0x64748b },
    // Cozy timber log walls
    { x: 0, y: 1.95, z: 0, w: 5.6, h: 2.5, d: 4.8, color: 0x7c4d2b },
    // Horizontal log accent trim
    { x: 0, y: 1.25, z: 0, w: 5.75, h: 0.22, d: 4.95, color: 0x653d20 },
    { x: 0, y: 2.35, z: 0, w: 5.75, h: 0.22, d: 4.95, color: 0x653d20 },
    // Wooden front door (facing -Z downhill/yard)
    { x: -1.1, y: 1.55, z: -2.44, w: 1.25, h: 1.9, d: 0.16, color: 0x4e2d16 },
    { x: -0.68, y: 1.52, z: -2.54, w: 0.14, h: 0.14, d: 0.12, color: 0xfacc15 },
    // Warm glowing amber window + mullions
    { x: 1.25, y: 1.95, z: -2.44, w: 1.45, h: 1.15, d: 0.14, color: 0xfde047 },
    { x: 1.25, y: 1.95, z: -2.52, w: 1.55, h: 0.14, d: 0.08, color: 0x4e2d16 },
    { x: 1.25, y: 1.95, z: -2.52, w: 0.14, h: 1.25, d: 0.08, color: 0x4e2d16 },
    // Stepped snow-covered pitched roof
    { x: 0, y: 3.45, z: 0, w: 6.4, h: 0.55, d: 5.5, color: 0x475569 },
    { x: 0, y: 3.95, z: 0, w: 5.2, h: 0.52, d: 4.6, color: 0xf1f7ff },
    { x: 0, y: 4.42, z: 0, w: 3.7, h: 0.5, d: 3.6, color: 0xf8fbff },
    { x: 0, y: 4.86, z: 0, w: 2.1, h: 0.44, d: 2.4, color: 0xffffff },
    // Stone chimney
    { x: 1.65, y: 4.85, z: 0.8, w: 0.96, h: 2.1, d: 0.96, color: 0x64748b },
    { x: 1.65, y: 5.95, z: 0.8, w: 1.12, h: 0.22, d: 1.12, color: 0xe2e8f0 },
    // Crooked wooden "PRIVAT" yard sign right out front
    { x: -3.9, y: 0.95, z: -3.2, w: 0.22, h: 1.9, d: 0.22, color: 0x5c3a1e },
    { x: -3.9, y: 1.65, z: -3.26, w: 1.65, h: 0.68, d: 0.16, color: 0xd9a86c },
    { x: -3.9, y: 1.65, z: -3.36, w: 1.25, h: 0.16, d: 0.06, color: 0xb91c1c },
  ]);
  group.add(cabin);

  // 3 gentle voxel smoke puffs rising from the chimney
  const smokePuffs: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const puff = buildVoxelMesh(
      [{ x: 0, y: 0, z: 0, w: 0.62, h: 0.52, d: 0.62, color: 0xe2e8f0 }],
      false
    );
    puff.position.set(1.65, 6.2 + i * 0.95, 0.8);
    group.add(puff);
    smokePuffs.push(puff);
  }

  return { group, smokePuffs };
}

/**
 * Cute wooden mailbox outside the cabin (ready to be rudely smashed by a passing skier!)
 */
export function createMailboxMesh(): THREE.Group {
  const group = new THREE.Group();
  const box = buildVoxelMesh([
    { x: 0, y: 0.6, z: 0, w: 0.2, h: 1.2, d: 0.2, color: 0x5c3a1e },
    { x: 0, y: 1.32, z: 0, w: 0.58, h: 0.44, d: 0.82, color: 0x2563eb },
    { x: 0.34, y: 1.38, z: -0.1, w: 0.1, h: 0.36, d: 0.12, color: 0xef4444 },
  ]);
  group.add(box);
  return group;
}

/**
 * Adorable chunky voxel Baby Snemand (Lille Snemand) with oversized cute eyes & blue pom-pom beanie!
 */
export function createBabyYetiRig(): {
  group: THREE.Group;
  body: THREE.Group;
  beanie: THREE.Mesh;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
} {
  const group = new THREE.Group();
  const body = new THREE.Group();

  const torsoHead = buildVoxelMesh([
    // Chubby little fluffy torso
    { x: 0, y: 0.55, z: 0, w: 0.72, h: 0.66, d: 0.54, color: 0xc5d2df },
    { x: 0, y: 0.58, z: -0.28, w: 0.5, h: 0.42, d: 0.12, color: 0xeaf2fa },
    // Tiny cute feet
    { x: -0.2, y: 0.14, z: -0.06, w: 0.26, h: 0.26, d: 0.38, color: 0x8b9bad },
    { x: 0.2, y: 0.14, z: -0.06, w: 0.26, h: 0.26, d: 0.38, color: 0x8b9bad },
    // Big round baby head
    { x: 0, y: 1.12, z: -0.02, w: 0.7, h: 0.58, d: 0.62, color: 0xdbe6f2 },
    // Big innocent dark eyes with bright white sparkle!
    { x: -0.16, y: 1.16, z: -0.34, w: 0.15, h: 0.16, d: 0.08, color: 0x0f172a },
    { x: 0.16, y: 1.16, z: -0.34, w: 0.15, h: 0.16, d: 0.08, color: 0x0f172a },
    { x: -0.19, y: 1.2, z: -0.38, w: 0.06, h: 0.06, d: 0.04, color: 0xffffff },
    { x: 0.13, y: 1.2, z: -0.38, w: 0.06, h: 0.06, d: 0.04, color: 0xffffff },
    // Rosy cheeks + tiny smile
    { x: -0.26, y: 1.04, z: -0.33, w: 0.12, h: 0.08, d: 0.05, color: 0xfca5a5 },
    { x: 0.26, y: 1.04, z: -0.33, w: 0.12, h: 0.08, d: 0.05, color: 0xfca5a5 },
    { x: 0, y: 1.0, z: -0.33, w: 0.18, h: 0.07, d: 0.05, color: 0x475569 },
  ]);

  // Little blue knitted beanie + white pom-pom (can tilt crooked when bonked!)
  const beanie = buildVoxelMesh([
    { x: 0, y: 0.14, z: 0, w: 0.74, h: 0.26, d: 0.66, color: 0x2563eb },
    { x: 0, y: 0.34, z: 0, w: 0.24, h: 0.22, d: 0.24, color: 0xf8fafc },
  ]);
  beanie.position.set(0, 1.38, -0.02);

  const leftArm = buildVoxelMesh([
    { x: -0.16, y: -0.14, z: 0, w: 0.24, h: 0.44, d: 0.24, color: 0xb5c3d1 },
    { x: -0.16, y: -0.34, z: 0, w: 0.26, h: 0.16, d: 0.26, color: 0xef4444 }, // tiny red mitten
  ]);
  leftArm.position.set(-0.38, 0.74, 0);

  const rightArm = buildVoxelMesh([
    { x: 0.16, y: -0.14, z: 0, w: 0.24, h: 0.44, d: 0.24, color: 0xb5c3d1 },
    { x: 0.16, y: -0.34, z: 0, w: 0.26, h: 0.16, d: 0.26, color: 0xef4444 },
  ]);
  rightArm.position.set(0.38, 0.74, 0);

  body.add(torsoHead, beanie, leftArm, rightArm);
  group.add(body);
  return { group, body, beanie, leftArm, rightArm };
}

/**
 * Snowy wooden ranch fence segment framing Dad Snemand's cozy front yard.
 */
export function createYardFenceMesh(posts = 4): THREE.Group {
  const group = new THREE.Group();
  const boxes: VoxelBox[] = [];
  const spacing = 1.6;
  const totalW = (posts - 1) * spacing;
  const startX = -totalW * 0.5;

  for (let i = 0; i < posts; i++) {
    const px = startX + i * spacing;
    boxes.push(
      { x: px, y: 0.55, z: 0, w: 0.24, h: 1.1, d: 0.24, color: 0x6b4423 },
      { x: px, y: 1.14, z: 0, w: 0.28, h: 0.12, d: 0.28, color: 0xf4f9ff }
    );
  }
  boxes.push(
    { x: 0, y: 0.42, z: 0, w: totalW + 0.2, h: 0.16, d: 0.14, color: 0x7c502b },
    { x: 0, y: 0.84, z: 0, w: totalW + 0.2, h: 0.16, d: 0.14, color: 0x7c502b },
    { x: 0, y: 0.94, z: 0, w: totalW + 0.12, h: 0.08, d: 0.14, color: 0xf8fbff }
  );

  group.add(buildVoxelMesh(boxes));
  return group;
}

/**
 * Adorable tiny voxel mini-snowman built by Lille Snemand (with carrot nose & twig arms!).
 */
export function createMiniSnowmanMesh(): THREE.Group {
  const group = new THREE.Group();
  const mesh = buildVoxelMesh([
    { x: 0, y: 0.28, z: 0, w: 0.62, h: 0.56, d: 0.62, color: 0xf1f7ff },
    { x: 0, y: 0.72, z: 0, w: 0.46, h: 0.42, d: 0.46, color: 0xf8fbff },
    { x: 0, y: 1.08, z: 0, w: 0.34, h: 0.32, d: 0.34, color: 0xffffff },
    // Coal eyes & buttons
    { x: -0.08, y: 1.13, z: -0.18, w: 0.06, h: 0.06, d: 0.05, color: 0x1e293b },
    { x: 0.08, y: 1.13, z: -0.18, w: 0.06, h: 0.06, d: 0.05, color: 0x1e293b },
    { x: 0, y: 0.78, z: -0.24, w: 0.06, h: 0.06, d: 0.04, color: 0x1e293b },
    { x: 0, y: 0.64, z: -0.24, w: 0.06, h: 0.06, d: 0.04, color: 0x1e293b },
    // Bright orange voxel carrot nose
    { x: 0, y: 1.05, z: -0.26, w: 0.08, h: 0.08, d: 0.22, color: 0xf97316 },
    // Tiny twig arms
    { x: -0.36, y: 0.78, z: 0, w: 0.34, h: 0.06, d: 0.06, color: 0x6b4423 },
    { x: 0.36, y: 0.78, z: 0, w: 0.34, h: 0.06, d: 0.06, color: 0x6b4423 },
    // Cute green scarf
    { x: 0, y: 0.91, z: 0, w: 0.42, h: 0.09, d: 0.42, color: 0x16a34a },
  ]);
  group.add(mesh);
  return group;
}

/**
 * Chunky red Danish enamel cocoa mug with rising voxel steam puffs!
 */
export function createCocoaMugMesh(): { group: THREE.Group; steamPuffs: THREE.Mesh[] } {
  const group = new THREE.Group();
  const mug = buildVoxelMesh(
    [
      { x: 0, y: 0, z: 0, w: 0.34, h: 0.36, d: 0.34, color: 0xdc2626 },
      { x: 0, y: 0.16, z: 0, w: 0.28, h: 0.08, d: 0.28, color: 0x451a03 }, // warm cocoa
      { x: 0.2, y: 0, z: 0, w: 0.12, h: 0.22, d: 0.08, color: 0xf8fafc }, // handle
      { x: 0, y: 0.18, z: 0, w: 0.36, h: 0.05, d: 0.36, color: 0xf8fafc }, // white enamel rim
    ],
    false
  );
  group.add(mug);

  const steamPuffs: THREE.Mesh[] = [];
  for (let i = 0; i < 2; i++) {
    const puff = buildVoxelMesh(
      [{ x: 0, y: 0, z: 0, w: 0.14, h: 0.14, d: 0.14, color: 0xffffff }],
      false
    );
    puff.position.set(0, 0.3 + i * 0.22, 0);
    group.add(puff);
    steamPuffs.push(puff);
  }
  return { group, steamPuffs };
}

/**
 * Cozy wooden lantern post glowing warm amber outside the cabin.
 */
export function createLanternPostMesh(): THREE.Group {
  const group = new THREE.Group();
  const mesh = buildVoxelMesh([
    { x: 0, y: 1.05, z: 0, w: 0.22, h: 2.1, d: 0.22, color: 0x5c3a1e },
    { x: 0.26, y: 1.98, z: 0, w: 0.62, h: 0.16, d: 0.18, color: 0x5c3a1e },
    { x: 0.48, y: 1.78, z: 0, w: 0.34, h: 0.1, d: 0.34, color: 0x334155 },
    { x: 0.48, y: 1.56, z: 0, w: 0.26, h: 0.32, d: 0.26, color: 0xfde047 },
    { x: 0.48, y: 1.38, z: 0, w: 0.32, h: 0.08, d: 0.32, color: 0x334155 },
  ]);
  group.add(mesh);
  return group;
}

/**
 * Crisp white voxel mail envelope with red seal (scatters when mailbox is smashed!).
 */
export function createLetterEnvelopeMesh(): THREE.Mesh {
  return buildVoxelMesh(
    [
      { x: 0, y: 0, z: 0, w: 0.44, h: 0.06, d: 0.3, color: 0xf8fafc },
      { x: 0, y: 0.035, z: 0, w: 0.1, h: 0.03, d: 0.1, color: 0xdc2626 },
    ],
    false
  );
}
