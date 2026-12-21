import * as THREE from 'three';
import { buildVoxelGeometry, VoxelBox } from '../engine/VoxelBuilder';
import { SLOPE_TAN } from './Terrain';

/**
 * Lightweight (~4 draw calls) player-following alpine horizon backdrop:
 * - Vertex-colored gradient sky dome (cerulean zenith -> crisp alpine mist horizon)
 * - Chunky snow-capped voxel mountain range anchored cleanly to the 15° slope horizon
 * - Warm blocky voxel alpine sun with soft pixel glow halo
 * - Gently drifting voxel cloud clusters
 */
export class AlpineBackdrop {
  public readonly group = new THREE.Group();

  private readonly skyMat: THREE.MeshBasicMaterial;
  private readonly mountainMat: THREE.MeshBasicMaterial;
  private readonly clouds: { mesh: THREE.Mesh; baseX: number; baseY: number; baseZ: number; speed: number; span: number }[] = [];
  private readonly sunGroup = new THREE.Group();

  private readonly calmTint = new THREE.Color(0xffffff);
  private readonly warmMorningTint = new THREE.Color(0xfff4e4);
  private readonly stormTint = new THREE.Color(0xcbd9ee);
  private readonly currentTint = new THREE.Color(0xffffff);

  constructor() {
    // 1. Gradient Alpine Sky Dome (rendered inside-out, unaffected by fog)
    const domeGeo = new THREE.SphereGeometry(260, 24, 14);
    const pos = domeGeo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const colZenith = new THREE.Color(0x5fa6ea);
    const colMid = new THREE.Color(0xa6d4f9);
    const colHorizon = new THREE.Color(0xdcf0fe);
    const colBelow = new THREE.Color(0xd7ecfd);
    const tmp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i) / 260; // -1..1
      if (y < -0.18) {
        tmp.copy(colHorizon).lerp(colBelow, Math.min(1, (-y - 0.18) * 2.5));
      } else if (y < 0.28) {
        tmp.copy(colHorizon).lerp(colMid, (y + 0.18) / 0.46);
      } else {
        tmp.copy(colMid).lerp(colZenith, Math.min(1, (y - 0.28) / 0.72));
      }
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }
    domeGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    this.skyMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    });
    const skyDome = new THREE.Mesh(domeGeo, this.skyMat);
    skyDome.renderOrder = -20;
    this.group.add(skyDome);

    // 2. Chunky Voxel Alpine Mountain Range anchored directly to the descending 15° horizon
    const mtnBoxes: VoxelBox[] = [];
    const peakCount = 28;
    const radius = 215;

    for (let i = 0; i < peakCount; i++) {
      const angle = (i / peakCount) * Math.PI * 2;
      const hSeed = Math.sin(i * 2.17 + 0.6) * 0.5 + 0.5;
      const wSeed = Math.cos(i * 3.41 + 1.2) * 0.5 + 0.5;
      const peakH = 26 + hSeed * 30;
      const baseW = 30 + wSeed * 18;
      const baseD = 22 + (1 - wSeed) * 12;

      const px = Math.sin(angle) * radius;
      const pz = Math.cos(angle) * radius;

      // Match the true descending terrain horizon along -Z and keep a deep skirt below it
      const horizonY = pz < 0 ? pz * SLOPE_TAN + 2 : Math.min(14, pz * SLOPE_TAN * 0.35);
      const skirtDepth = 52;

      const rockSkirt = i % 2 === 0 ? 0x9cb8d4 : 0xa5bfd9;
      const rockBase = i % 2 === 0 ? 0x7b98b8 : 0x87a3c2;
      const rockMid = i % 2 === 0 ? 0x9ab5d1 : 0xa7c1dc;
      const snowCap = 0xf0f7ff;
      const snowPeak = 0xffffff;

      mtnBoxes.push(
        // Deep horizon-anchoring skirt so mountains NEVER float above the snow slope
        {
          x: px,
          y: horizonY - skirtDepth * 0.5 + 4,
          z: pz,
          w: baseW * 1.35,
          h: skirtDepth,
          d: baseD * 1.2,
          color: rockSkirt,
          shadeJitter: 0.01,
        },
        // Stepped chunky mountain pyramid rising cleanly above the snow horizon
        {
          x: px,
          y: horizonY + peakH * 0.22,
          z: pz,
          w: baseW,
          h: peakH * 0.46,
          d: baseD,
          color: rockBase,
          shadeJitter: 0.015,
        },
        {
          x: px,
          y: horizonY + peakH * 0.56,
          z: pz,
          w: baseW * 0.68,
          h: peakH * 0.3,
          d: baseD * 0.72,
          color: rockMid,
          shadeJitter: 0.015,
        },
        {
          x: px,
          y: horizonY + peakH * 0.8,
          z: pz,
          w: baseW * 0.42,
          h: peakH * 0.22,
          d: baseD * 0.46,
          color: snowCap,
          shadeJitter: 0.01,
        },
        {
          x: px,
          y: horizonY + peakH * 0.96,
          z: pz,
          w: baseW * 0.2,
          h: peakH * 0.16,
          d: baseD * 0.22,
          color: snowPeak,
          shadeJitter: 0.005,
        }
      );
    }

    const mtnGeo = buildVoxelGeometry(mtnBoxes);
    this.mountainMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      fog: false,
      depthWrite: false,
    });
    const mtnMesh = new THREE.Mesh(mtnGeo, this.mountainMat);
    mtnMesh.renderOrder = -15;
    this.group.add(mtnMesh);

    // 3. Blocky Voxel Alpine Sun + soft glow pixel halo visible above the downhill peaks
    const sunCoreGeo = buildVoxelGeometry([
      { x: 0, y: 0, z: 0, w: 12, h: 12, d: 3, color: 0xfde047, shadeJitter: 0 },
      { x: 0, y: 0, z: 1.4, w: 8, h: 8, d: 3, color: 0xfffbeb, shadeJitter: 0 },
    ]);
    const sunCore = new THREE.Mesh(
      sunCoreGeo,
      new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, depthWrite: false })
    );
    sunCore.renderOrder = -13;

    const sunHalo = new THREE.Mesh(
      new THREE.BoxGeometry(20, 20, 2),
      new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0.34,
        fog: false,
        depthWrite: false,
      })
    );
    sunHalo.position.z = -1.5;
    sunHalo.renderOrder = -14;
    this.sunGroup.add(sunHalo, sunCore);
    this.sunGroup.position.set(76, 18, -195);
    this.sunGroup.lookAt(0, 0, 0);
    this.group.add(this.sunGroup);

    // 4. Crisp Drifting Voxel Clouds gliding above the alpine valley
    const cloudMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      fog: false,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });

    const cloudConfigs = [
      { x: -110, y: 12, z: -175, speed: 2.2, scale: 1.2 },
      { x: -18, y: 20, z: -185, speed: 1.6, scale: 1.05 },
      { x: 86, y: 10, z: -165, speed: 2.5, scale: 0.92 },
      { x: -75, y: 42, z: 155, speed: 1.9, scale: 1.1 },
      { x: 55, y: 38, z: 165, speed: 2.1, scale: 1.15 },
      { x: 145, y: 24, z: -20, speed: 1.7, scale: 1.0 },
    ];

    const cloudGeo = buildVoxelGeometry([
      { x: 0, y: 0, z: 0, w: 18, h: 4.5, d: 8.5, color: 0xffffff, shadeJitter: 0.008 },
      { x: -4.5, y: 2.6, z: 0.5, w: 9, h: 4.0, d: 6.5, color: 0xf8fbff, shadeJitter: 0.008 },
      { x: 3.5, y: 3.0, z: -0.4, w: 10, h: 4.5, d: 7.0, color: 0xffffff, shadeJitter: 0.008 },
      { x: 0, y: -2.2, z: 0, w: 15.5, h: 1.4, d: 7.2, color: 0xdbeafe, shadeJitter: 0.005 },
    ]);

    for (const cfg of cloudConfigs) {
      const mesh = new THREE.Mesh(cloudGeo, cloudMat);
      mesh.scale.setScalar(cfg.scale);
      mesh.position.set(cfg.x, cfg.y, cfg.z);
      mesh.renderOrder = -12;
      this.group.add(mesh);
      this.clouds.push({
        mesh,
        baseX: cfg.x,
        baseY: cfg.y,
        baseZ: cfg.z,
        speed: cfg.speed,
        span: 320,
      });
    }
  }

  /**
   * Keeps the alpine horizon centered on the player/camera and drifts the voxel clouds.
   * @param mood -1 = cozy golden morning, 0 = crisp alpine day, +1 = dramatic Yeti fury sky
   */
  public update(anchorX: number, anchorY: number, anchorZ: number, time: number, mood = 0): void {
    this.group.position.set(anchorX, anchorY, anchorZ);

    // Subtle atmospheric sky mood tinting
    if (mood < 0) {
      this.currentTint.copy(this.calmTint).lerp(this.warmMorningTint, Math.min(1, -mood));
    } else {
      this.currentTint.copy(this.calmTint).lerp(this.stormTint, Math.min(1, mood));
    }
    this.skyMat.color.copy(this.currentTint);
    this.mountainMat.color.copy(this.currentTint);

    // Gentle cloud drift
    for (let i = 0; i < this.clouds.length; i++) {
      const c = this.clouds[i];
      const wrapped = (((c.baseX + time * c.speed + c.span * 0.5) % c.span) + c.span) % c.span - c.span * 0.5;
      c.mesh.position.set(wrapped, c.baseY + Math.sin(time * 0.4 + i) * 1.1, c.baseZ);
    }
  }
}
