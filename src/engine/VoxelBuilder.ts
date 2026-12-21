import * as THREE from 'three';

export interface VoxelBox {
  x: number; // center x
  y: number; // center y
  z: number; // center z
  w: number; // width (x)
  h: number; // height (y)
  d: number; // depth (z)
  color: number; // 0xrrggbb
  shadeJitter?: number; // subtle per-voxel brightness variation
}

// Directional face shading baked into vertex colors so chunky voxels pop clearly on mobile
const FACE_SHADE = {
  top: 1.07,
  bottom: 0.74,
  front: 0.96,
  back: 0.9,
  right: 0.99,
  left: 0.87,
};

// Shared material for almost all chunky voxel geometry (minimal shader switches / draw calls)
let sharedVoxelMaterial: THREE.MeshLambertMaterial | null = null;

export function getSharedVoxelMaterial(): THREE.MeshLambertMaterial {
  if (!sharedVoxelMaterial) {
    sharedVoxelMaterial = new THREE.MeshLambertMaterial({
      vertexColors: true,
      flatShading: true,
    });
  }
  return sharedVoxelMaterial;
}

// Deterministic tiny hash for subtle tactile color variation between voxels
function hashShade(x: number, y: number, z: number): number {
  const n = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
  return (n - Math.floor(n)) * 2 - 1; // -1..1
}

/**
 * Merges a list of chunky voxel boxes into a single flat-shaded BufferGeometry
 * with baked directional face shading & vertex colors.
 */
export function buildVoxelGeometry(boxes: VoxelBox[]): THREE.BufferGeometry {
  const faceCount = boxes.length * 6;
  const positions = new Float32Array(faceCount * 4 * 3);
  const normals = new Float32Array(faceCount * 4 * 3);
  const colors = new Float32Array(faceCount * 4 * 3);
  const indices = new Uint32Array(faceCount * 6);

  const colorObj = new THREE.Color();
  let vCursor = 0;
  let iCursor = 0;

  const pushFace = (
    p0: [number, number, number],
    p1: [number, number, number],
    p2: [number, number, number],
    p3: [number, number, number],
    nx: number,
    ny: number,
    nz: number,
    r: number,
    g: number,
    b: number
  ) => {
    const baseVertex = vCursor / 3;
    const pts = [p0, p1, p2, p3];
    for (let k = 0; k < 4; k++) {
      positions[vCursor] = pts[k][0];
      positions[vCursor + 1] = pts[k][1];
      positions[vCursor + 2] = pts[k][2];

      normals[vCursor] = nx;
      normals[vCursor + 1] = ny;
      normals[vCursor + 2] = nz;

      colors[vCursor] = r;
      colors[vCursor + 1] = g;
      colors[vCursor + 2] = b;
      vCursor += 3;
    }

    indices[iCursor++] = baseVertex;
    indices[iCursor++] = baseVertex + 1;
    indices[iCursor++] = baseVertex + 2;
    indices[iCursor++] = baseVertex;
    indices[iCursor++] = baseVertex + 2;
    indices[iCursor++] = baseVertex + 3;
  };

  for (let b = 0; b < boxes.length; b++) {
    const box = boxes[b];
    const hx = box.w * 0.5;
    const hy = box.h * 0.5;
    const hz = box.d * 0.5;

    const x0 = box.x - hx;
    const x1 = box.x + hx;
    const y0 = box.y - hy;
    const y1 = box.y + hy;
    const z0 = box.z - hz;
    const z1 = box.z + hz;

    colorObj.setHex(box.color);
    const jitter = (box.shadeJitter ?? 0.03) * hashShade(box.x, box.y, box.z);

    const shaded = (factor: number): [number, number, number] => [
      Math.min(1, Math.max(0, colorObj.r * (factor + jitter))),
      Math.min(1, Math.max(0, colorObj.g * (factor + jitter))),
      Math.min(1, Math.max(0, colorObj.b * (factor + jitter))),
    ];

    // +Y (Top)
    let c = shaded(FACE_SHADE.top);
    pushFace([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], 0, 1, 0, c[0], c[1], c[2]);

    // -Y (Bottom)
    c = shaded(FACE_SHADE.bottom);
    pushFace([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], 0, -1, 0, c[0], c[1], c[2]);

    // +Z (Front / Uphill facing)
    c = shaded(FACE_SHADE.front);
    pushFace([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], 0, 0, 1, c[0], c[1], c[2]);

    // -Z (Back / Downhill facing)
    c = shaded(FACE_SHADE.back);
    pushFace([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], 0, 0, -1, c[0], c[1], c[2]);

    // +X (Right)
    c = shaded(FACE_SHADE.right);
    pushFace([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], 1, 0, 0, c[0], c[1], c[2]);

    // -X (Left)
    c = shaded(FACE_SHADE.left);
    pushFace([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], -1, 0, 0, c[0], c[1], c[2]);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Convenience helper to create a voxel Mesh using the shared mobile-friendly material.
 */
export function buildVoxelMesh(boxes: VoxelBox[], castShadow = true, receiveShadow = false): THREE.Mesh {
  const geo = buildVoxelGeometry(boxes);
  const mesh = new THREE.Mesh(geo, getSharedVoxelMaterial());
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  return mesh;
}
