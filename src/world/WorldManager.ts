import * as THREE from 'three';
import { getSharedVoxelMaterial } from '../engine/VoxelBuilder';
import { GameMode, ObstacleInstance, ObstacleKind, SlalomGate } from '../types';
import { SLOPE_ANGLE_RAD, Terrain } from './Terrain';
import {
  createLiftChairMesh,
  createVoxelDog,
  createVoxelGeometrySet,
  createVoxelRival,
  createYetiCabinMesh,
  VoxelGeometrySet,
} from './VoxelAssets';

interface PoolEntry {
  mesh: THREE.InstancedMesh;
  capacity: number;
  freeIndices: number[];
}

interface WanderingDog {
  group: THREE.Group;
  tail: THREE.Mesh;
  x: number;
  z: number;
  vx: number;
  active: boolean;
  hitCooldown: number;
  phase: number;
}

interface RivalNpc {
  group: THREE.Group;
  x: number;
  z: number;
  vx: number;
  vz: number;
  active: boolean;
  hitCooldown: number;
  screamCooldown: number;
  isSnowboarder: boolean;
  paletteIndex: number;
}

interface SprayParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  color: number;
}

const SLALOM_TOTAL_GATES = 18;
const SLALOM_GATE_SPACING = 62; // ~1116m slalom course

export class WorldManager {
  public readonly group = new THREE.Group();
  public obstacles: ObstacleInstance[] = [];
  public slalomGates: SlalomGate[] = [];

  private readonly geometries: VoxelGeometrySet;
  private readonly pools: Record<ObstacleKind, PoolEntry>;
  private readonly flagRedMesh: THREE.InstancedMesh;
  private readonly flagBlueMesh: THREE.InstancedMesh;
  private readonly liftPylonMesh: THREE.InstancedMesh;
  private readonly flameMesh: THREE.InstancedMesh;
  private readonly liftChairs: { mesh: THREE.Group; localZ: number; side: number }[] = [];

  // Dynamic voxel NPCs & Yeti's 1,940m roadside cabin
  public readonly dogs: WanderingDog[] = [];
  public readonly rivals: RivalNpc[] = [];
  private readonly roadsideCabin: { group: THREE.Group; smokePuffs: THREE.Mesh[] };
  private cabinPlacedForRun = false;
  private cabinLocalZ = 999;
  private cabinX = -14;

  // Falling alpine snow (GPU points box wrapping around camera)
  private readonly snowPoints: THREE.Points;
  private readonly snowPositions: Float32Array;
  private readonly snowCount = 520;

  // Pooled burst particles (carving spray, crashes, ramp sparkles, Yeti stomps)
  private readonly burstMesh: THREE.InstancedMesh;
  private readonly maxBurst = 160;
  private readonly burstParticles: SprayParticle[] = [];

  // Course spawn cursors
  private nextObstacleId = 1;
  private nextStripZ = -26;
  private nextLiftPylonZ = -30;
  private liftLineX = 18;
  private liftPylonPositions: { x: number; y: number; z: number }[] = [];
  private readonly maxLiftPylons = 18;

  private mode: GameMode = 'freestyle';
  private slalomNextGateIndex = 1;
  private slalomNextGateZ = -58;
  private slalomLastGateX = 0;

  private readonly dummy = new THREE.Object3D();
  private readonly colorTmp = new THREE.Color();

