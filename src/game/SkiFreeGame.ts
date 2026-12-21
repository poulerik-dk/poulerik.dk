import * as THREE from 'three';
import { CameraController } from '../camera/CameraController';
import { AudioEngine } from '../engine/AudioEngine';
import { InputManager } from '../engine/InputManager';
import { Skier } from '../entities/Skier';
import { AbominableSnowman } from '../entities/Yeti';
import { CalloutEvent, CameraMode, GameMode, HudSnapshot, RunPhase } from '../types';
import { REBASE_THRESHOLD_Z, Terrain } from '../world/Terrain';
import { WorldManager } from '../world/WorldManager';

interface GameCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onCallout: (event: CalloutEvent) => void;
  onRunEnd: (snapshot: HudSnapshot, reason: 'eaten' | 'finished') => void;
}

const STORAGE_PREFIX = 'poulerik_skifree3d_best_';

export class SkiFreeGame {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly sunLight: THREE.DirectionalLight;
  private readonly sunTarget = new THREE.Object3D();

  public readonly terrain: Terrain;
  public readonly world: WorldManager;
  public readonly skier: Skier;
  public readonly yeti: AbominableSnowman;
  public readonly cameraController: CameraController;
  public readonly input: InputManager;
  public readonly audio: AudioEngine;

  private mode: GameMode = 'freestyle';
  private phase: RunPhase = 'ready';
  private elapsedTime = 0;
  private simTime = 0;
  private styleScore = 0;
  private gatesPassed = 0;
  private gatesMissed = 0;
  private penaltySeconds = 0;

  private rafId = 0;
  private lastFrameMs = 0;
  private accumulator = 0;
  private hudEmitTimer = 0;
  private sprayTimer = 0;
  private endModalDelay = 0;
  private endModalShown = false;

  private readonly fixedDt = 1 / 60;
  private readonly yetiPosTmp = new THREE.Vector3();

