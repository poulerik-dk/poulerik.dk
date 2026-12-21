import * as THREE from 'three';

export const SLOPE_ANGLE_RAD = (15 * Math.PI) / 180;
export const SLOPE_TAN = Math.tan(SLOPE_ANGLE_RAD);
export const REBASE_THRESHOLD_Z = -800;

interface TrackPair {
  mesh: THREE.Mesh;
  positions: Float32Array;
  maxPoints: number;
  count: number;
  lastX: number;
  lastZ: number;
  hasLast: boolean;
}

/**
 * Deterministic downhill terrain heightfield + recycling faceted snow tiles
 * + ring-buffer ski-track ribbon trails & Yeti footprint markers.
 */
export class Terrain {
  public readonly group = new THREE.Group();
  public worldZOffset = 0;

  private readonly tileWidth = 220;
  private readonly tileLength = 120;
  private readonly segX = 44;
  private readonly segZ = 24;
  private readonly tiles: { mesh: THREE.Mesh; baseZ: number }[] = [];
  private readonly snowMaterial: THREE.MeshLambertMaterial;

  // Dynamic carved ski tracks (left & right skis)
  private leftTrack: TrackPair;
  private rightTrack: TrackPair;

  // Yeti stomp footprint pool
  private footprintMesh: THREE.InstancedMesh;
  private readonly maxFootprints = 90;
  private footprintCursor = 0;
  private readonly footprintPositions: { x: number; y: number; z: number; rotY: number; active: boolean }[] = [];
  private readonly dummy = new THREE.Object3D();

  // Yellow snow decals (SkiFree dog easter egg!)
  private yellowSnowMesh: THREE.InstancedMesh;
  private readonly maxYellowSnow = 12;
  private yellowSnowCursor = 0;
  private readonly yellowSnowData: { x: number; y: number; z: number; active: boolean }[] = [];

