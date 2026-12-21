import * as THREE from 'three';
import { CameraController } from '../camera/CameraController';
import { AudioEngine } from '../engine/AudioEngine';
import { InputManager } from '../engine/InputManager';
import { PlayerYeti } from '../entities/PlayerYeti';
import { Skier } from '../entities/Skier';
import { AbominableSnowman } from '../entities/Yeti';
import { IntroCinematic } from './IntroCinematic';
import { CameraMode, GameMode, HudSnapshot, RunPhase } from '../types';
import { AlpineBackdrop } from '../world/AlpineBackdrop';
import { REBASE_THRESHOLD_Z, Terrain } from '../world/Terrain';
import { WorldManager } from '../world/WorldManager';

interface GameCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onRunEnd: (snapshot: HudSnapshot, reason: 'eaten' | 'finished') => void;
}

const STORAGE_PREFIX = 'poulerik_skifree3d_best_';
const YETI_HUNT_START_SECONDS = 60;
const YETI_CATCH_BONUS_SECONDS = 3;
const YETI_MOCK_BONUS_SECONDS = 1;

export class SkiFreeGame {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly fog: THREE.FogExp2;
  private readonly sunLight: THREE.DirectionalLight;
  private readonly sunTarget = new THREE.Object3D();
  private readonly backdrop: AlpineBackdrop;

  private readonly sunDayColor = new THREE.Color(0xfffaf0);
  private readonly sunMorningColor = new THREE.Color(0xffe6bf);
  private readonly sunFuryColor = new THREE.Color(0xd5e4ff);
  private readonly fogDayColor = new THREE.Color(0xd7ecfd);
  private readonly fogMorningColor = new THREE.Color(0xe6edf9);
  private readonly fogFuryColor = new THREE.Color(0xb8cbe2);

  public readonly terrain: Terrain;
  public readonly world: WorldManager;
  public readonly skier: Skier;
  public readonly playerYeti: PlayerYeti;
  public readonly yeti: AbominableSnowman;
  public readonly intro: IntroCinematic;
  public readonly cameraController: CameraController;
  public readonly input: InputManager;
  public readonly audio: AudioEngine;

  private mode: GameMode = 'yeti';
  private phase: RunPhase = 'intro';
  private elapsedTime = 0;
  private yetiTimeRemaining = YETI_HUNT_START_SECONDS;
  private hungryRumblePlayed = false;
  private timeBonusSeq = 0;
  private timeBonusLabel = '';
  private simTime = 0;
  private hitStopTimer = 0;
  private styleScore = 0;
  private skiersCaught = 0;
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
    this.fog = new THREE.FogExp2(0xd7ecfd, 0.0058);
    this.scene.fog = this.fog;

    // Bright alpine lighting: warm sun + crisp sky/snow bounce for radiant white snow
    const hemi = new THREE.HemisphereLight(0xffffff, 0xc7def5, 1.38);
    this.scene.add(hemi);

    this.sunLight = new THREE.DirectionalLight(0xfffaf0, 1.28);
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
    this.backdrop = new AlpineBackdrop();
    this.terrain = new Terrain();
    this.world = new WorldManager(this.terrain);
    this.skier = new Skier();
    this.playerYeti = new PlayerYeti();
    this.yeti = new AbominableSnowman();
    this.intro = new IntroCinematic();
    this.cameraController = new CameraController(
      window.innerWidth / Math.max(1, window.innerHeight)
    );
    this.audio = new AudioEngine();

    this.scene.add(this.backdrop.group);
    this.scene.add(this.terrain.group);
    this.scene.add(this.world.group);
    this.scene.add(this.skier.group);
    this.scene.add(this.playerYeti.group);
    this.scene.add(this.playerYeti.effectsGroup);
    this.scene.add(this.yeti.group);
    this.scene.add(this.yeti.effectsGroup);
    this.scene.add(this.intro.group);

