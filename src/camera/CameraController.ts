import * as THREE from 'three';
import { CameraMode } from '../types';
import { Skier } from '../entities/Skier';
import { SLOPE_ANGLE_RAD } from '../world/Terrain';

export class CameraController {
  public readonly camera: THREE.PerspectiveCamera;
  public mode: CameraMode = 'third';

  // Smooth 0..1 blend (0 = third person, 1 = first person)
  private fpBlend = 0;
  private glanceBlend = 0;

  private currentPos = new THREE.Vector3(0, 9.5, 14);
  private currentLook = new THREE.Vector3(0, -3, -18);
  private currentRoll = 0;
  private shakeIntensity = 0;
  private eatCamTimer = 0;

  // Scratch vectors to avoid per-frame allocations
  private readonly thirdPos = new THREE.Vector3();
  private readonly thirdLook = new THREE.Vector3();
  private readonly firstPos = new THREE.Vector3();
  private readonly firstLook = new THREE.Vector3();
  private readonly targetPos = new THREE.Vector3();
  private readonly targetLook = new THREE.Vector3();

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(58, aspect, 0.15, 290);
    this.updateResponsiveFov(aspect, false, 0);
  }

  public setMode(mode: CameraMode): void {
    this.mode = mode;
  }

  public toggleMode(): CameraMode {
    this.mode = this.mode === 'third' ? 'first' : 'third';
    return this.mode;
  }

  public addShake(amount: number): void {
    this.shakeIntensity = Math.min(1.0, Math.max(this.shakeIntensity, amount));
  }

  public reset(skier: Skier): void {
    this.eatCamTimer = 0;
    this.shakeIntensity = 0;
    this.glanceBlend = 0;
    this.fpBlend = this.mode === 'first' ? 1 : 0;
    this.currentPos.set(skier.x, skier.y + 9.2, skier.z + 13.8);
    this.currentLook.set(skier.x, skier.y - 3.0, skier.z - 18.0);
    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentLook);
  }

  public updateResponsiveFov(aspect: number, boosting: boolean, yetiThreat: number): void {
    // Portrait phones get a wider vertical FOV so trees and slalom gates on the flanks stay clearly visible
    const portraitBoost = aspect < 1 ? Math.min(18, (1 - aspect) * 28) : 0;
    const baseFov = this.mode === 'first' ? 72 : 56;
    const speedFov = boosting ? 9 : 0;
    const threatFov = this.mode === 'third' ? yetiThreat * 6 : 0;
    const desiredFov = baseFov + portraitBoost + speedFov + threatFov;

    this.camera.aspect = aspect;
    this.camera.fov += (desiredFov - this.camera.fov) * 0.12;
    this.camera.updateProjectionMatrix();
  }

  public update(
    dt: number,
    skier: Skier,
    glanceBack: boolean,
    yetiPos: THREE.Vector3 | null,
    yetiThreat: number,
    isEaten: boolean
  ): void {
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    this.updateResponsiveFov(aspect, skier.boosting, yetiThreat);

    // Smoothly blend between 3rd-person (0) and 1st-person (1)
    const targetFp = this.mode === 'first' ? 1 : 0;
    const blendStep = dt / 0.34;
    if (this.fpBlend < targetFp) this.fpBlend = Math.min(1, this.fpBlend + blendStep);
    else if (this.fpBlend > targetFp) this.fpBlend = Math.max(0, this.fpBlend - blendStep);

    // Cubic ease for buttery camera transitions
    const t =
      this.fpBlend < 0.5
        ? 4 * this.fpBlend * this.fpBlend * this.fpBlend
        : 1 - Math.pow(-2 * this.fpBlend + 2, 3) / 2;

    // Switch skier body vs 1st-person viewmodel halfway through the blend
    skier.setFirstPersonVisibility(t > 0.65 && !isEaten);

    // Special dramatic camera framing during the Abominable Snowman eat & victory dance!
    if (isEaten && yetiPos) {
      this.eatCamTimer += dt;
      if (this.mode === 'first' && this.eatCamTimer < 0.9) {
        // First-person terror: whip around to stare right into the lunging Yeti's jaws!
        this.targetPos.set(yetiPos.x, yetiPos.y + 2.5, yetiPos.z - 4.2);
        this.targetLook.set(yetiPos.x, yetiPos.y + 2.6, yetiPos.z);
      } else {
        // Pull back to frame the Yeti chomping and doing his iconic SkiFree victory hop!
        const orbit = Math.sin(this.eatCamTimer * 0.6) * 2.2;
        this.targetPos.set(yetiPos.x + orbit, yetiPos.y + 4.4, yetiPos.z - 9.2);
        this.targetLook.set(yetiPos.x, yetiPos.y + 2.0, yetiPos.z);
      }
      this.currentPos.lerp(this.targetPos, Math.min(1, dt * 6));
      this.currentLook.lerp(this.targetLook, Math.min(1, dt * 8));
      this.camera.position.copy(this.currentPos);
      this.camera.lookAt(this.currentLook);
      return;
    }

    // 1. Compute Third-Person Chase Rig
    const yetiPullBack = yetiThreat * 3.8;
    const yetiLift = yetiThreat * 2.0;
    const chaseOffsetX = Math.sin(skier.carveAngle) * -1.4;
    this.thirdPos.set(
      skier.x + chaseOffsetX,
      skier.y + 8.6 + yetiLift - skier.heightAboveGround * 0.25,
      skier.z + 13.4 + yetiPullBack
    );
    this.thirdLook.set(
      skier.x + Math.sin(skier.carveAngle) * 4.2,
      skier.y - 3.6 - skier.heightAboveGround * 0.2,
      skier.z - 18.0
    );

    // 2. Compute First-Person Helmet Cam Rig
    const targetGlance = glanceBack && this.mode === 'first' ? 1 : 0;
    this.glanceBlend += (targetGlance - this.glanceBlend) * Math.min(1, dt * 14);

    const headHeight = skier.boosting && !skier.airborne ? 1.38 : 1.66;
    const headBob = !skier.airborne ? Math.sin(skier.z * 0.8) * 0.04 : 0;
    this.firstPos.set(skier.x, skier.y + headHeight + headBob, skier.z - 0.1);

    // Look downhill along carve direction, or whip 180° uphill when holding Glance Back
    const lookYaw = skier.carveAngle * 0.72 + this.glanceBlend * Math.PI;
    const lookDist = 22;
    const lookPitchDrop = this.glanceBlend > 0.5 ? -3.0 : Math.tan(SLOPE_ANGLE_RAD) * lookDist + 2.4;
    this.firstLook.set(
      this.firstPos.x + Math.sin(lookYaw) * lookDist,
      this.firstPos.y - lookPitchDrop,
      this.firstPos.z - Math.cos(lookYaw) * lookDist
    );

    // Blend between 3P and 1P rigs
    this.targetPos.lerpVectors(this.thirdPos, this.firstPos, t);
    this.targetLook.lerpVectors(this.thirdLook, this.firstLook, t);

    // Snappy tracking in 1st person, silky chase lag in 3rd person
    const posFollow = THREE.MathUtils.lerp(7.5, 28, t);
    const lookFollow = THREE.MathUtils.lerp(9.5, 24, t);
    this.currentPos.lerp(this.targetPos, Math.min(1, posFollow * dt));
    this.currentLook.lerp(this.targetLook, Math.min(1, lookFollow * dt));

    // Apply decaying camera shake (crashes, landings, Yeti footsteps!)
    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeIntensity > 0.005) {
      shakeX = (Math.random() - 0.5) * 0.55 * this.shakeIntensity;
      shakeY = (Math.random() - 0.5) * 0.55 * this.shakeIntensity;
      this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 2.8);
    }

    this.camera.position.set(
      this.currentPos.x + shakeX,
      this.currentPos.y + shakeY,
      this.currentPos.z
    );
    this.camera.lookAt(this.currentLook);

    // Comfort-clamped bank/roll in 1st person (±10 degrees max)
    const desiredRoll = t * Math.max(-0.175, Math.min(0.175, -skier.carveAngle * 0.16)) * (1 - this.glanceBlend);
    this.currentRoll += (desiredRoll - this.currentRoll) * Math.min(1, dt * 10);
    if (Math.abs(this.currentRoll) > 0.001) {
      this.camera.rotateZ(this.currentRoll);
    }
  }

  public rebase(deltaZ: number, deltaY: number): void {
    this.currentPos.z += deltaZ;
    this.currentPos.y += deltaY;
    this.currentLook.z += deltaZ;
    this.currentLook.y += deltaY;
    this.camera.position.z += deltaZ;
    this.camera.position.y += deltaY;
  }
}
