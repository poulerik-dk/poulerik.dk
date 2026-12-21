import { SkiFreeGame } from '../game/SkiFreeGame';
import { CalloutEvent, GameMode, HudSnapshot } from '../types';

export class HudController {
  private readonly distEl = document.getElementById('hud-dist')!;
  private readonly timeEl = document.getElementById('hud-time')!;
  private readonly speedEl = document.getElementById('hud-speed')!;
  private readonly metricLabelEl = document.getElementById('hud-metric-label')!;
  private readonly metricEl = document.getElementById('hud-metric')!;

  private readonly cameraBtn = document.getElementById('btn-camera')!;
  private readonly cameraLabelEl = document.getElementById('camera-label')!;
  private readonly audioBtn = document.getElementById('btn-audio')!;
  private readonly audioLabelEl = document.getElementById('audio-label')!;
  private readonly tiltBtn = document.getElementById('btn-tilt')!;
  private readonly tiltLabelEl = document.getElementById('tilt-label')!;
  private readonly restartBtn = document.getElementById('btn-restart')!;

  private readonly modeBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('.seg-btn'));
  private readonly startBanner = document.getElementById('start-banner')!;
  private readonly startBtn = document.getElementById('btn-start')!;

  private readonly yetiAlert = document.getElementById('yeti-alert')!;
  private readonly yetiDistEl = document.getElementById('yeti-dist')!;
  private readonly yetiBarFill = document.getElementById('yeti-bar-fill')!;
  private readonly glanceBtn = document.getElementById('btn-glance')!;
  private readonly dangerVignette = document.getElementById('danger-vignette')!;
  private readonly calloutStack = document.getElementById('callout-stack')!;

  private readonly endModal = document.getElementById('end-modal')!;
  private readonly endKicker = document.getElementById('end-kicker')!;
  private readonly endTitle = document.getElementById('end-title')!;
  private readonly endTip = document.getElementById('end-tip')!;
  private readonly endDist = document.getElementById('end-dist')!;
  private readonly endTime = document.getElementById('end-time')!;
  private readonly endMetricK = document.getElementById('end-metric-k')!;
  private readonly endMetricV = document.getElementById('end-metric-v')!;
  private readonly endBest = document.getElementById('end-best')!;
  private readonly playAgainBtn = document.getElementById('btn-play-again')!;
  private readonly switchCamEndBtn = document.getElementById('btn-switch-cam-end')!;

  private readonly jumpPad = document.getElementById('btn-jump')!;
  private readonly jumpPadLabel = document.getElementById('jump-pad-label')!;
  private readonly boostPad = document.getElementById('btn-boost')!;
  private readonly footerHint = document.getElementById('footer-hint')!;

  constructor(private readonly game: SkiFreeGame) {
    this.bindControls();
  }

  private bindControls(): void {
    // Show Tilt option on touch devices with orientation support
    if (this.game.input.isTouchDevice && 'DeviceOrientationEvent' in window) {
      this.tiltBtn.hidden = false;
      this.footerHint.textContent = 'Drag to carve · Tap JUMP/TRICK · Hold FAST';
    }

    this.startBtn.addEventListener('click', () => {
      this.startBanner.hidden = true;
      this.game.startRun();
    });

    this.modeBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.mode as GameMode;
        this.modeBtns.forEach((b) => {
          const active = b === btn;
          b.classList.toggle('active', active);
          b.setAttribute('aria-selected', String(active));
        });
        this.startBanner.hidden = true;
        this.endModal.hidden = true;
        this.game.setMode(mode);
      });
    });

    this.cameraBtn.addEventListener('click', () => {
      this.game.toggleCamera();
    });

    this.audioBtn.addEventListener('click', () => {
      const enabled = this.game.toggleAudio();
      this.audioLabelEl.textContent = enabled ? 'SFX ON' : 'SFX OFF';
      this.audioBtn.setAttribute('aria-pressed', String(enabled));
    });

    this.tiltBtn.addEventListener('click', async () => {
      const enabled = await this.game.input.toggleTilt();
      this.tiltLabelEl.textContent = enabled ? 'TILT ON' : 'TILT OFF';
      this.tiltBtn.setAttribute('aria-pressed', String(enabled));
      this.tiltBtn.classList.toggle('chip-active', enabled);
    });

    this.restartBtn.addEventListener('click', () => {
      this.startBanner.hidden = true;
      this.endModal.hidden = true;
      this.game.restartRun(true);
    });

    this.playAgainBtn.addEventListener('click', () => {
      this.endModal.hidden = true;
      this.game.restartRun(true);
    });

    this.switchCamEndBtn.addEventListener('click', () => {
      this.endModal.hidden = true;
      this.game.toggleCamera();
      this.game.restartRun(true);
    });

    // Pointer-safe hold for Glance Back (works for both touch & mouse!)
    const setGlance = (held: boolean) => (e: Event) => {
      e.preventDefault();
      this.game.input.setUiGlance(held);
      this.glanceBtn.classList.toggle('active', held);
    };
    this.glanceBtn.addEventListener('pointerdown', setGlance(true));
    this.glanceBtn.addEventListener('pointerup', setGlance(false));
    this.glanceBtn.addEventListener('pointerleave', setGlance(false));
    this.glanceBtn.addEventListener('pointercancel', setGlance(false));

    // Jump / Trick pad
    this.jumpPad.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.startBanner.hidden = true;
      this.game.input.triggerUiJump();
      this.jumpPad.classList.add('pressed');
    });
    const clearJump = () => this.jumpPad.classList.remove('pressed');
    this.jumpPad.addEventListener('pointerup', clearJump);
    this.jumpPad.addEventListener('pointercancel', clearJump);
    this.jumpPad.addEventListener('pointerleave', clearJump);

    // Fast / Tuck Boost pad (hold)
    const setBoost = (held: boolean) => (e: Event) => {
      e.preventDefault();
      if (held) this.startBanner.hidden = true;
      this.game.input.setUiBoost(held);
      this.boostPad.classList.toggle('pressed', held);
    };
    this.boostPad.addEventListener('pointerdown', setBoost(true));
    this.boostPad.addEventListener('pointerup', setBoost(false));
    this.boostPad.addEventListener('pointerleave', setBoost(false));
    this.boostPad.addEventListener('pointercancel', setBoost(false));
  }

  public update(snap: HudSnapshot): void {
    if (snap.phase !== 'ready') {
      this.startBanner.hidden = true;
    }

    this.distEl.textContent = `${snap.distance}m`;
    this.timeEl.textContent = `${snap.time.toFixed(1)}s`;
    this.speedEl.textContent = `${snap.speedKmh}`;

    if (snap.mode === 'freestyle') {
      this.metricLabelEl.textContent = 'STYLE';
      this.metricEl.textContent = `${snap.styleScore}`;
    } else {
      this.metricLabelEl.textContent = 'GATES';
      this.metricEl.textContent = `${snap.gatesPassed}/${snap.gatesTotal}`;
    }

    this.cameraLabelEl.textContent = snap.cameraMode === 'first' ? '1ST' : '3RD';
    this.cameraBtn.classList.toggle('chip-active', snap.cameraMode === 'first');

    this.jumpPadLabel.textContent = snap.airborne ? 'TRICK!' : 'JUMP';
    this.jumpPad.classList.toggle('trick-ready', snap.airborne);
    this.boostPad.classList.toggle('boosting', snap.boosting);

    // Yeti proximity indicator & danger edge pulse
    this.yetiAlert.hidden = !snap.yetiActive;
    if (snap.yetiActive) {
      this.yetiDistEl.textContent = `${snap.yetiDistance}m`;
      this.yetiBarFill.style.width = `${Math.round(snap.yetiThreat * 100)}%`;
      this.glanceBtn.hidden = snap.cameraMode !== 'first';
    }
    this.dangerVignette.style.opacity = snap.yetiActive
      ? (snap.yetiThreat * 0.85).toFixed(2)
      : '0';
  }

  public pushCallout(ev: CalloutEvent): void {
    const el = document.createElement('div');
    el.className = `callout callout-${ev.tone}`;
    el.textContent = ev.text;
    this.calloutStack.appendChild(el);

    // Keep max 3 simultaneous callouts clean on mobile screens
    while (this.calloutStack.children.length > 3) {
      this.calloutStack.firstElementChild?.remove();
    }

    window.setTimeout(() => {
      el.classList.add('out');
      window.setTimeout(() => el.remove(), 260);
    }, 1550);
  }

  public showRunEnd(snap: HudSnapshot, reason: 'eaten' | 'finished'): void {
    this.endModal.hidden = false;

    if (reason === 'eaten') {
      this.endKicker.textContent = 'CHOMPED!';
      this.endKicker.className = 'modal-kicker danger';
      this.endTitle.textContent = 'The Abominable Snowman got you.';
      this.endTip.textContent =
        snap.yetiSurvivedCount > 0
          ? `You outran ${snap.yetiSurvivedCount} Yeti before getting caught! Hold FAST (F) to survive the next ambush.`
          : 'Classic SkiFree secret: hold FAST (F) at 2,000m to outrun the monster!';
    } else {
      this.endKicker.textContent =
        snap.mode === 'tree_slalom' ? 'TREE SLALOM COMPLETE' : 'SLALOM COMPLETE';
      this.endKicker.className = 'modal-kicker good';
      this.endTitle.textContent =
        snap.gatesMissed === 0
          ? 'Clean sweep! Zero missed gates.'
          : `Finished with ${snap.gatesMissed} missed gate${snap.gatesMissed > 1 ? 's' : ''} (+${snap.penaltySeconds}s).`;
      this.endTip.textContent =
        'Switch to Freestyle to chase big air tricks and face the Yeti at 2,000m.';
    }

    this.endDist.textContent = `${snap.distance}m`;
    this.endTime.textContent = `${snap.time.toFixed(1)}s`;
    if (snap.mode === 'freestyle') {
      this.endMetricK.textContent = 'STYLE';
      this.endMetricV.textContent = `${snap.styleScore}`;
    } else {
      this.endMetricK.textContent = 'GATES';
      this.endMetricV.textContent = `${snap.gatesPassed}/${snap.gatesTotal}`;
    }
    this.endBest.textContent = snap.bestScoreLabel;
    this.switchCamEndBtn.textContent =
      snap.cameraMode === 'first' ? 'TRY 3RD PERSON' : 'TRY 1ST PERSON';
  }
}