    // Attach 1st-person ski tips/poles AND 1st-person Yeti claws directly to the camera
    this.scene.add(this.cameraController.camera);
    this.cameraController.camera.add(this.skier.fpViewGroup);
    this.cameraController.camera.add(this.playerYeti.fpClawsGroup);

    this.input = new InputManager(canvas, {
      onToggleCamera: () => this.toggleCamera(),
      onRestart: () => this.restartRun(true),
      onToggleAudio: () => this.toggleAudio(),
      onSkipIntro: () => {
        if (this.phase === 'intro') {
          this.skipIntro();
        }
      },
      onAnyInteract: () => {
        this.audio.unlock();
        if (this.phase === 'ready') {
          this.startRun();
        }
      },
    });

    window.addEventListener('resize', this.handleResize);

    const params = new URLSearchParams(window.location.search);
    if (params.has('yeti')) {
      this.resetWorld('freestyle', true);
    } else if (params.has('testFeast')) {
      this.resetWorld('yeti', true);
      if (params.get('cam') === 'first') {
        this.cameraController.setMode('first');
      }
      this.skiersCaught = 1;
      this.yetiTimeRemaining += YETI_CATCH_BONUS_SECONDS;
      this.timeBonusSeq++;
      this.timeBonusLabel = `+${YETI_CATCH_BONUS_SECONDS}s`;
      this.playerYeti.startFeast(0, this.terrain);
      for (let i = 0; i < 24; i++) {
        this.step(this.fixedDt);
      }
      this.emitHud();
    } else if (params.has('skipIntro')) {
      this.resetWorld('yeti', true);
    } else {
      this.startOpeningCinematic();
      const introAt = Number(params.get('introAt'));
      if (Number.isFinite(introAt) && introAt > 0) {
        const steps = Math.min(800, Math.round(introAt * 60));
        for (let i = 0; i < steps && this.phase === 'intro'; i++) {
          this.step(this.fixedDt);
        }
      }
    }
  }

  private startOpeningCinematic(): void {
    this.mode = 'yeti';
    this.phase = 'intro';
    this.elapsedTime = 0;
    this.hitStopTimer = 0;
    this.yetiTimeRemaining = YETI_HUNT_START_SECONDS;
    this.hungryRumblePlayed = false;
    this.skiersCaught = 0;

    this.terrain.reset();
    // Pre-populate the mountain in Snemand hunt mode so fleeing skiers are already ahead during the orbit!
    this.world.reset('yeti');
    this.skier.reset(this.terrain);
    this.skier.group.visible = false;
    this.skier.fpViewGroup.visible = false;
    this.playerYeti.reset(this.terrain, false);
    this.yeti.reset();
    this.intro.start(this.terrain);
    this.syncSunToActivePlayer();
    this.applyAtmosphereMood(this.intro.mood);
    this.backdrop.update(0, this.terrain.getHeightAt(0, 0), 0, this.simTime, this.intro.mood);
    this.emitHud();
  }

  /**
   * Seamless zero-cut handoff from the end of Beat 5 orbit directly into playable Snemand Hunt!
   */
  private handoffIntroToYetiHunt(): void {
    this.mode = 'yeti';
    this.phase = 'skiing';
    this.elapsedTime = 0;
    this.yetiTimeRemaining = YETI_HUNT_START_SECONDS;
    this.hungryRumblePlayed = false;
    this.skiersCaught = 0;

    this.skier.group.visible = false;
    this.skier.fpViewGroup.visible = false;
    this.playerYeti.reset(this.terrain, true);
    this.playerYeti.speed = 20;
    this.playerYeti.setFirstPersonVisibility(this.cameraController.mode === 'first', true);

    this.cameraController.handoffFrom(this.intro.camPos, this.intro.camLook);
    this.emitHud();
  }

  public skipIntro(): void {
    if (this.phase !== 'intro') return;
    this.audio.unlock();
    this.intro.finishIntoBackdrop();
    this.handoffIntroToYetiHunt();
    this.cameraController.reset(this.playerYeti);
  }

  private handleResize = (): void => {
    const w = window.innerWidth;
    const h = Math.max(1, window.innerHeight);
    this.renderer.setSize(w, h, false);
    const activeBoosting = this.mode === 'yeti' ? this.playerYeti.boosting : this.skier.boosting;
    this.cameraController.updateResponsiveFov(w / h, activeBoosting, 0);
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
    this.intro.stop();
    this.mode = mode;
    this.resetWorld(mode, true);
  }

  public startRun(): void {
    this.audio.unlock();
    if (this.phase === 'ready') {
      this.phase = 'skiing';
      if (this.mode === 'yeti') {
        this.playerYeti.speed = 18;
      } else {
        this.skier.speed = 11;
      }
      this.emitHud();
    }
  }

  public restartRun(autoStart = true): void {
    this.audio.unlock();
    this.intro.stop();
    this.resetWorld(this.mode, autoStart);
  }

  public toggleCamera(): CameraMode {
    const next = this.cameraController.toggleMode();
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
   * Triggers AI Yeti immediately in skier modes for testing/demo inspection.
   */
  public triggerYetiNow(): void {
    if (this.mode === 'yeti') return;
    if (this.phase === 'intro') this.skipIntro();
    if (this.phase !== 'skiing') this.startRun();
    if (this.yeti.state === 'dormant') {
      this.yeti.spawnAmbush(this.skier, this.terrain, this.world, (pan) => {
        this.audio.playYetiRoar(pan);
        this.cameraController.addShake(0.6);
      });
    }
  }

  private resetWorld(mode: GameMode, autoStart: boolean): void {
    this.mode = mode;
    this.phase = autoStart ? 'skiing' : 'ready';
    this.elapsedTime = 0;
    this.yetiTimeRemaining = YETI_HUNT_START_SECONDS;
    this.hungryRumblePlayed = false;
    this.styleScore = 0;
    this.skiersCaught = 0;
    this.gatesPassed = 0;
    this.gatesMissed = 0;
    this.penaltySeconds = 0;
    this.endModalDelay = 0;
    this.endModalShown = false;

    const isYetiMode = mode === 'yeti';
    this.terrain.reset();
    this.world.reset(mode);
    this.skier.reset(this.terrain);
    this.playerYeti.reset(this.terrain, isYetiMode);
    this.yeti.reset();

    if (isYetiMode) {
      this.skier.group.visible = false;
      this.skier.fpViewGroup.visible = false;
      this.playerYeti.setFirstPersonVisibility(this.cameraController.mode === 'first', true);
      if (autoStart) {
        this.playerYeti.speed = 18;
      }
      this.cameraController.reset(this.playerYeti);
    } else {
      this.playerYeti.setFirstPersonVisibility(false, false);
      const yetiParam = Number(new URLSearchParams(window.location.search).get('yeti'));
      if (Number.isFinite(yetiParam) && yetiParam > 0) {
        this.yeti.nextTriggerDist = yetiParam;
      }
      if (autoStart) {
        this.skier.speed = 11;
      }
      this.cameraController.reset(this.skier);
    }

    this.hitStopTimer = 0;
    this.syncSunToActivePlayer();
    this.applyAtmosphereMood(0);
    const p = this.getActivePlayerPos();
    this.backdrop.update(p.x, p.y, p.z, this.simTime, 0);
    this.emitHud();
  }

  private getActivePlayerPos(): { x: number; y: number; z: number } {
    return this.mode === 'yeti' ? this.playerYeti : this.skier;
  }

  private syncSunToActivePlayer(): void {
    const p = this.getActivePlayerPos();
    this.sunLight.position.set(p.x + 26, p.y + 42, p.z + 18);
    this.sunTarget.position.set(p.x, p.y - 4, p.z - 14);
    this.sunTarget.updateMatrixWorld();
  }

  private applyAtmosphereMood(mood: number): void {
    if (mood < 0) {
      const k = Math.min(1, -mood);
      this.sunLight.color.copy(this.sunDayColor).lerp(this.sunMorningColor, k);
      this.fog.color.copy(this.fogDayColor).lerp(this.fogMorningColor, k);
    } else {
      const k = Math.min(1, mood);
      this.sunLight.color.copy(this.sunDayColor).lerp(this.sunFuryColor, k);
      this.fog.color.copy(this.fogDayColor).lerp(this.fogFuryColor, k);
    }
  }

  private step(dt: number): void {
    this.simTime += dt;
    const inputState = this.input.sample();

    if (this.phase === 'intro') {
      this.intro.update(
        dt,
        this.cameraController.camera,
        this.terrain,
        this.world,
        this.audio,
        () => {
          this.handoffIntroToYetiHunt();
        }
      );

      // Subtle cinematic FOV breathing during intro
      const aspect = window.innerWidth / Math.max(1, window.innerHeight);
      const portraitBoost = aspect < 1 ? Math.min(18, (1 - aspect) * 28) : 0;
      const desiredFov = 56 + portraitBoost + this.intro.fovOffset;
      this.cameraController.camera.aspect = aspect;
      this.cameraController.camera.fov += (desiredFov - this.cameraController.camera.fov) * 0.14;
      this.cameraController.camera.updateProjectionMatrix();

      const oy = this.terrain.getHeightAt(0, 0);
      this.world.update(dt, 0, oy, 0, this.simTime);
      this.syncSunToActivePlayer();
      this.applyAtmosphereMood(this.intro.mood);
      this.backdrop.update(0, oy, 0, this.simTime, this.intro.mood);

      this.hudEmitTimer += dt;
      if (this.hudEmitTimer >= 0.05) {
        this.hudEmitTimer = 0;
        this.emitHud();
      }
      return;
    }

    // Brief tactile arcade hit-stop freeze on heavy catches, tree smashes & crashes
    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - dt);
      return;
    }

    if (this.mode === 'yeti') {
      this.stepYetiHuntMode(dt, inputState);
      return;
    }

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
        },
        onLand: (clean, bonus) => {
          if (clean) {
            this.cameraController.addShake(0.22);
            this.world.emitBurst(this.skier.x, this.skier.y + 0.1, this.skier.z, 10, 0xf8fbff, 6, 4, 1.0);
            if (bonus > 0) {
              this.styleScore += bonus;
            }
          }
        },
        onCrash: () => {
          this.handleSkierCrash();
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
        onRoar: (pan) => {
          this.audio.playYetiRoar(pan);
          this.cameraController.addShake(0.65);
        },
        onLaugh: (proximity, pan, isVictory) => {
          this.audio.playYetiEvilLaugh(proximity, pan, isVictory);
          if (proximity > 0.35) {
            this.cameraController.addShake(proximity * 0.25);
          }
        },
        onGrowl: (proximity, pan) => {
          this.audio.playYetiGrowl(proximity, pan);
        },
        onStomp: (proximity, pan) => {
          this.audio.playYetiStomp(proximity, pan);
          if (proximity > 0.2) {
            this.cameraController.addShake(proximity * 0.3);
          }
        },
        onStubToe: (pan) => {
          this.audio.playYetiOuch(pan);
        },
        onSneeze: (pan) => {
          this.audio.playYetiSneeze(pan);
        },
        onExhausted: (pan) => {
          this.audio.playYetiSigh(pan);
        },
        onCatchSkier: (pan) => {
          this.phase = 'eaten';
          this.endModalDelay = 3.2;
          this.endModalShown = false;
          this.cameraController.addShake(0.85);
          this.audio.playSkierScream(0, true);
          this.audio.playYetiRoar(pan);
          this.saveBestScore();
          this.emitHud();
        },
        onChomp: (pan) => {
          this.audio.playChomp(pan);
        },
        onOutran: () => {
          this.styleScore += 500;
          this.audio.playTrick(5);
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
      // Continue animating the Yeti chomping, teabagging, evil victory laugh, and joyful hops!
      this.yeti.update(dt, this.skier, this.terrain, this.world, {
        onRoar: () => {},
        onLaugh: (proximity, pan, isVictory) =>
          this.audio.playYetiEvilLaugh(proximity, pan, isVictory),
        onGrowl: () => {},
        onStomp: () => {},
        onCatchSkier: () => {},
        onChomp: (pan) => this.audio.playChomp(pan),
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

    // Always keep terrain, snow, lift chairs, backdrop, and particles alive
    this.terrain.update(this.skier.x, this.skier.z);
    this.world.update(dt, this.skier.x, this.skier.y, this.skier.z, this.simTime);
    this.syncSunToActivePlayer();
    const yetiThreat = this.yeti.getThreatLevel(this.skier);
    this.applyAtmosphereMood(yetiThreat * 0.45);
    this.backdrop.update(this.skier.x, this.skier.y, this.skier.z, this.simTime, yetiThreat * 0.45);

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
      yetiThreat,
      this.phase === 'eaten'
    );

    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.065) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }
  }

  /**
   * Alternative Mode: Player IS Den afskyelige snemand hunting down fleeing skiers!
   */
  private stepYetiHuntMode(dt: number, inputState: ReturnType<InputManager['sample']>): void {
    const isFeasting = this.phase === 'skiing' && this.playerYeti.feasting;

    if (this.phase === 'skiing') {
      if (isFeasting) {
        // Hunt countdown & fleeing skiers PAUSE while Snemand feasts and gives you a chance to mock!
        this.playerYeti.updateFeast(dt, inputState, this.terrain, this.world, {
          onChomp: () => {
            this.audio.playChomp(0);
            this.cameraController.addShake(0.32);
          },
          onSwallow: () => {
            this.audio.playYetiEvilLaugh(0.95, 0, true);
          },
          onFeastMockBonus: () => {
            this.yetiTimeRemaining += YETI_MOCK_BONUS_SECONDS;
            this.timeBonusSeq++;
            this.timeBonusLabel = `+${YETI_MOCK_BONUS_SECONDS}s HÅN!`;
            this.audio.playYetiGloatLaugh(0);
            this.audio.playGate(true);
            this.cameraController.addShake(0.38);
            this.emitHud();
          },
          onGloatLaugh: () => {
            this.audio.playYetiGloatLaugh(0);
          },
          onFeastEnd: () => {
            this.emitHud();
          },
        });
      } else {
        this.elapsedTime += dt;
        this.yetiTimeRemaining = Math.max(0, this.yetiTimeRemaining - dt);

        if (!this.hungryRumblePlayed && this.yetiTimeRemaining < 15 && this.skiersCaught === 0) {
          this.hungryRumblePlayed = true;
          this.audio.playTummyRumble();
        }

        this.playerYeti.update(dt, inputState, this.terrain, this.world, {
          onPounce: () => {
            this.audio.playYetiRoar(0);
            this.cameraController.addShake(0.32);
          },
          onLand: () => {
            this.audio.playYetiStomp(0.9, 0);
            this.cameraController.addShake(0.45);
          },
          onStomp: () => {
            this.audio.playYetiStomp(0.42, 0);
          },
          onSprintLaugh: () => {
            this.audio.playYetiEvilLaugh(0.85, 0, false);
          },
          onGloatLaugh: () => {
            this.audio.playYetiGloatLaugh(0);
          },
          onStubToe: () => {
            this.audio.playYetiOuch(0);
            this.cameraController.addShake(0.36);
          },
          onSneeze: () => {
            this.audio.playYetiSneeze(0);
            this.cameraController.addShake(0.2);
          },
          onSmashTree: () => {
            this.audio.playCrash();
            this.cameraController.addShake(0.26);
            this.hitStopTimer = Math.max(this.hitStopTimer, 0.022);
          },
        });

        this.checkYetiHuntCaptures();

        // Invisible floating-origin rebase every 800m
        if (this.playerYeti.z < REBASE_THRESHOLD_Z) {
          const deltaZ = -REBASE_THRESHOLD_Z;
          const deltaY = this.terrain.rebase(deltaZ);
          this.world.rebase(deltaZ, deltaY);
          this.playerYeti.rebase(deltaZ, deltaY);
          this.cameraController.rebase(deltaZ, deltaY);
        }

        if (this.yetiTimeRemaining <= 0) {
          this.phase = 'finished';
          this.saveBestScore();
          if (this.skiersCaught <= 1) {
            this.playerYeti.enterSadHungryPose();
            this.audio.playTummyRumble();
            this.audio.playYetiSigh(0);
          } else {
            this.audio.playYetiEvilLaugh(1, 0, true);
          }
          const snap = this.buildSnapshot();
          this.emitHud();
          this.callbacks.onRunEnd(snap, 'finished');
        }
      }
    }

    this.terrain.update(this.playerYeti.x, this.playerYeti.z);
    this.intro.updateBackdrop(this.simTime, this.playerYeti.z);
    this.world.update(
      dt,
      this.playerYeti.x,
      this.playerYeti.y,
      this.playerYeti.z,
      this.simTime,
      (pan) => this.audio.playSkierScream(pan, false),
      this.playerYeti.feasting
    );
    this.syncSunToActivePlayer();
    this.applyAtmosphereMood(0);
    this.backdrop.update(this.playerYeti.x, this.playerYeti.y, this.playerYeti.z, this.simTime, 0);

    this.audio.updateSkiBeds(
      this.playerYeti.speed / 34,
      0.2,
      this.playerYeti.airborne,
      this.phase === 'skiing' && !this.playerYeti.feasting
    );

    this.cameraController.updateForPlayerYeti(dt, this.playerYeti);

    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.065) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }
  }

  private checkYetiHuntCaptures(): void {
    const yx = this.playerYeti.x;
    const yz = this.playerYeti.z;
    const grabRadius = this.playerYeti.airborne ? 3.35 : 2.65;
    const grabRadSq = grabRadius * grabRadius;

    for (const rival of this.world.rivals) {
      if (!rival.active) continue;
      const dx = rival.x - yx;
      const dz = rival.z - yz;
      if (dx * dx + dz * dz <= grabRadSq) {
        rival.active = false;
        rival.group.visible = false;
        this.skiersCaught++;
        this.yetiTimeRemaining += YETI_CATCH_BONUS_SECONDS;
        this.timeBonusSeq++;
        this.timeBonusLabel = `+${YETI_CATCH_BONUS_SECONDS}s`;
        this.playerYeti.startFeast(rival.paletteIndex, this.terrain);
        this.cameraController.addShake(0.55);
        this.hitStopTimer = 0.045;
        const pan = Math.max(-0.6, Math.min(0.6, dx / 8));
        this.audio.playSkierScream(pan, true);
        this.audio.playGate(true);
        // Burst of flying skis, winter gear, and snow!
        const ry = this.terrain.getHeightAt(rival.x, rival.z);
        this.world.emitBurst(rival.x, ry + 1.2, rival.z, 14, 0xe63946, 8, 8, 1.0);
        this.world.emitBurst(rival.x, ry + 1.1, rival.z, 14, 0xfacc15, 7, 7, 0.9);
        this.world.emitBurst(rival.x, ry + 0.8, rival.z, 12, 0xf8fafc, 8, 6, 1.1);
        this.emitHud();
        break;
      }
    }

    // Dogs scatter and leave yellow snow in terror when the Yeti stomps past!
    for (const dog of this.world.dogs) {
      if (!dog.active || dog.hitCooldown > 0) continue;
      const dx = dog.x - yx;
      const dz = dog.z - yz;
      if (dx * dx + dz * dz < 3.4 * 3.4) {
        dog.hitCooldown = 3.0;
        this.audio.playDogBark();
        this.terrain.addYellowSnow(dog.x, dog.z);
        this.world.emitBurst(dog.x, this.playerYeti.y + 0.4, dog.z, 8, 0xf4d03f, 5, 4, 0.9);
      }
    }
  }

  private handleSkierCrash(): void {
    this.styleScore = Math.max(0, this.styleScore - 40);
    this.audio.playCrash();
    this.cameraController.addShake(0.55);
    this.hitStopTimer = 0.045;
    this.world.emitBurst(this.skier.x, this.skier.y + 0.5, this.skier.z, 14, 0xf8fbff, 8, 6, 1.1);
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
        }
        continue;
      }

      // Solid impact!
      if (this.skier.crash()) {
        this.handleSkierCrash();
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
        } else {
          dog.hitCooldown = 2.5;
          this.audio.playDogBark();
          this.terrain.addYellowSnow(dog.x, dog.z);
          this.world.emitBurst(dog.x, this.skier.y + 0.4, dog.z, 10, 0xf4d03f, 5, 4, 0.9);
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
        } else if (this.skier.crash()) {
          rival.hitCooldown = 2;
          this.handleSkierCrash();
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
        } else {
          gate.missed = true;
          this.gatesMissed++;
          this.penaltySeconds += 5;
          this.audio.playGate(false);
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
      } else if (this.mode === 'yeti') {
        const prev = Number(localStorage.getItem(key) || '0');
        if (this.skiersCaught > prev) localStorage.setItem(key, String(this.skiersCaught));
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
      if (this.mode === 'freestyle') return `${raw} pt`;
      if (this.mode === 'yeti') return `${raw} ædt`;
      return `${Number(raw).toFixed(1).replace('.', ',')}s`;
    } catch {
      return '—';
    }
  }

  public buildSnapshot(): HudSnapshot {
    const isYetiMode = this.mode === 'yeti';
    const isFeasting = isYetiMode && this.playerYeti.feasting;
    const activeZ = isYetiMode ? this.playerYeti.z : this.skier.z;
    const distance = Math.round(this.terrain.getDistanceMeters(activeZ));
    const yetiActive =
      !isYetiMode && (this.yeti.state === 'ambush' || this.yeti.state === 'chasing');
    const speedKmh = isFeasting
      ? 0
      : Math.round((isYetiMode ? this.playerYeti.speed : this.skier.speed) * 3.6);
    const boosting = !isFeasting && (isYetiMode ? this.playerYeti.boosting : this.skier.boosting);
    const speedEffect =
      this.phase === 'skiing' && !isFeasting
        ? Math.min(1, Math.max(0, (speedKmh - 96) / 36) * (boosting ? 1 : 0.45))
        : 0;

    return {
      phase: this.phase,
      introPlaying: this.phase === 'intro',
      introLetterbox: this.phase === 'intro' ? this.intro.letterboxAmount : 0,
      mode: this.mode,
      cameraMode: this.cameraController.mode,
      distance,
      time: isYetiMode ? this.yetiTimeRemaining : this.elapsedTime + this.penaltySeconds,
      speedKmh,
      speedEffect,
      styleScore: this.styleScore,
      skiersCaught: this.skiersCaught,
      gatesPassed: this.gatesPassed,
      gatesTotal: this.world.getSlalomTotalGates(),
      gatesMissed: this.gatesMissed,
      penaltySeconds: this.penaltySeconds,
      airborne: isYetiMode ? this.playerYeti.airborne : this.skier.airborne,
      boosting,
      gloating: isYetiMode ? this.playerYeti.gloating : false,
      feasting: isFeasting,
      feastMocked: isFeasting && this.playerYeti.feastMocked,
      timeBonusSeq: this.timeBonusSeq,
      timeBonusLabel: this.timeBonusLabel,
      yetiActive,
      yetiDistance: yetiActive ? Math.round(this.yeti.getDistanceTo(this.skier)) : 0,
      yetiThreat: yetiActive ? this.yeti.getThreatLevel(this.skier) : 0,
      yetiSoundPulse: yetiActive ? this.yeti.soundPulse : 0,
      yetiVocalizing: yetiActive ? this.yeti.vocalState : 'none',
      yetiSurvivedCount: this.yeti.survivedCount,
      bestScoreLabel: this.getBestScoreLabel(),
    };
  }

  private emitHud(): void {
    this.callbacks.onHudUpdate(this.buildSnapshot());
  }
}
