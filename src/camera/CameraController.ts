import * as THREE from 'three';
import { CameraMode } from '../types';
import { PlayerYeti } from '../entities/PlayerYeti';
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

  public reset(target: { x: number; y: number; z: number }): void {
    this.eatCamTimer = 0;
    this.shakeIntensity = 0;
    this.glanceBlend = 0;
    this.fpBlend = this.mode === 'first' ? 1 : 0;
    this.currentPos.set(target.x, target.y + 9.2, target.z + 13.8);
    this.currentLook.set(target.x, target.y - 3.0, target.z - 18.0);
    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentLook);
  }

  /**
   * Seamless camera handoff from the opening cinematic with zero snap/jump.
   */
  public handoffFrom(pos: THREE.Vector3, look: THREE.Vector3): void {
    this.eatCamTimer = 0;
    this.shakeIntensity = 0;
    this.glanceBlend = 0;
    this.fpBlend = this.mode === 'first' ? 1 : 0;
    this.currentPos.copy(pos);
    this.currentLook.copy(look);
    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentLook);
  }

  public updateResponsiveFov(aspect: number, boosting: boolean, yetiThreat: number): void {
    // Portrait phones get a wider vertical FOV so trees, gates, and fleeing skiers stay clearly visible
    const portraitBoost = aspect < 1 ? Math.min(18, (1 - aspect) * 28) : 0;
    const baseFov = this.mode === 'first' ? 72 : 56;
    const speedFov = boosting ? 9 : 0;
    const threatFov = this.mode === 'third' ? yetiThreat * 6 : 0;
    const desiredFov = baseFov + portraitBoost + speedFov + threatFov;

    this.camera.aspect = aspect;
    this.camera.fov += (desiredFov - this.camera.fov) * 0.12;
    this.camera.updateProjectionMatrix();
  }

  private advanceFpBlend(dt: number): number {
    const targetFp = this.mode === 'first' ? 1 : 0;
    const blendStep = dt / 0.34;
    if (this.fpBlend < targetFp) this.fpBlend = Math.min(1, this.fpBlend + blendStep);
    else if (this.fpBlend > targetFp) this.fpBlend = Math.max(0, this.fpBlend - blendStep);

    return this.fpBlend < 0.5
      ? 4 * this.fpBlend * this.fpBlend * this.fpBlend
      : 1 - Math.pow(-2 * this.fpBlend + 2, 3) / 2;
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

    const t = this.advanceFpBlend(dt);
    skier.setFirstPersonVisibility(t > 0.65 && !isEaten);

    // Special dramatic camera framing during the Abominable Snowman eat & victory dance
    if (isEaten && yetiPos) {
      this.eatCamTimer += dt;
      if (this.mode === 'first' && this.eatCamTimer < 0.9) {
        this.targetPos.set(yetiPos.x, yetiPos.y + 2.5, yetiPos.z - 4.2);
        this.targetLook.set(yetiPos.x, yetiPos.y + 2.6, yetiPos.z);
      } else {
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

    // 1. Third-Person Chase Rig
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

    // 2. First-Person Helmet Cam Rig
    const targetGlance = glanceBack && this.mode === 'first' ? 1 : 0;
    this.glanceBlend += (targetGlance - this.glanceBlend) * Math.min(1, dt * 14);

    const headHeight = skier.boosting && !skier.airborne ? 1.38 : 1.66;
    const headBob = !skier.airborne ? Math.sin(skier.z * 0.8) * 0.04 : 0;
    this.firstPos.set(skier.x, skier.y + headHeight + headBob, skier.z - 0.1);

    const lookYaw = skier.carveAngle * 0.72 + this.glanceBlend * Math.PI;
    const lookDist = 22;
    const lookPitchDrop =
      this.glanceBlend > 0.5 ? -3.0 : Math.tan(SLOPE_ANGLE_RAD) * lookDist + 2.4;
    this.firstLook.set(
      this.firstPos.x + Math.sin(lookYaw) * lookDist,
      this.firstPos.y - lookPitchDrop,
      this.firstPos.z - Math.cos(lookYaw) * lookDist
    );

    this.applyBlendedRig(dt, t, skier.carveAngle, this.glanceBlend);
  }

  /**
   * Dual camera framing when the player IS Den afskyelige snemand!
   */
  public updateForPlayerYeti(dt: number, playerYeti: PlayerYeti): void {
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    this.updateResponsiveFov(aspect, playerYeti.boosting, 0);

    const t = this.advanceFpBlend(dt);
    playerYeti.setFirstPersonVisibility(t > 0.65, true);

    // 1. Third-Person Monster Chase Rig — swings around to a front-3/4 feast close-up when eating/mocking!
    if (playerYeti.feasting) {
      const orbit = Math.sin(playerYeti.feastElapsed * 1.1) * 1.1;
      const zoomOut = aspect < 1 ? 1.24 : 1.0;
      this.thirdPos.set(
        playerYeti.x + (3.4 + orbit) * zoomOut,
        playerYeti.y + 3.4 * zoomOut,
        playerYeti.z - 8.6 * zoomOut
      );
      this.thirdLook.set(playerYeti.x, playerYeti.y + 2.05, playerYeti.z);
    } else {
      const chaseOffsetX = Math.sin(playerYeti.carveAngle) * -1.6;
      this.thirdPos.set(
        playerYeti.x + chaseOffsetX,
        playerYeti.y + 9.8 - playerYeti.heightAboveGround * 0.2,
        playerYeti.z + 15.2
      );
      this.thirdLook.set(
        playerYeti.x + Math.sin(playerYeti.carveAngle) * 5.0,
        playerYeti.y - 3.2 - playerYeti.heightAboveGround * 0.18,
        playerYeti.z - 20.0
      );
    }

    // 2. First-Person Towering Monster POV (2.5m eye height + comedic teabag/gloat bounce!)
    const strideBob =
      !playerYeti.airborne && !playerYeti.gloating && !playerYeti.feasting
        ? Math.abs(Math.sin(playerYeti.z * 0.55)) * 0.14
        : 0;
    this.firstPos.set(
      playerYeti.x,
      playerYeti.y + 2.52 + strideBob + playerYeti.cameraBobOffset,
      playerYeti.z - 0.18
    );

    const lookYaw = playerYeti.feasting ? 0 : playerYeti.carveAngle * 0.72;
    const lookDist = 22;
    const lookPitchDrop = Math.tan(SLOPE_ANGLE_RAD) * lookDist + 3.2;
    this.firstLook.set(
      this.firstPos.x + Math.sin(lookYaw) * lookDist,
      this.firstPos.y - lookPitchDrop,
      this.firstPos.z - Math.cos(lookYaw) * lookDist
    );

    this.applyBlendedRig(
      dt,
      t,
      playerYeti.feasting ? 0 : playerYeti.carveAngle,
      0,
      playerYeti.feasting
    );
  }

  private applyBlendedRig(
    dt: number,
    t: number,
    carveAngle: number,
    glanceBlend: number,
    fastFollow = false
  ): void {
    this.targetPos.lerpVectors(this.thirdPos, this.firstPos, t);
    this.targetLook.lerpVectors(this.thirdLook, this.firstLook, t);

    const posFollow = THREE.MathUtils.lerp(fastFollow ? 15.5 : 7.5, 28, t);
    const lookFollow = THREE.MathUtils.lerp(fastFollow ? 17.5 : 9.5, 24, t);
    this.currentPos.lerp(this.targetPos, Math.min(1, posFollow * dt));
    this.currentLook.lerp(this.targetLook, Math.min(1, lookFollow * dt));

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

    const desiredRoll =
      t * Math.max(-0.175, Math.min(0.175, -carveAngle * 0.16)) * (1 - glanceBlend);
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