  constructor(private readonly terrain: Terrain) {
    this.geometries = createVoxelGeometrySet();
    const mat = getSharedVoxelMaterial();

    const makePool = (geo: THREE.BufferGeometry, capacity: number, castShadow = true): PoolEntry => {
      const mesh = new THREE.InstancedMesh(geo, mat, capacity);
      mesh.castShadow = castShadow;
      mesh.receiveShadow = false;
      mesh.frustumCulled = false;
      const freeIndices: number[] = [];
      for (let i = capacity - 1; i >= 0; i--) {
        freeIndices.push(i);
        this.hideMatrix(mesh, i);
      }
      mesh.instanceMatrix.needsUpdate = true;
      this.group.add(mesh);
      return { mesh, capacity, freeIndices };
    };

    this.pools = {
      tree_small: makePool(this.geometries.treeSmall, 150),
      tree_tall: makePool(this.geometries.treeTall, 110),
      tree_snow: makePool(this.geometries.treeSnow, 120),
      tree_dead: makePool(this.geometries.treeDead, 48),
      rock: makePool(this.geometries.rock, 65),
      stump: makePool(this.geometries.stump, 50),
      ramp: makePool(this.geometries.ramp, 34, false),
      mogul: makePool(this.geometries.mogul, 60, false),
    };

    // Slalom flags (red & blue pairs)
    this.flagRedMesh = new THREE.InstancedMesh(this.geometries.flagRed, mat, 40);
    this.flagBlueMesh = new THREE.InstancedMesh(this.geometries.flagBlue, mat, 40);
    this.flagRedMesh.frustumCulled = false;
    this.flagBlueMesh.frustumCulled = false;
    for (let i = 0; i < 40; i++) {
      this.hideMatrix(this.flagRedMesh, i);
      this.hideMatrix(this.flagBlueMesh, i);
    }
    this.group.add(this.flagRedMesh, this.flagBlueMesh);

    // Overhead ski lift pylons + moving chairs
    this.liftPylonMesh = new THREE.InstancedMesh(this.geometries.liftPylon, mat, this.maxLiftPylons);
    this.liftPylonMesh.frustumCulled = false;
    for (let i = 0; i < this.maxLiftPylons; i++) {
      this.hideMatrix(this.liftPylonMesh, i);
    }
    this.group.add(this.liftPylonMesh);

    for (let i = 0; i < 8; i++) {
      const chair = createLiftChairMesh();
      this.group.add(chair);
      this.liftChairs.push({ mesh: chair, localZ: -i * 34, side: i % 2 === 0 ? -2.15 : 2.15 });
    }

    // Burning tree flames (SkiFree freestyle easter egg!)
    this.flameMesh = new THREE.InstancedMesh(this.geometries.flame, mat, 16);
    this.flameMesh.frustumCulled = false;
    for (let i = 0; i < 16; i++) {
      this.hideMatrix(this.flameMesh, i);
    }
    this.group.add(this.flameMesh);

    // Wandering dogs (3 pooled)
    for (let i = 0; i < 3; i++) {
      const { group, tail } = createVoxelDog();
      group.visible = false;
      this.group.add(group);
      this.dogs.push({
        group,
        tail,
        x: 0,
        z: 999,
        vx: 4,
        active: false,
        hitCooldown: 0,
        phase: i * 2.1,
      });
    }

    // Rival / prey skiers & snowboarders (12 pooled with varied retro palettes)
    for (let i = 0; i < 12; i++) {
      const isSnowboarder = i % 3 === 0;
      const group = createVoxelRival(isSnowboarder, i);
      group.visible = false;
      this.group.add(group);
      this.rivals.push({
        group,
        x: 0,
        z: 999,
        vx: 0,
        vz: -14,
        active: false,
        hitCooldown: 0,
        screamCooldown: 0,
        isSnowboarder,
        paletteIndex: i,
      });
    }

    // Scenic roadside Yeti Snow Cabin (placed at ~1,940m right before the 2,000m ambush!)
    this.roadsideCabin = createYetiCabinMesh();
    this.roadsideCabin.group.visible = false;
    this.group.add(this.roadsideCabin.group);

    // Falling alpine snow
    this.snowPositions = new Float32Array(this.snowCount * 3);
    for (let i = 0; i < this.snowCount; i++) {
      this.snowPositions[i * 3] = (Math.random() - 0.5) * 90;
      this.snowPositions[i * 3 + 1] = Math.random() * 34;
      this.snowPositions[i * 3 + 2] = (Math.random() - 0.5) * 90;
    }
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(this.snowPositions, 3));
    const snowMat = new THREE.PointsMaterial({
      color: 0xffffff,
      size: 0.34,
      transparent: true,
      opacity: 0.85,
      sizeAttenuation: true,
    });
    this.snowPoints = new THREE.Points(snowGeo, snowMat);
    this.snowPoints.frustumCulled = false;
    this.group.add(this.snowPoints);