  constructor() {
    this.snowMaterial = new THREE.MeshLambertMaterial({
      vertexColors: true,
      flatShading: true,
    });

    // 4 leapfrogging terrain tiles covering +60m behind to -420m ahead
    for (let i = 0; i < 4; i++) {
      const geo = new THREE.PlaneGeometry(this.tileWidth, this.tileLength, this.segX, this.segZ);
      geo.rotateX(-Math.PI / 2);
      const vCount = geo.attributes.position.count;
      geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(vCount * 3), 3));
      const mesh = new THREE.Mesh(geo, this.snowMaterial);
      mesh.receiveShadow = true;
      const baseZ = 40 - i * this.tileLength;
      this.tiles.push({ mesh, baseZ });
      this.group.add(mesh);
      this.rebuildTileGeometry(mesh, baseZ, 0);
    }

    // Ski carving ribbons
    this.leftTrack = this.createTrackRibbon(220, 0x9ec5e8);
    this.rightTrack = this.createTrackRibbon(220, 0x9ec5e8);
    this.group.add(this.leftTrack.mesh, this.rightTrack.mesh);

    // Yeti stomp marks
    const fpGeo = new THREE.BoxGeometry(0.92, 0.08, 1.35);
    const fpMat = new THREE.MeshLambertMaterial({ color: 0x89a8c7 });
    this.footprintMesh = new THREE.InstancedMesh(fpGeo, fpMat, this.maxFootprints);
    this.footprintMesh.frustumCulled = false;
    for (let i = 0; i < this.maxFootprints; i++) {
      this.footprintPositions.push({ x: 0, y: -9999, z: 0, rotY: 0, active: false });
      this.dummy.position.set(0, -9999, 0);
      this.dummy.scale.set(0, 0, 0);
      this.dummy.updateMatrix();
      this.footprintMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.group.add(this.footprintMesh);

    // Yellow snow splatters (when colliding with dogs!)
    const ysGeo = new THREE.BoxGeometry(1.4, 0.07, 1.4);
    const ysMat = new THREE.MeshLambertMaterial({ color: 0xf4d03f });
    this.yellowSnowMesh = new THREE.InstancedMesh(ysGeo, ysMat, this.maxYellowSnow);
    this.yellowSnowMesh.frustumCulled = false;
    for (let i = 0; i < this.maxYellowSnow; i++) {
      this.yellowSnowData.push({ x: 0, y: -9999, z: 0, active: false });
      this.dummy.position.set(0, -9999, 0);
      this.dummy.scale.set(0, 0, 0);
      this.dummy.updateMatrix();
      this.yellowSnowMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.group.add(this.yellowSnowMesh);
  }

  private createTrackRibbon(maxPoints: number, hexColor: number): TrackPair {
    const positions = new Float32Array(maxPoints * 2 * 3);
    const indices: number[] = [];
    for (let i = 0; i < maxPoints - 1; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.setDrawRange(0, 0);

    const mat = new THREE.MeshBasicMaterial({
      color: hexColor,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    return {
      mesh,
      positions,
      maxPoints,
      count: 0,
      lastX: 0,
      lastZ: 0,
      hasLast: false,
    };
  }

  /**
   * Subtle deterministic alpine undulation so the slope feels organic yet crisp.
   */
  public getNoiseHeight(x: number, worldZ: number): number {
    return (
      Math.sin(x * 0.042 + worldZ * 0.018) * 0.58 +
      Math.cos(x * 0.095 - worldZ * 0.055) * 0.24 +
      Math.sin(worldZ * 0.025) * 0.35
    );
  }

  /**
   * Local Y elevation of the snow surface at (x, localZ).
   * Downhill is -Z, so Y descends as localZ becomes more negative.
   */
  public getHeightAt(x: number, localZ: number): number {
    const worldZ = localZ - this.worldZOffset;
    return localZ * SLOPE_TAN + this.getNoiseHeight(x, worldZ);
  }

  /**
   * Approximate terrain normal for aligning skier, ramps, and footprints.
   */
  public getSlopeNormalAt(x: number, localZ: number, out = new THREE.Vector3()): THREE.Vector3 {
    const eps = 0.6;
    const hL = this.getHeightAt(x - eps, localZ);
    const hR = this.getHeightAt(x + eps, localZ);
    const hF = this.getHeightAt(x, localZ - eps);
    const hB = this.getHeightAt(x, localZ + eps);
    out.set(hL - hR, 2 * eps, hF - hB).normalize();
    return out;
  }

  public getDistanceMeters(localZ: number): number {
    return Math.max(0, -(localZ - this.worldZOffset));
  }

  private rebuildTileGeometry(mesh: THREE.Mesh, tileCenterZ: number, centerX: number): void {
    const geo = mesh.geometry as THREE.PlaneGeometry;
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const col = geo.attributes.color as THREE.BufferAttribute;

    const snappedX = Math.round(centerX / 10) * 10;
    mesh.position.set(snappedX, 0, tileCenterZ);

    for (let i = 0; i < pos.count; i++) {
      const lx = pos.getX(i);
      const lz = pos.getZ(i);
      const wx = snappedX + lx;
      const wz = tileCenterZ + lz;
      const wy = this.getHeightAt(wx, wz);
      pos.setY(i, wy);

      // Subtle cool-white / crisp-blue voxel-tile facet shading
      const worldZ = wz - this.worldZOffset;
      const cell =
        ((Math.floor(wx * 0.2) + Math.floor(worldZ * 0.2)) & 1) === 0 ? 0.0 : -0.022;
      const undul = this.getNoiseHeight(wx, worldZ) * 0.025;
      const r = Math.min(1, 0.93 + cell + undul);
      const g = Math.min(1, 0.96 + cell + undul * 0.8);
      const b = Math.min(1, 0.995 + cell * 0.4);
      col.setXYZ(i, r, g, b);
    }

    pos.needsUpdate = true;
    col.needsUpdate = true;
    geo.computeVertexNormals();
  }

  public update(playerX: number, playerZ: number): void {
    // Leapfrog tiles that fall behind the player (+70m behind)
    for (const tile of this.tiles) {
      const dx = Math.abs(tile.mesh.position.x - playerX);
      if (tile.baseZ > playerZ + this.tileLength * 0.85) {
        let minZ = tile.baseZ;
        for (const other of this.tiles) {
          if (other.baseZ < minZ) minZ = other.baseZ;
        }
        tile.baseZ = minZ - this.tileLength;
        this.rebuildTileGeometry(tile.mesh, tile.baseZ, playerX);
      } else if (dx > 45) {
        this.rebuildTileGeometry(tile.mesh, tile.baseZ, playerX);
      }
    }
  }

  public addSkiTrackPoint(
    x: number,
    localZ: number,
    carveAngle: number,
    grounded: boolean
  ): void {
    if (!grounded) {
      this.leftTrack.hasLast = false;
      this.rightTrack.hasLast = false;
      return;
    }

    const perpX = Math.cos(carveAngle);
    const perpZ = Math.sin(carveAngle);
    const halfStance = 0.24;

    this.pushRibbonPoint(
      this.leftTrack,
      x - perpX * halfStance,
      localZ - perpZ * halfStance,
      perpX,
      perpZ,
      0.11
    );
    this.pushRibbonPoint(
      this.rightTrack,
      x + perpX * halfStance,
      localZ + perpZ * halfStance,
      perpX,
      perpZ,
      0.11
    );
  }

  private pushRibbonPoint(
    track: TrackPair,
    x: number,
    z: number,
    perpX: number,
    perpZ: number,
    halfWidth: number
  ): void {
    if (track.hasLast) {
      const distSq = (x - track.lastX) ** 2 + (z - track.lastZ) ** 2;
      if (distSq < 0.35) return;
    }

    const y = this.getHeightAt(x, z) + 0.055;
    const arr = track.positions;

    // If buffer full, shift left by 1 point (2 vertices = 6 floats)
    if (track.count >= track.maxPoints) {
      arr.copyWithin(0, 6);
      track.count = track.maxPoints - 1;
    }

    // If restarting after a jump, insert a degenerate collapse segment so ribbons don't bridge mid-air
    if (!track.hasLast && track.count > 0 && track.count < track.maxPoints - 1) {
      const prevOff = (track.count - 1) * 6;
      const degOff = track.count * 6;
      arr[degOff] = arr[prevOff];
      arr[degOff + 1] = arr[prevOff + 1] - 0.5;
      arr[degOff + 2] = arr[prevOff + 2];
      arr[degOff + 3] = x;
      arr[degOff + 4] = y - 0.5;
      arr[degOff + 5] = z;
      track.count++;
    }

    const off = track.count * 6;
    arr[off] = x - perpX * halfWidth;
    arr[off + 1] = y;
    arr[off + 2] = z - perpZ * halfWidth;
    arr[off + 3] = x + perpX * halfWidth;
    arr[off + 4] = y;
    arr[off + 5] = z + perpZ * halfWidth;

    track.count++;
    track.lastX = x;
    track.lastZ = z;
    track.hasLast = true;

    const geo = track.mesh.geometry;
    (geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    geo.setDrawRange(0, Math.max(0, (track.count - 1) * 6));
  }

  public addYetiFootprint(x: number, localZ: number, rotY: number): void {
    const idx = this.footprintCursor;
    this.footprintCursor = (this.footprintCursor + 1) % this.maxFootprints;
    const y = this.getHeightAt(x, localZ) + 0.04;
    this.footprintPositions[idx] = { x, y, z: localZ, rotY, active: true };
    this.dummy.position.set(x, y, localZ);
    this.dummy.rotation.set(SLOPE_ANGLE_RAD, rotY, 0);
    this.dummy.scale.set(1, 1, 1);
    this.dummy.updateMatrix();
    this.footprintMesh.setMatrixAt(idx, this.dummy.matrix);
    this.footprintMesh.instanceMatrix.needsUpdate = true;
  }

  public addYellowSnow(x: number, localZ: number): void {
    const idx = this.yellowSnowCursor;
    this.yellowSnowCursor = (this.yellowSnowCursor + 1) % this.maxYellowSnow;
    const y = this.getHeightAt(x, localZ) + 0.045;
    this.yellowSnowData[idx] = { x, y, z: localZ, active: true };
    this.dummy.position.set(x, y, localZ);
    this.dummy.rotation.set(SLOPE_ANGLE_RAD, Math.random() * Math.PI, 0);
    this.dummy.scale.set(1 + Math.random() * 0.4, 1, 1 + Math.random() * 0.4);
    this.dummy.updateMatrix();
    this.yellowSnowMesh.setMatrixAt(idx, this.dummy.matrix);
    this.yellowSnowMesh.instanceMatrix.needsUpdate = true;
  }

  /**
   * Invisible origin rebase: shifts all terrain geometry, tracks, and marks by +deltaZ and +deltaY.
   */
  public rebase(deltaZ: number): number {
    const deltaY = deltaZ * SLOPE_TAN;
    this.worldZOffset += deltaZ;

    for (const tile of this.tiles) {
      tile.baseZ += deltaZ;
      tile.mesh.position.z += deltaZ;
      const pos = tile.mesh.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        pos.setY(i, pos.getY(i) + deltaY);
      }
      pos.needsUpdate = true;
    }

    for (const track of [this.leftTrack, this.rightTrack]) {
      const arr = track.positions;
      for (let i = 0; i < track.count * 2; i++) {
        arr[i * 3 + 1] += deltaY;
        arr[i * 3 + 2] += deltaZ;
      }
      track.lastZ += deltaZ;
      (track.mesh.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }

    for (let i = 0; i < this.maxFootprints; i++) {
      const fp = this.footprintPositions[i];
      if (!fp.active) continue;
      fp.y += deltaY;
      fp.z += deltaZ;
      this.dummy.position.set(fp.x, fp.y, fp.z);
      this.dummy.rotation.set(SLOPE_ANGLE_RAD, fp.rotY, 0);
      this.dummy.scale.set(1, 1, 1);
      this.dummy.updateMatrix();
      this.footprintMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.footprintMesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < this.maxYellowSnow; i++) {
      const ys = this.yellowSnowData[i];
      if (!ys.active) continue;
      ys.y += deltaY;
      ys.z += deltaZ;
      this.dummy.position.set(ys.x, ys.y, ys.z);
      this.dummy.rotation.set(SLOPE_ANGLE_RAD, 0, 0);
      this.dummy.scale.set(1, 1, 1);
      this.dummy.updateMatrix();
      this.yellowSnowMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.yellowSnowMesh.instanceMatrix.needsUpdate = true;

    return deltaY;
  }

  public reset(): void {
    this.worldZOffset = 0;
    for (let i = 0; i < this.tiles.length; i++) {
      const tile = this.tiles[i];
      tile.baseZ = 40 - i * this.tileLength;
      this.rebuildTileGeometry(tile.mesh, tile.baseZ, 0);
    }
    for (const track of [this.leftTrack, this.rightTrack]) {
      track.count = 0;
      track.hasLast = false;
      track.mesh.geometry.setDrawRange(0, 0);
    }
    for (let i = 0; i < this.maxFootprints; i++) {
      this.footprintPositions[i].active = false;
      this.dummy.position.set(0, -9999, 0);
      this.dummy.scale.set(0, 0, 0);
      this.dummy.updateMatrix();
      this.footprintMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.footprintMesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < this.maxYellowSnow; i++) {
      this.yellowSnowData[i].active = false;
      this.dummy.position.set(0, -9999, 0);
      this.dummy.scale.set(0, 0, 0);
      this.dummy.updateMatrix();
      this.yellowSnowMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.yellowSnowMesh.instanceMatrix.needsUpdate = true;
  }
}