  constructor(
    canvas: HTMLCanvasElement,
    private readonly callbacks: GameCallbacks
  ) {
    const isMobile = 'ontouchstart' in window || navigator.maxTouchPoints > 0;

    // Mobile-optimized WebGL2 renderer
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !isMobile || window.devicePixelRatio <= 2,
      powerPreference: 'high-performance',
    });
    const maxDpr = isMobile ? 1.5 : 2;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    // Crisp alpine sky + matching distance mist
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xcfe7fc);
    this.scene.fog = new THREE.FogExp2(0xd7ecfd, 0.0064);

    // Bright alpine lighting: warm sun + crisp sky/snow bounce for radiant white snow
    const hemi = new THREE.HemisphereLight(0xffffff, 0xc7def5, 1.38);
    this.scene.add(hemi);

    this.sunLight = new THREE.DirectionalLight(0xfffaf0, 1.25);
    this.sunLight.castShadow = true;
    const shadowRes = isMobile ? 512 : 1024;
    this.sunLight.shadow.mapSize.set(shadowRes, shadowRes);
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 140;
    const d = 34;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0012;
    this.scene.add(this.sunLight, this.sunTarget);
    this.sunLight.target = this.sunTarget;

    // Build game subsystems
    this.terrain = new Terrain();
    this.world = new WorldManager(this.terrain);
    this.skier = new Skier();
    this.yeti = new AbominableSnowman();
    this.cameraController = new CameraController(
      window.innerWidth / Math.max(1, window.innerHeight)
    );
    this.audio = new AudioEngine();

    this.scene.add(this.terrain.group);
    this.scene.add(this.world.group);
    this.scene.add(this.skier.group);
    this.scene.add(this.yeti.group);

    // Attach 1st-person ski tips & poles directly to the camera for rock-solid framing
    this.scene.add(this.cameraController.camera);
    this.cameraController.camera.add(this.skier.fpViewGroup);

    this.input = new InputManager(canvas, {
      onToggleCamera: () => this.toggleCamera(),
      onRestart: () => this.restartRun(true),
      onToggleAudio: () => this.toggleAudio(),
      onAnyInteract: () => {
        this.audio.unlock();
        if (this.phase === 'ready') {
          this.startRun();
        }
      },
    });

    window.addEventListener('resize', this.handleResize);
    this.resetWorld('freestyle', false);
  }

  private handleResize = (): void => {
    const w = window.innerWidth;
    const h = Math.max(1, window.innerHeight);
    this.renderer.setSize(w, h, false);
    this.cameraController.updateResponsiveFov(w / h, this.skier.boosting, 0);
  };

  public startLoop(): void {
    this.lastFrameMs = performance.now();
    const tick = (now: number) => {
      this.rafId = requestAnimationFrame(tick);
      const rawDt = Math.min(0.08, (now - this.lastFrameMs) / 1000);
      this.lastFrameMs = now;

      this.accumulator += rawDt;
      while (this.accumulator >= this.fixedDt) {
        this.step(this.fixedDt);
        this.accumulator -= this.fixedDt;
      }

      this.renderer.render(this.scene, this.cameraController.camera);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
  }

  public setMode(mode: GameMode): void {
    this.mode = mode;
    this.resetWorld(mode, true);
  }

  public startRun(): void {
    this.audio.unlock();
    if (this.phase === 'ready') {
      this.phase = 'skiing';
      this.skier.speed = 11;
      this.emitHud();
    }
  }

  public restartRun(autoStart = true): void {
    this.audio.unlock();
    this.resetWorld(this.mode, autoStart);
  }

  public toggleCamera(): CameraMode {
    const next = this.cameraController.toggleMode();
    this.callbacks.onCallout({
      text: next === 'first' ? '1ST PERSON HELMET CAM' : '3RD PERSON CHASE CAM',
      tone: 'good',
    });
    this.emitHud();
    return next;
  }

  public toggleAudio(): boolean {
    this.audio.unlock();
    const next = !this.audio.isEnabled();
    this.audio.setEnabled(next);
    return next;
  }

  /**
   * Triggers Yeti immediately for testing/demo inspection if desired.
   */
  public triggerYetiNow(): void {
    if (this.phase !== 'skiing') this.startRun();
    if (this.yeti.state === 'dormant') {
      this.yeti.spawnAmbush(this.skier, this.terrain, this.world, () => {
        this.audio.playYetiRoar();
        this.cameraController.addShake(0.6);
        this.callbacks.onCallout({
          text: 'THE ABOMINABLE SNOWMAN! HOLD FAST (F)!',
          tone: 'danger',
        });
      });
    }
  }

  private resetWorld(mode: GameMode, autoStart: boolean): void {
    this.mode = mode;
    this.phase = autoStart ? 'skiing' : 'ready';
    this.elapsedTime = 0;
    this.styleScore = 0;
    this.gatesPassed = 0;
    this.gatesMissed = 0;
    this.penaltySeconds = 0;
    this.endModalDelay = 0;
    this.endModalShown = false;

    this.terrain.reset();
    this.world.reset(mode);
    this.skier.reset(this.terrain);
    this.yeti.reset();
    const yetiParam = Number(new URLSearchParams(window.location.search).get('yeti'));
    if (Number.isFinite(yetiParam) && yetiParam > 0) {
      this.yeti.nextTriggerDist = yetiParam;
    }
    if (autoStart) {
      this.skier.speed = 11;
    }
    this.cameraController.reset(this.skier);
    this.syncSunToPlayer();
    this.emitHud();
  }

  private syncSunToPlayer(): void {
    this.sunLight.position.set(this.skier.x + 26, this.skier.y + 42, this.skier.z + 18);
    this.sunTarget.position.set(this.skier.x, this.skier.y - 4, this.skier.z - 14);
    this.sunTarget.updateMatrixWorld();
  }

  private step(dt: number): void {
    this.simTime += dt;
    const inputState = this.input.sample();

    if (this.phase === 'skiing') {
      this.elapsedTime += dt;

      // Update skier physics & stunts
      this.skier.update(dt, inputState, this.terrain, this.simTime, {
        onJump: (isRamp) => {
          this.audio.playJump(isRamp);
          this.world.emitBurst(this.skier.x, this.skier.y + 0.1, this.skier.z, 8, 0xf4f9ff, 5, 4, 0.9);
        },
        onTrick: (res) => {
          this.styleScore += res.points;
          this.audio.playTrick(res.combo);
          this.callbacks.onCallout({
            text: `${res.name}  +${res.points}`,
            tone: 'style',
          });
        },
        onLand: (clean, bonus) => {
          if (clean) {
            this.cameraController.addShake(0.22);
            this.world.emitBurst(this.skier.x, this.skier.y + 0.1, this.skier.z, 10, 0xf8fbff, 6, 4, 1.0);
            if (bonus > 0) {
              this.styleScore += bonus;
              this.callbacks.onCallout({
                text: `STUCK LANDING! +${bonus}`,
                tone: 'good',
              });
            }
          }
        },
        onCrash: () => {
          this.handleSkierCrash('WIPEOUT! -40');
        },
      });

      // Dynamic ski tracks & carving spray
      this.terrain.addSkiTrackPoint(
        this.skier.x,
        this.skier.z,
        this.skier.carveAngle,
        !this.skier.airborne && this.skier.crashTimer <= 0
      );

      this.sprayTimer -= dt;
      if (
        !this.skier.airborne &&
        this.skier.crashTimer <= 0 &&
        Math.abs(this.skier.carveAngle) > 0.38 &&
        this.sprayTimer <= 0
      ) {
        this.sprayTimer = 0.055;
        this.world.emitBurst(this.skier.x, this.skier.y + 0.1, this.skier.z + 0.4, 2, 0xf1f7ff, 3.5, 2.8, 0.7);
      }

      // Collisions with obstacles, ramps, slalom gates, dogs, and rivals
      this.checkObstacleCollisions();
      this.checkNpcCollisions();
      if (this.mode === 'slalom' || this.mode === 'tree_slalom') {
        this.checkSlalomGates();
      }

      // Abominable Snowman trigger & chase AI
      this.yeti.update(dt, this.skier, this.terrain, this.world, {
        onRoar: () => {
          this.audio.playYetiRoar();
          this.cameraController.addShake(0.65);
          this.callbacks.onCallout({
            text: 'ABOMINABLE SNOWMAN! HOLD FAST (F)!',
            tone: 'danger',
          });
        },
        onStomp: (proximity) => {
          this.audio.playYetiStomp(proximity);
          if (proximity > 0.25) {
            this.cameraController.addShake(proximity * 0.28);
          }
        },
        onCatchSkier: () => {
          this.phase = 'eaten';
          this.endModalDelay = 2.4;
          this.endModalShown = false;
          this.cameraController.addShake(0.85);
          this.audio.playYetiRoar();
          this.saveBestScore();
          this.callbacks.onCallout({
            text: 'CHOMPED BY THE YETI!',
            tone: 'danger',
          });
          this.emitHud();
        },
        onChomp: () => {
          this.audio.playChomp();
        },
        onOutran: () => {
          this.styleScore += 500;
          this.audio.playTrick(5);
          this.callbacks.onCallout({
            text: 'OUTRAN THE YETI! +500',
            tone: 'easter',
          });
        },
      });

      // Invisible floating-origin rebase every 800m for infinite crisp precision
      if (this.skier.z < REBASE_THRESHOLD_Z) {
        const deltaZ = -REBASE_THRESHOLD_Z;
        const deltaY = this.terrain.rebase(deltaZ);
        this.world.rebase(deltaZ, deltaY);
        this.skier.rebase(deltaZ, deltaY);
        this.yeti.rebase(deltaZ, deltaY);
        this.cameraController.rebase(deltaZ, deltaY);
      }
    } else if (this.phase === 'eaten') {
      // Continue animating the Yeti chomping & doing his iconic SkiFree victory dance!
      this.yeti.update(dt, this.skier, this.terrain, this.world, {
        onRoar: () => {},
        onStomp: () => {},
        onCatchSkier: () => {},
        onChomp: () => this.audio.playChomp(),
        onOutran: () => {},
      });
      if (!this.endModalShown) {
        this.endModalDelay -= dt;
        if (this.endModalDelay <= 0) {
          this.endModalShown = true;
          this.callbacks.onRunEnd(this.buildSnapshot(), 'eaten');
        }
      }
    }

    // Always keep terrain, snow, lift chairs, and particles alive
    this.terrain.update(this.skier.x, this.skier.z);
    this.world.update(dt, this.skier.x, this.skier.y, this.skier.z, this.simTime);
    this.syncSunToPlayer();

    // Update continuous ski audio beds
    this.audio.updateSkiBeds(
      this.skier.speed / 30,
      Math.abs(Math.sin(this.skier.carveAngle)),
      this.skier.airborne || this.skier.crashTimer > 0,
      this.phase === 'skiing'
    );

    // Update dual camera rig
    const yetiActive = this.yeti.state !== 'dormant';
    if (yetiActive) {
      this.yetiPosTmp.set(this.yeti.x, this.yeti.y, this.yeti.z);
    }
    this.cameraController.update(
      dt,
      this.skier,
      inputState.glanceBack,
      yetiActive ? this.yetiPosTmp : null,
      this.yeti.getThreatLevel(this.skier),
      this.phase === 'eaten'
    );

    // Throttled HUD updates (~15 Hz) to avoid mobile DOM layout thrash
    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.065) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }
  }

  private handleSkierCrash(message: string): void {
    this.styleScore = Math.max(0, this.styleScore - 40);
    this.audio.playCrash();
    this.cameraController.addShake(0.55);
    this.world.emitBurst(this.skier.x, this.skier.y + 0.5, this.skier.z, 14, 0xf8fbff, 8, 6, 1.1);
    this.callbacks.onCallout({ text: message, tone: 'warn' });
  }

  private checkObstacleCollisions(): void {
    const sx = this.skier.x;
    const sz = this.skier.z;

    for (const obs of this.world.obstacles) {
      if (!obs.active || obs.smashed) continue;
      const dz = obs.z - sz;
      if (Math.abs(dz) > 3.2) continue;
      const dx = obs.x - sx;
      if (Math.abs(dx) > 3.2) continue;

      const distSq = dx * dx + dz * dz;
      const hitRadius = obs.radius + 0.45;
      if (distSq > hitRadius * hitRadius) continue;

      if (obs.kind === 'ramp') {
        if (!this.skier.airborne && this.skier.crashTimer <= 0) {
          this.skier.launchFromRamp();
          this.styleScore += 30;
          this.audio.playJump(true);
          this.world.emitBurst(obs.x, obs.y + 1.2, obs.z, 12, 0xfacc15, 6, 6, 0.9);
          this.callbacks.onCallout({ text: 'BIG AIR! +30', tone: 'style' });
        }
        continue;
      }

      if (obs.kind === 'mogul') {
        if (!this.skier.airborne && this.skier.crashTimer <= 0) {
          this.skier.bounceMogul();
          this.audio.playJump(false);
        }
        continue;
      }

      // Jumping cleanly over trees/rocks/stumps!
      if (this.skier.airborne && this.skier.heightAboveGround > obs.height * 0.68) {
        if (
          (obs.kind === 'tree_dead' || obs.kind === 'tree_small') &&
          !obs.burning
        ) {
          this.world.igniteTree(obs);
          this.styleScore += 75;
          this.audio.playTrick(2);
          this.callbacks.onCallout({ text: 'BURNING TREE! +75', tone: 'easter' });
        }
        continue;
      }

      // Solid impact!
      if (this.skier.crash()) {
        const label =
          obs.kind === 'rock'
            ? 'ROCK CRASH! -40'
            : obs.kind === 'stump'
              ? 'STUMP TRIP! -40'
              : 'TREE SMASH! -40';
        this.handleSkierCrash(label);
      }
      return;
    }
  }

  private checkNpcCollisions(): void {
    const sx = this.skier.x;
    const sz = this.skier.z;

    // Wandering dogs (famous yellow snow easter egg!)
    for (const dog of this.world.dogs) {
      if (!dog.active || dog.hitCooldown > 0) continue;
      const dSq = (dog.x - sx) ** 2 + (dog.z - sz) ** 2;
      if (dSq < 1.35 * 1.35) {
        if (this.skier.airborne && this.skier.heightAboveGround > 1.0) {
          dog.hitCooldown = 2;
          this.styleScore += 60;
          this.audio.playTrick(1);
          this.callbacks.onCallout({ text: 'DOG HOP! +60', tone: 'easter' });
        } else {
          dog.hitCooldown = 2.5;
          this.audio.playDogBark();
          this.terrain.addYellowSnow(dog.x, dog.z);
          this.world.emitBurst(dog.x, this.skier.y + 0.4, dog.z, 10, 0xf4d03f, 5, 4, 0.9);
          this.callbacks.onCallout({ text: 'WOOF! YELLOW SNOW!', tone: 'easter' });
        }
      }
    }

    // Rival skiers & snowboarders
    for (const rival of this.world.rivals) {
      if (!rival.active || rival.hitCooldown > 0) continue;
      const dSq = (rival.x - sx) ** 2 + (rival.z - sz) ** 2;
      if (dSq < 1.25 * 1.25) {
        if (this.skier.airborne && this.skier.heightAboveGround > 1.6) {
          rival.hitCooldown = 2;
          this.styleScore += 80;
          this.audio.playTrick(2);
          this.callbacks.onCallout({ text: 'CLEARED RIVAL! +80', tone: 'style' });
        } else if (this.skier.crash()) {
          rival.hitCooldown = 2;
          this.handleSkierCrash(rival.isSnowboarder ? 'BOARDER BUMP! -40' : 'SKIER COLLISION! -40');
        }
      }
    }
  }

  private checkSlalomGates(): void {
    const totalGates = this.world.getSlalomTotalGates();
    for (const gate of this.world.slalomGates) {
      if (!gate.active || gate.passed || gate.missed) continue;
      if (this.skier.z <= gate.z) {
        const halfW = gate.width * 0.5 + 0.55;
        if (Math.abs(this.skier.x - gate.x) <= halfW) {
          gate.passed = true;
          this.gatesPassed++;
          this.audio.playGate(true);
          this.world.emitBurst(
            this.skier.x,
            this.skier.y + 1.1,
            gate.z,
            10,
            gate.side === 'left' ? 0xe63946 : 0x1d7dfa,
            6,
            5,
            0.9
          );
          this.callbacks.onCallout({
            text: `GATE ${gate.index}/${totalGates} ✓`,
            tone: 'good',
          });
        } else {
          gate.missed = true;
          this.gatesMissed++;
          this.penaltySeconds += 5;
          this.audio.playGate(false);
          this.callbacks.onCallout({
            text: `MISSED GATE ${gate.index} (+5s)`,
            tone: 'warn',
          });
        }

        // Did player complete the final gate?
        if (gate.index === totalGates) {
          this.phase = 'finished';
          this.saveBestScore();
          this.audio.playTrick(5);
          const snap = this.buildSnapshot();
          this.emitHud();
          this.callbacks.onRunEnd(snap, 'finished');
        }
      }
    }
  }

  private saveBestScore(): void {
    const key = STORAGE_PREFIX + this.mode;
    try {
      if (this.mode === 'freestyle') {
        const prev = Number(localStorage.getItem(key) || '0');
        const dist = Math.round(this.terrain.getDistanceMeters(this.skier.z));
        const combined = Math.max(this.styleScore, dist);
        if (combined > prev) localStorage.setItem(key, String(combined));
      } else if (this.phase === 'finished') {
        const finalTime = this.elapsedTime + this.penaltySeconds;
        const prev = Number(localStorage.getItem(key) || '99999');
        if (finalTime < prev) localStorage.setItem(key, finalTime.toFixed(2));
      }
    } catch {
      // Ignore storage failures in restricted mobile private tabs
    }
  }

  private getBestScoreLabel(): string {
    const key = STORAGE_PREFIX + this.mode;
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return '—';
      return this.mode === 'freestyle' ? `${raw} pts` : `${Number(raw).toFixed(1)}s`;
    } catch {
      return '—';
    }
  }

  public buildSnapshot(): HudSnapshot {
    const distance = Math.round(this.terrain.getDistanceMeters(this.skier.z));
    const yetiActive = this.yeti.state === 'ambush' || this.yeti.state === 'chasing';
    return {
      phase: this.phase,
      mode: this.mode,
      cameraMode: this.cameraController.mode,
      distance,
      time: this.elapsedTime + this.penaltySeconds,
      speedKmh: Math.round(this.skier.speed * 3.6),
      styleScore: this.styleScore,
      gatesPassed: this.gatesPassed,
      gatesTotal: this.world.getSlalomTotalGates(),
      gatesMissed: this.gatesMissed,
      penaltySeconds: this.penaltySeconds,
      airborne: this.skier.airborne,
      boosting: this.skier.boosting,
      yetiActive,
      yetiDistance: yetiActive ? Math.round(this.yeti.getDistanceTo(this.skier)) : 0,
      yetiThreat: this.yeti.getThreatLevel(this.skier),
      yetiSurvivedCount: this.yeti.survivedCount,
      bestScoreLabel: this.getBestScoreLabel(),
    };
  }

  private emitHud(): void {
    this.callbacks.onHudUpdate(this.buildSnapshot());
  }
}