    // Burst voxel particles (snow spray, fire sparks, crash bits)
    const pGeo = new THREE.BoxGeometry(0.28, 0.28, 0.28);
    const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.burstMesh = new THREE.InstancedMesh(pGeo, pMat, this.maxBurst);
    this.burstMesh.frustumCulled = false;
    for (let i = 0; i < this.maxBurst; i++) {
      this.hideMatrix(this.burstMesh, i);
      this.burstParticles.push({
        x: 0,
        y: -9999,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        size: 1,
        color: 0xffffff,
      });
    }
    this.group.add(this.burstMesh);
  }

  private hideMatrix(mesh: THREE.InstancedMesh, index: number): void {
    this.dummy.position.set(0, -9999, 0);
    this.dummy.rotation.set(0, 0, 0);
    this.dummy.scale.set(0, 0, 0);
    this.dummy.updateMatrix();
    mesh.setMatrixAt(index, this.dummy.matrix);
  }

  public getSlalomTotalGates(): number {
    return SLALOM_TOTAL_GATES;
  }

  public reset(mode: GameMode): void {
    this.mode = mode;

    // Recycle all active obstacles
    for (const obs of this.obstacles) {
      const pool = this.pools[obs.kind];
      this.hideMatrix(pool.mesh, obs.instanceIndex);
      pool.freeIndices.push(obs.instanceIndex);
    }
    this.obstacles = [];
    for (const kind of Object.keys(this.pools) as ObstacleKind[]) {
      this.pools[kind].mesh.instanceMatrix.needsUpdate = true;
    }

    // Clear slalom gates
    this.slalomGates = [];
    for (let i = 0; i < 40; i++) {
      this.hideMatrix(this.flagRedMesh, i);
      this.hideMatrix(this.flagBlueMesh, i);
    }
    this.flagRedMesh.instanceMatrix.needsUpdate = true;
    this.flagBlueMesh.instanceMatrix.needsUpdate = true;

    this.slalomNextGateIndex = 1;
    this.slalomNextGateZ = -58;
    this.slalomLastGateX = 0;

    // Clear flames
    for (let i = 0; i < 16; i++) {
      this.hideMatrix(this.flameMesh, i);
    }
    this.flameMesh.instanceMatrix.needsUpdate = true;

    // Clear NPCs
    for (const d of this.dogs) {
      d.active = false;
      d.group.visible = false;
    }
    for (const r of this.rivals) {
      r.active = false;
      r.group.visible = false;
    }

    // Clear bursts
    for (let i = 0; i < this.maxBurst; i++) {
      this.burstParticles[i].life = 0;
      this.hideMatrix(this.burstMesh, i);
    }
    this.burstMesh.instanceMatrix.needsUpdate = true;

    // Reset lift pylons
    this.liftPylonPositions = [];
    this.nextLiftPylonZ = -20;
    this.liftLineX = mode === 'slalom' ? 28 : 22;
    for (let i = 0; i < this.maxLiftPylons; i++) {
      this.hideMatrix(this.liftPylonMesh, i);
    }
    this.liftPylonMesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < this.liftChairs.length; i++) {
      this.liftChairs[i].localZ = -10 - i * 32;
    }

    this.cabinPlacedForRun = false;
    this.roadsideCabin.group.visible = false;

    this.nextStripZ = -26;
    // Pre-populate the initial visible mountain ahead of the player
    this.populateAhead(0, 0);

    // In Snemand mode, populate lively fleeing skiers right ahead on frame 1!
    if (mode === 'yeti') {
      for (let i = 0; i < 9; i++) {
        this.trySpawnRival(0, -18 - i * 14, true);
      }
    }
  }

  public emitBurst(
    x: number,
    y: number,
    z: number,
    count: number,
    color = 0xf4f9ff,
    spread = 6,
    upward = 5,
    size = 1
  ): void {
    let spawned = 0;
    for (let i = 0; i < this.maxBurst && spawned < count; i++) {
      const p = this.burstParticles[i];
      if (p.life <= 0) {
        p.x = x + (Math.random() - 0.5) * 0.6;
        p.y = y + Math.random() * 0.4;
        p.z = z + (Math.random() - 0.5) * 0.6;
        p.vx = (Math.random() - 0.5) * spread;
        p.vy = upward * (0.4 + Math.random() * 0.8);
        p.vz = (Math.random() - 0.5) * spread;
        p.maxLife = 0.35 + Math.random() * 0.45;
        p.life = p.maxLife;
        p.size = size * (0.7 + Math.random() * 0.7);
        p.color = color;
        spawned++;
      }
    }
  }

  public populateAhead(playerX: number, playerZ: number): void {
    const horizonZ = playerZ - 210;

    // 1. Spawn Slalom Gates first so obstacle spawner can keep gate corridors clear
    if (this.mode === 'slalom' || this.mode === 'tree_slalom') {
      while (this.slalomNextGateIndex <= SLALOM_TOTAL_GATES && this.slalomNextGateZ > horizonZ) {
        const side: 'left' | 'right' = this.slalomNextGateIndex % 2 === 1 ? 'left' : 'right';
        const swing = 12 + Math.random() * 9;
        const gateX =
          side === 'left'
            ? Math.max(-28, this.slalomLastGateX - swing)
            : Math.min(28, this.slalomLastGateX + swing);
        const y = this.terrain.getHeightAt(gateX, this.slalomNextGateZ);

        this.slalomGates.push({
          id: this.slalomNextGateIndex,
          index: this.slalomNextGateIndex,
          x: gateX,
          z: this.slalomNextGateZ,
          y,
          width: this.mode === 'slalom' ? 9.5 : 10.5,
          side,
          passed: false,
          missed: false,
          active: true,
        });

        this.slalomLastGateX = gateX;
        this.slalomNextGateIndex++;
        this.slalomNextGateZ -= SLALOM_GATE_SPACING;
      }
      this.syncSlalomFlagMeshes();
    }

    // 2. Spawn Ski Lift Pylons along a consistent alpine line
    while (this.nextLiftPylonZ > horizonZ) {
      const px = this.liftLineX;
      const pz = this.nextLiftPylonZ;
      const py = this.terrain.getHeightAt(px, pz);
      this.liftPylonPositions.push({ x: px, y: py, z: pz });
      if (this.liftPylonPositions.length > this.maxLiftPylons) {
        this.liftPylonPositions.shift();
      }
      this.nextLiftPylonZ -= 42;
    }
    this.syncLiftPylonMeshes();

    // 3. Spawn horizontal obstacle strips
    while (this.nextStripZ > horizonZ) {
      this.spawnStrip(playerX, this.nextStripZ);
      this.nextStripZ -= this.mode === 'slalom' ? 11 : 7.5;
    }
  }

  private spawnStrip(centerX: number, z: number): void {
    const distance = this.terrain.getDistanceMeters(z);
    // Gentle difficulty ramp as distance grows
    const densityBoost = Math.min(1.45, 1 + distance / 3600);

    let count: number;
    if (this.mode === 'slalom') {
      // Slalom keeps the racing corridor clean with scenic edge forests + occasional moguls
      count = Math.round(5 * densityBoost);
    } else if (this.mode === 'tree_slalom') {
      count = Math.round(9 * densityBoost);
    } else {
      // Freestyle: rich mix of trees, rainbow ramps, rocks, stumps & moguls
      count = Math.round(8 * densityBoost);
    }

    const halfWidth = 68;
    for (let i = 0; i < count; i++) {
      const ox = centerX + (Math.random() * 2 - 1) * halfWidth;
      const oz = z + (Math.random() - 0.5) * 6.0;

      // Keep starting runway clean
      if (distance < 32 && Math.abs(ox) < 7) continue;

      // Avoid blocking ski lift pylon base
      if (Math.abs(ox - this.liftLineX) < 3.5) continue;

      // Avoid blocking slalom gates directly
      let nearGate = false;
      for (const gate of this.slalomGates) {
        if (Math.abs(gate.z - oz) < 10 && Math.abs(gate.x - ox) < gate.width * 0.85) {
          nearGate = true;
          break;
        }
      }
      if (nearGate) continue;

      // In pure Slalom, keep center racing line free of trees/rocks (only side forest + light moguls)
      const isCenterCorridor = Math.abs(ox - this.slalomLastGateX) < 22;
      let kind: ObstacleKind;
      const r = Math.random();

      if (this.mode === 'slalom' && isCenterCorridor) {
        if (r < 0.72) continue;
        kind = r < 0.9 ? 'mogul' : 'ramp';
      } else if (this.mode === 'freestyle') {
        if (r < 0.24) kind = 'tree_small';
        else if (r < 0.42) kind = 'tree_tall';
        else if (r < 0.6) kind = 'tree_snow';
        else if (r < 0.68) kind = 'tree_dead';
        else if (r < 0.78) kind = 'rock';
        else if (r < 0.84) kind = 'stump';
        else if (r < 0.93) kind = 'ramp';
        else kind = 'mogul';
      } else {
        // Tree Slalom & Slalom border forest
        if (r < 0.28) kind = 'tree_small';
        else if (r < 0.52) kind = 'tree_tall';
        else if (r < 0.74) kind = 'tree_snow';
        else if (r < 0.82) kind = 'tree_dead';
        else if (r < 0.9) kind = 'rock';
        else if (r < 0.95) kind = 'stump';
        else kind = 'mogul';
      }

      this.spawnObstacle(kind, ox, oz);
    }

    // Occasionally spawn a wandering dog or rival NPC ahead
    if (distance > 60 && Math.random() < 0.14) {
      this.trySpawnDog(centerX, z - 25);
    }
    if (distance > 45 && this.mode !== 'slalom' && Math.random() < 0.16) {
      this.trySpawnRival(centerX, z - 40);
    }
  }

  private spawnObstacle(kind: ObstacleKind, x: number, z: number): void {
    const pool = this.pools[kind];
    if (pool.freeIndices.length === 0) return;

    const instanceIndex = pool.freeIndices.pop()!;
    const y = this.terrain.getHeightAt(x, z);
    const scale =
      kind === 'ramp' || kind === 'mogul' ? 1.0 : 0.88 + Math.random() * 0.34;
    const rotY = kind === 'ramp' ? 0 : Math.random() * Math.PI * 2;

    let radius = 1.0;
    let height = 2.0;
    switch (kind) {
      case 'tree_small':
        radius = 1.0 * scale;
        height = 3.2 * scale;
        break;
      case 'tree_tall':
        radius = 1.2 * scale;
        height = 5.4 * scale;
        break;
      case 'tree_snow':
        radius = 1.1 * scale;
        height = 4.0 * scale;
        break;
      case 'tree_dead':
        radius = 0.85 * scale;
        height = 2.9 * scale;
        break;
      case 'rock':
        radius = 1.05 * scale;
        height = 1.15 * scale;
        break;
      case 'stump':
        radius = 0.72 * scale;
        height = 0.75 * scale;
        break;
      case 'ramp':
        radius = 1.75;
        height = 1.45;
        break;
      case 'mogul':
        radius = 1.25;
        height = 0.6;
        break;
    }

    const obs: ObstacleInstance = {
      id: this.nextObstacleId++,
      kind,
      x,
      z,
      y,
      radius,
      height,
      scale,
      rotY,
      active: true,
      smashed: false,
      burning: false,
      burnTimer: 0,
      instanceIndex,
    };

    this.obstacles.push(obs);
    this.updateObstacleMatrix(obs);
    pool.mesh.instanceMatrix.needsUpdate = true;
  }

  public updateObstacleMatrix(obs: ObstacleInstance): void {
    const pool = this.pools[obs.kind];
    if (!obs.active) {
      this.hideMatrix(pool.mesh, obs.instanceIndex);
    } else if (obs.smashed) {
      // Knocked flat by the Abominable Snowman!
      this.dummy.position.set(obs.x, obs.y + 0.3, obs.z);
      this.dummy.rotation.set(Math.PI * 0.45, obs.rotY, 0.35);
      this.dummy.scale.set(obs.scale, obs.scale, obs.scale);
      this.dummy.updateMatrix();
      pool.mesh.setMatrixAt(obs.instanceIndex, this.dummy.matrix);
    } else {
      this.dummy.position.set(obs.x, obs.y - 0.12, obs.z);
      if (obs.kind === 'ramp' || obs.kind === 'mogul') {
        this.dummy.rotation.set(SLOPE_ANGLE_RAD, obs.rotY, 0);
      } else {
        this.dummy.rotation.set(0, obs.rotY, 0);
      }
      this.dummy.scale.set(obs.scale, obs.scale, obs.scale);
      this.dummy.updateMatrix();
      pool.mesh.setMatrixAt(obs.instanceIndex, this.dummy.matrix);
    }
    pool.mesh.instanceMatrix.needsUpdate = true;
  }

  public igniteTree(obs: ObstacleInstance): void {
    if (obs.burning) return;
    obs.burning = true;
    obs.burnTimer = 6.0;
    this.emitBurst(obs.x, obs.y + 2.4, obs.z, 12, 0xff8c1a, 5, 6, 1.1);
  }

  private trySpawnDog(centerX: number, z: number): void {
    for (const dog of this.dogs) {
      if (!dog.active) {
        const fromLeft = Math.random() < 0.5;
        dog.x = centerX + (fromLeft ? -26 : 26);
        dog.z = z;
        dog.vx = fromLeft ? 4.8 + Math.random() * 2.5 : -(4.8 + Math.random() * 2.5);
        dog.active = true;
        dog.hitCooldown = 0;
        dog.group.position.set(dog.x, this.terrain.getHeightAt(dog.x, dog.z), dog.z);
        dog.group.visible = true;
        dog.group.rotation.y = dog.vx > 0 ? 0 : Math.PI;
        return;
      }
    }
  }

  private trySpawnRival(centerX: number, z: number, yetiHunt = false): void {
    for (const rival of this.rivals) {
      if (!rival.active) {
        const spread = yetiHunt ? 32 : 28;
        rival.x = Math.max(-52, Math.min(52, centerX + (Math.random() * 2 - 1) * spread));
        rival.z = z;
        rival.vx = (Math.random() - 0.5) * (yetiHunt ? 10 : 8);
        rival.vz = yetiHunt ? -(17 + Math.random() * 6.5) : -(11 + Math.random() * 6);
        rival.active = true;
        rival.hitCooldown = 0;
        rival.group.position.set(rival.x, this.terrain.getHeightAt(rival.x, rival.z), rival.z);
        rival.group.visible = true;
        return;
      }
    }
  }

  private syncSlalomFlagMeshes(): void {
    let redIdx = 0;
    let blueIdx = 0;
    for (const gate of this.slalomGates) {
      if (!gate.active) continue;
      const halfW = gate.width * 0.5;
      const leftY = this.terrain.getHeightAt(gate.x - halfW, gate.z);
      const rightY = this.terrain.getHeightAt(gate.x + halfW, gate.z);
      const mesh = gate.side === 'left' ? this.flagRedMesh : this.flagBlueMesh;

      if (gate.side === 'left' && redIdx + 1 < 40) {
        this.dummy.position.set(gate.x - halfW, leftY, gate.z);
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.scale.set(1, 1, 1);
        this.dummy.updateMatrix();
        mesh.setMatrixAt(redIdx++, this.dummy.matrix);

        this.dummy.position.set(gate.x + halfW, rightY, gate.z);
        this.dummy.rotation.set(0, Math.PI, 0);
        this.dummy.updateMatrix();
        mesh.setMatrixAt(redIdx++, this.dummy.matrix);
      } else if (gate.side === 'right' && blueIdx + 1 < 40) {
        this.dummy.position.set(gate.x - halfW, leftY, gate.z);
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.scale.set(1, 1, 1);
        this.dummy.updateMatrix();
        mesh.setMatrixAt(blueIdx++, this.dummy.matrix);

        this.dummy.position.set(gate.x + halfW, rightY, gate.z);
        this.dummy.rotation.set(0, Math.PI, 0);
        this.dummy.updateMatrix();
        mesh.setMatrixAt(blueIdx++, this.dummy.matrix);
      }
    }

    for (let i = redIdx; i < 40; i++) this.hideMatrix(this.flagRedMesh, i);
    for (let i = blueIdx; i < 40; i++) this.hideMatrix(this.flagBlueMesh, i);
    this.flagRedMesh.instanceMatrix.needsUpdate = true;
    this.flagBlueMesh.instanceMatrix.needsUpdate = true;
  }

  private syncLiftPylonMeshes(): void {
    for (let i = 0; i < this.maxLiftPylons; i++) {
      const p = this.liftPylonPositions[i];
      if (!p) {
        this.hideMatrix(this.liftPylonMesh, i);
      } else {
        this.dummy.position.set(p.x, p.y - 0.2, p.z);
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.scale.set(1, 1, 1);
        this.dummy.updateMatrix();
        this.liftPylonMesh.setMatrixAt(i, this.dummy.matrix);
      }
    }
    this.liftPylonMesh.instanceMatrix.needsUpdate = true;
  }

  public update(
    dt: number,
    playerX: number,
    playerY: number,
    playerZ: number,
    time: number,
    onSkierScream?: (pan: number) => void,
    pauseNpcs = false
  ): void {
    // Recycle obstacles behind camera (+35m uphill)
    let dirtyPools = new Set<ObstacleKind>();
    const kept: ObstacleInstance[] = [];
    let flameIdx = 0;

    for (const obs of this.obstacles) {
      if (obs.z > playerZ + 38) {
        const pool = this.pools[obs.kind];
        this.hideMatrix(pool.mesh, obs.instanceIndex);
        pool.freeIndices.push(obs.instanceIndex);
        dirtyPools.add(obs.kind);
      } else {
        if (obs.burning && flameIdx < 16) {
          obs.burnTimer -= dt;
          const flicker = 0.88 + Math.sin(time * 24 + obs.id) * 0.18;
          this.dummy.position.set(obs.x, obs.y + 0.4, obs.z);
          this.dummy.rotation.set(0, time * 5 + obs.id, 0);
          this.dummy.scale.set(flicker, flicker * 1.15, flicker);
          this.dummy.updateMatrix();
          this.flameMesh.setMatrixAt(flameIdx++, this.dummy.matrix);
        }
        kept.push(obs);
      }
    }
    this.obstacles = kept;
    for (const kind of dirtyPools) {
      this.pools[kind].mesh.instanceMatrix.needsUpdate = true;
    }
    for (let i = flameIdx; i < 16; i++) this.hideMatrix(this.flameMesh, i);
    this.flameMesh.instanceMatrix.needsUpdate = true;

    // Populate ahead
    this.populateAhead(playerX, playerZ);

    // Animate moving overhead ski lift chairs
    for (const chair of this.liftChairs) {
      // Left side goes uphill (+Z), right side goes downhill (-Z)
      if (!pauseNpcs) {
        chair.localZ += (chair.side < 0 ? 5.5 : -5.5) * dt;
      }
      if (chair.localZ > playerZ + 55) chair.localZ -= 256;
      if (chair.localZ < playerZ - 210) chair.localZ += 256;
      const cx = this.liftLineX + chair.side;
      const groundY = this.terrain.getHeightAt(cx, chair.localZ);
      chair.mesh.position.set(cx, groundY + 8.5, chair.localZ);
      chair.mesh.rotation.z = Math.sin(time * 2.2 + chair.localZ * 0.1) * 0.05;
    }

    // Update wandering dogs
    if (!pauseNpcs) {
      for (const dog of this.dogs) {
        if (!dog.active) continue;
        dog.hitCooldown = Math.max(0, dog.hitCooldown - dt);
        dog.x += dog.vx * dt;
        dog.phase += dt * 14;
        const dy = this.terrain.getHeightAt(dog.x, dog.z);
        dog.group.position.set(dog.x, dy + Math.abs(Math.sin(dog.phase)) * 0.18, dog.z);
        dog.tail.rotation.z = Math.sin(dog.phase * 1.5) * 0.45;
        if (dog.z > playerZ + 32 || Math.abs(dog.x - playerX) > 75) {
          dog.active = false;
          dog.group.visible = false;
        }
      }
    }

    // Update rival / prey skiers & snowboarders (frozen in place during Snemand's feast, except close bystanders scatter aside!)
    let activeRivals = 0;
    let screamedThisFrame = false;
    for (const rival of this.rivals) {
      if (!rival.active) continue;
      if (pauseNpcs) {
        const dx = rival.x - playerX;
        const dz = rival.z - playerZ;
        const dist = Math.hypot(dx, dz);
        if (dist < 10.5) {
          const pushDir = dx >= 0 ? 1 : -1;
          rival.x = Math.max(-56, Math.min(56, rival.x + pushDir * 18 * dt));
          const ry = this.terrain.getHeightAt(rival.x, rival.z);
          const panicHop = Math.abs(Math.sin(time * 24 + rival.x)) * 0.22;
          rival.group.position.set(rival.x, ry + panicHop, rival.z);
          rival.group.rotation.set(SLOPE_ANGLE_RAD * 0.4, -pushDir * 1.15, Math.sin(time * 28) * 0.25);
        }
        activeRivals++;
        continue;
      }
      rival.hitCooldown = Math.max(0, rival.hitCooldown - dt);
      rival.screamCooldown = Math.max(0, rival.screamCooldown - dt);

      let lateralVel = rival.vx * 0.35 + Math.sin(time * 1.8 + rival.z * 0.05) * 6.5;
      let forwardVel = rival.vz;
      let panic = 0;

      if (this.mode === 'yeti') {
        // Skiers panic, wobble in terror, and scream when Den afskyelige snemand closes in!
        const dx = rival.x - playerX;
        const dz = rival.z - playerZ;
        const dist = Math.hypot(dx, dz);
        if (dist < 26 && dist > 0.1) {
          const fleeDir = dx >= 0 ? 1 : -1;
          panic = 1 - dist / 26;
          lateralVel += fleeDir * (5.5 + panic * 9.5);
          forwardVel -= panic * 4.2;

          if (dist < 20 && rival.screamCooldown <= 0 && !screamedThisFrame) {
            rival.screamCooldown = 2.8 + Math.random() * 2.4;
            screamedThisFrame = true;
            const pan = Math.max(-0.85, Math.min(0.85, dx / 18));
            onSkierScream?.(pan);
          }
        }
      }

      rival.x += lateralVel * dt;
      rival.z += forwardVel * dt;

      // Keep prey skiers inside the scenic hunt valley
      if (rival.x < -56) {
        rival.x = -56;
        rival.vx = Math.abs(rival.vx) + 4;
      } else if (rival.x > 56) {
        rival.x = 56;
        rival.vx = -Math.abs(rival.vx) - 4;
      }

      const ry = this.terrain.getHeightAt(rival.x, rival.z);
      const panicHop = panic > 0.2 ? Math.abs(Math.sin(time * 22 + rival.x)) * panic * 0.22 : 0;
      rival.group.position.set(rival.x, ry + panicHop, rival.z);
      const angle = Math.atan2(lateralVel, -forwardVel);
      const terrorWobble = panic > 0.15 ? Math.sin(time * 28 + rival.z) * panic * 0.34 : 0;
      rival.group.rotation.set(SLOPE_ANGLE_RAD * 0.4, -angle, -angle * 0.25 + terrorWobble);

      if (rival.z > playerZ + 28 || rival.z < playerZ - 210) {
        rival.active = false;
        rival.group.visible = false;
      } else {
        activeRivals++;
      }
    }

    // Keep the Snemand hunt slope richly stocked with fleeing skiers!
    if (this.mode === 'yeti') {
      while (activeRivals < 10) {
        this.trySpawnRival(playerX, playerZ - 48 - Math.random() * 115, true);
        activeRivals++;
      }
    }

    // Place the Yeti's cozy Snow Cabin right around 1,940m before the 2,000m ambush!
    const playerDist = this.terrain.getDistanceMeters(playerZ);
    if (!this.cabinPlacedForRun && this.mode !== 'yeti' && playerDist >= 1760) {
      this.cabinPlacedForRun = true;
      const distAhead = Math.max(40, 1940 - playerDist);
      this.cabinLocalZ = playerZ - distAhead;
      this.cabinX = playerX + (Math.random() < 0.5 ? -15 : 15);
      const cy = this.terrain.getHeightAt(this.cabinX, this.cabinLocalZ);
      this.roadsideCabin.group.position.set(this.cabinX, cy - 0.3, this.cabinLocalZ);
      this.roadsideCabin.group.rotation.y = this.cabinX < playerX ? 0.35 : -0.35;
      this.roadsideCabin.group.visible = true;
    }
    if (this.roadsideCabin.group.visible) {
      this.roadsideCabin.smokePuffs.forEach((puff, i) => {
        const cycle = (time * 0.7 + i * 0.33) % 1;
        puff.position.set(1.65 + Math.sin(time * 2 + i) * 0.25, 6.1 + cycle * 2.8, 0.8 + cycle * 0.4);
        puff.scale.setScalar(0.55 + cycle * 0.9);
      });
      if (this.cabinLocalZ > playerZ + 45) {
        this.roadsideCabin.group.visible = false;
      }
    }

    // Falling snow wrapped around player
    const snowPos = this.snowPositions;
    const halfBox = 44;
    for (let i = 0; i < this.snowCount; i++) {
      const idx = i * 3;
      snowPos[idx] += Math.sin(time + i) * 0.6 * dt;
      snowPos[idx + 1] -= 5.8 * dt;
      snowPos[idx + 2] += 1.5 * dt;

      // Wrap relative to player
      while (snowPos[idx] < playerX - halfBox) snowPos[idx] += halfBox * 2;
      while (snowPos[idx] > playerX + halfBox) snowPos[idx] -= halfBox * 2;
      while (snowPos[idx + 2] < playerZ - halfBox) snowPos[idx + 2] += halfBox * 2;
      while (snowPos[idx + 2] > playerZ + halfBox) snowPos[idx + 2] -= halfBox * 2;
      if (snowPos[idx + 1] < playerY - 12) snowPos[idx + 1] = playerY + 22 + Math.random() * 6;
      if (snowPos[idx + 1] > playerY + 30) snowPos[idx + 1] = playerY + 22;
    }
    (this.snowPoints.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;

    // Update burst particles
    let anyBurst = false;
    for (let i = 0; i < this.maxBurst; i++) {
      const p = this.burstParticles[i];
      if (p.life <= 0) continue;
      anyBurst = true;
      p.life -= dt;
      if (p.life <= 0) {
        this.hideMatrix(this.burstMesh, i);
        continue;
      }
      p.vy -= 18 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const s = p.size * (p.life / p.maxLife);
      this.dummy.position.set(p.x, p.y, p.z);
      this.dummy.rotation.set(p.life * 6, p.life * 4, 0);
      this.dummy.scale.set(s, s, s);
      this.dummy.updateMatrix();
      this.burstMesh.setMatrixAt(i, this.dummy.matrix);
      this.colorTmp.setHex(p.color);
      this.burstMesh.setColorAt(i, this.colorTmp);
    }
    if (anyBurst) {
      this.burstMesh.instanceMatrix.needsUpdate = true;
      if (this.burstMesh.instanceColor) this.burstMesh.instanceColor.needsUpdate = true;
    }
  }

  public rebase(deltaZ: number, deltaY: number): void {
    this.nextStripZ += deltaZ;
    this.nextLiftPylonZ += deltaZ;
    this.slalomNextGateZ += deltaZ;

    for (const obs of this.obstacles) {
      obs.z += deltaZ;
      obs.y += deltaY;
      this.updateObstacleMatrix(obs);
    }
    for (const gate of this.slalomGates) {
      gate.z += deltaZ;
      gate.y += deltaY;
    }
    this.syncSlalomFlagMeshes();

    for (const p of this.liftPylonPositions) {
      p.z += deltaZ;
      p.y += deltaY;
    }
    this.syncLiftPylonMeshes();

    if (this.roadsideCabin.group.visible) {
      this.cabinLocalZ += deltaZ;
      this.roadsideCabin.group.position.z += deltaZ;
      this.roadsideCabin.group.position.y += deltaY;
    }
    for (const chair of this.liftChairs) {
      chair.localZ += deltaZ;
    }
    for (const dog of this.dogs) {
      if (dog.active) dog.z += deltaZ;
    }
    for (const rival of this.rivals) {
      if (rival.active) rival.z += deltaZ;
    }
    for (let i = 0; i < this.snowCount; i++) {
      this.snowPositions[i * 3 + 1] += deltaY;
      this.snowPositions[i * 3 + 2] += deltaZ;
    }
    for (const p of this.burstParticles) {
      if (p.life > 0) {
        p.y += deltaY;
        p.z += deltaZ;
      }
    }
  }
}
