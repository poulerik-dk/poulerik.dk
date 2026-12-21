import { SkiFreeGame } from '../game/SkiFreeGame';
import { GameMode, HudSnapshot } from '../types';

function formatDaSeconds(sec: number): string {
  return `${sec.toFixed(1).replace('.', ',')}s`;
}

export class HudController {
  private readonly telemetryCard = document.getElementById('telemetry-card')!;
  private readonly distEl = document.getElementById('hud-dist')!;
  private readonly timeEl = document.getElementById('hud-time')!;
  private readonly timeBonusEl = document.getElementById('hud-time-bonus')!;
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

  private readonly yetiAlert = document.getElementById('yeti-alert')!;
  private readonly yetiDistEl = document.getElementById('yeti-dist')!;
  private readonly yetiBarFill = document.getElementById('yeti-bar-fill')!;
  private readonly yetiEqBars = Array.from(
    document.querySelectorAll<HTMLElement>('#yeti-sound-eq i')
  );
  private readonly glanceBtn = document.getElementById('btn-glance')!;
  private readonly dangerVignette = document.getElementById('danger-vignette')!;
  private readonly speedLines = document.getElementById('speed-lines')!;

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

  private readonly appEl = document.getElementById('app')!;
  private readonly skipIntroBtn = document.getElementById('btn-skip-intro')!;
  private readonly jumpPad = document.getElementById('btn-jump')!;
  private readonly jumpPadLabel = document.getElementById('jump-pad-label')!;
  private readonly gloatPad = document.getElementById('btn-gloat')!;
  private readonly gloatPadLabel = document.querySelector<HTMLElement>('#btn-gloat .pad-label')!;
  private readonly boostPad = document.getElementById('btn-boost')!;
  private readonly footerHint = document.getElementById('footer-hint')!;

  private lastMetricVal = 0;
  private lastTimeBonusSeq = 0;

  constructor(private readonly game: SkiFreeGame) {
    this.bindControls();
  }

  private triggerPop(el: HTMLElement, className: string): void {
    el.classList.remove(className);
    void el.offsetWidth;
    el.classList.add(className);
  }

  private bindControls(): void {
    if (this.game.input.isTouchDevice && 'DeviceOrientationEvent' in window) {
      this.tiltBtn.hidden = false;
      this.footerHint.textContent = 'Træk for at styre · Tryk HOP/TRICK · Hold FART';
    }

    this.skipIntroBtn.addEventListener('click', () => {
      this.game.skipIntro();
    });

    this.modeBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.mode as GameMode;
        this.modeBtns.forEach((b) => {
          const active = b === btn;
          b.classList.toggle('active', active);
          b.setAttribute('aria-selected', String(active));
        });
        this.endModal.hidden = true;
        this.game.setMode(mode);
      });
    });

    this.cameraBtn.addEventListener('click', () => {
      this.game.toggleCamera();
    });

    this.audioBtn.addEventListener('click', () => {
      const enabled = this.game.toggleAudio();
      this.audioLabelEl.textContent = enabled ? 'LYD TIL' : 'LYD FRA';
      this.audioBtn.setAttribute('aria-pressed', String(enabled));
    });

    this.tiltBtn.addEventListener('click', async () => {
      const enabled = await this.game.input.toggleTilt();
      this.tiltLabelEl.textContent = enabled ? 'VIP TIL' : 'VIP FRA';
      this.tiltBtn.setAttribute('aria-pressed', String(enabled));
      this.tiltBtn.classList.toggle('chip-active', enabled);
    });

    this.restartBtn.addEventListener('click', () => {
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

    const setGlance = (held: boolean) => (e: Event) => {
      e.preventDefault();
      this.game.input.setUiGlance(held);
      this.glanceBtn.classList.toggle('active', held);
    };
    this.glanceBtn.addEventListener('pointerdown', setGlance(true));
    this.glanceBtn.addEventListener('pointerup', setGlance(false));
    this.glanceBtn.addEventListener('pointerleave', setGlance(false));
    this.glanceBtn.addEventListener('pointercancel', setGlance(false));

    this.jumpPad.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.game.input.triggerUiJump();
      this.jumpPad.classList.add('pressed');
    });
    const clearJump = () => this.jumpPad.classList.remove('pressed');
    this.jumpPad.addEventListener('pointerup', clearJump);
    this.jumpPad.addEventListener('pointercancel', clearJump);
    this.jumpPad.addEventListener('pointerleave', clearJump);

    const setGloat = (held: boolean) => (e: Event) => {
      e.preventDefault();
      this.game.input.setUiGloat(held);
      this.gloatPad.classList.toggle('pressed', held);
    };
    this.gloatPad.addEventListener('pointerdown', setGloat(true));
    this.gloatPad.addEventListener('pointerup', setGloat(false));
    this.gloatPad.addEventListener('pointerleave', setGloat(false));
    this.gloatPad.addEventListener('pointercancel', setGloat(false));

    const setBoost = (held: boolean) => (e: Event) => {
      e.preventDefault();
      this.game.input.setUiBoost(held);
      this.boostPad.classList.toggle('pressed', held);
    };
    this.boostPad.addEventListener('pointerdown', setBoost(true));
    this.boostPad.addEventListener('pointerup', setBoost(false));
    this.boostPad.addEventListener('pointerleave', setBoost(false));
    this.boostPad.addEventListener('pointercancel', setBoost(false));
  }

  public update(snap: HudSnapshot): void {
    this.appEl.classList.toggle('intro-active', snap.introPlaying);
    this.appEl.style.setProperty('--letterbox', snap.introLetterbox.toFixed(3));
    this.skipIntroBtn.hidden = !snap.introPlaying;

    for (const btn of this.modeBtns) {
      const active = btn.dataset.mode === snap.mode;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    }

    this.distEl.textContent = `${snap.distance}m`;
    this.timeEl.textContent = formatDaSeconds(snap.time);
    this.speedEl.textContent = `${snap.speedKmh}`;

    const lowYetiTime = snap.mode === 'yeti' && snap.phase === 'skiing' && !snap.feasting && snap.time <= 10;
    this.timeEl.classList.toggle('urgent', lowYetiTime);
    this.telemetryCard.classList.toggle('feast-paused', snap.feasting);

    let currentMetric = 0;
    if (snap.mode === 'freestyle') {
      this.metricLabelEl.textContent = 'STIL';
      this.metricEl.textContent = `${snap.styleScore}`;
      currentMetric = snap.styleScore;
    } else if (snap.mode === 'yeti') {
      this.metricLabelEl.textContent = 'ÆDT';
      this.metricEl.textContent = `${snap.skiersCaught}`;
      currentMetric = snap.skiersCaught;
    } else {
      this.metricLabelEl.textContent = 'PORTE';
      this.metricEl.textContent = `${snap.gatesPassed}/${snap.gatesTotal}`;
      currentMetric = snap.gatesPassed;
    }

    if (currentMetric > this.lastMetricVal && snap.phase === 'skiing') {
      this.triggerPop(this.metricEl, 'pop');
    }
    if (snap.timeBonusSeq > this.lastTimeBonusSeq && snap.timeBonusLabel) {
      this.timeBonusEl.textContent = snap.timeBonusLabel;
      this.timeBonusEl.classList.toggle('mock-bonus', snap.timeBonusLabel.includes('HÅN'));
      this.triggerPop(this.timeBonusEl, 'show');
      this.triggerPop(this.timeEl, 'bonus-flash');
    }
    this.lastMetricVal = currentMetric;
    this.lastTimeBonusSeq = snap.timeBonusSeq;

    this.cameraLabelEl.textContent = snap.cameraMode === 'first' ? '1.' : '3.';
    this.cameraBtn.classList.toggle('chip-active', snap.cameraMode === 'first');

    if (snap.mode === 'yeti') {
      this.jumpPadLabel.textContent = 'SPRING';
      this.jumpPad.classList.toggle('trick-ready', snap.airborne);
      this.gloatPad.hidden = false;
      this.gloatPad.classList.toggle('gloating', snap.gloating);
      this.gloatPad.classList.toggle('mock-invite', snap.feasting && !snap.feastMocked);
      this.gloatPadLabel.textContent = snap.feasting && !snap.feastMocked ? 'HÅN +1s' : 'HÅN';
      this.footerHint.textContent = this.game.input.isTouchDevice
        ? 'Træk for at styre · Tryk SPRING · Hold HÅN / FART'
        : 'V: 1./3. pers · Space: spring · T: hån/teabag · F: fart';
    } else {
      this.jumpPadLabel.textContent = snap.airborne ? 'TRICK!' : 'HOP';
      this.jumpPad.classList.toggle('trick-ready', snap.airborne);
      this.gloatPad.hidden = true;
      this.gloatPad.classList.remove('gloating', 'mock-invite');
      this.gloatPadLabel.textContent = 'HÅN';
      this.footerHint.textContent = this.game.input.isTouchDevice
        ? 'Træk for at styre · Tryk HOP/TRICK · Hold FART'
        : 'V: 1./3. pers · F: fart · Space: hop/trick';
    }
    this.boostPad.classList.toggle('boosting', snap.boosting);

    // Eneste aktive banner: Den afskyelige snemand + visuel lyd-nærhedsmåler
    this.yetiAlert.hidden = !snap.yetiActive;
    if (snap.yetiActive) {
      this.yetiDistEl.textContent = `${snap.yetiDistance}m`;
      this.yetiBarFill.style.width = `${Math.round(snap.yetiThreat * 100)}%`;
      this.glanceBtn.hidden = snap.cameraMode !== 'first';
      this.yetiAlert.classList.toggle('vocal-laugh', snap.yetiVocalizing === 'laugh');
      this.yetiAlert.classList.toggle('vocal-roar', snap.yetiVocalizing === 'roar');

      const nowSec = performance.now() * 0.015;
      const energy = Math.min(1, snap.yetiThreat * 0.55 + snap.yetiSoundPulse * 0.85);
      const weights = [0.65, 0.92, 1.0, 0.88, 0.6];
      for (let i = 0; i < this.yetiEqBars.length; i++) {
        const wave = 0.55 + 0.45 * Math.sin(nowSec + i * 1.4);
        const h = Math.max(0.18, Math.min(1, (0.14 + energy * 0.92) * weights[i] * wave));
        this.yetiEqBars[i].style.transform = `scaleY(${h.toFixed(2)})`;
        this.yetiEqBars[i].style.background =
          snap.yetiSoundPulse > 0.65 || snap.yetiThreat > 0.72 ? '#ffffff' : '#fde047';
      }
    } else {
      this.yetiAlert.classList.remove('vocal-laugh', 'vocal-roar');
    }

    const vignetteStrength = snap.yetiActive
      ? Math.min(0.95, snap.yetiThreat * 0.55 + snap.yetiSoundPulse * 0.42)
      : 0;
    this.dangerVignette.style.opacity = vignetteStrength.toFixed(2);
    this.speedLines.style.opacity = snap.speedEffect.toFixed(2);
  }

  public showRunEnd(snap: HudSnapshot, reason: 'eaten' | 'finished'): void {
    this.endModal.hidden = false;

    const mockingSkierPlurals = [
      'ski-dderikker',
      'blærede ski-dderikker',
      'klodsede ski-lømler',
      'pivede ski-skvat',
      'klynkende ski-snobber',
      'fartblinde piste-bøller',
      'paniske piste-pjok',
      'skræmte ski-tosser',
    ];
    const mockingSkierVerbs = ['åd', 'guffede', 'hapsede', 'slugte', 'nappede', 'fortærede'];
    const mockingSkierSingulars = [
      'lille ski-dderik',
      'blærede ski-snob',
      'klodsede ski-lømmel',
      'pivede piste-pjok',
      'lille ski-skvat',
    ];

    if (snap.mode === 'yeti') {
      if (snap.skiersCaught <= 1) {
        this.endKicker.hidden = false;
        this.endKicker.textContent = 'SULTEN SNEMAND...';
        this.endKicker.className = 'modal-kicker danger';
        this.endTitle.textContent =
          snap.skiersCaught === 0
            ? 'Den afskyelige snemand går sulten i seng.'
            : 'Kun 1 lille bid — stadig sulten...';
        this.endTip.textContent = '';
        this.endTip.hidden = true;
      } else {
        this.endKicker.hidden = true;
        this.endKicker.textContent = '';
        const verb = mockingSkierVerbs[Math.floor(Math.random() * mockingSkierVerbs.length)];
        const noun = mockingSkierPlurals[Math.floor(Math.random() * mockingSkierPlurals.length)];
        this.endTitle.textContent = `Du ${verb} ${snap.skiersCaught} ${noun}!`;
        this.endTip.textContent = 'Den afskyelige lille snemand er stolt af sin far!';
        this.endTip.hidden = false;
      }
    } else if (reason === 'eaten') {
      this.endKicker.hidden = false;
      this.endKicker.textContent = 'HAPS!';
      this.endKicker.className = 'modal-kicker danger';
      const jab = mockingSkierSingulars[Math.floor(Math.random() * mockingSkierSingulars.length)];
      this.endTitle.textContent = `Den afskyelige snemand åd dig, din ${jab}.`;
      if (snap.yetiSurvivedCount > 0) {
        this.endTip.textContent = `Du løb fra ${snap.yetiSurvivedCount} ${snap.yetiSurvivedCount === 1 ? 'snemand' : 'snemænd'}, før du blev fanget!`;
        this.endTip.hidden = false;
      } else {
        this.endTip.textContent = '';
        this.endTip.hidden = true;
      }
    } else {
      this.endKicker.hidden = false;
      this.endKicker.textContent =
        snap.mode === 'tree_slalom' ? 'TRÆSLALOM GENNEMFØRT' : 'SLALOM GENNEMFØRT';
      this.endKicker.className = 'modal-kicker good';
      this.endTitle.textContent =
        snap.gatesMissed === 0
          ? 'Fejlfri tur! Ingen missede porte.'
          : `I mål med ${snap.gatesMissed} ${snap.gatesMissed === 1 ? 'misset port' : 'missede porte'} (+${snap.penaltySeconds}s).`;
      this.endTip.textContent = '';
      this.endTip.hidden = true;
    }

    this.endDist.textContent = `${snap.distance}m`;
    this.endTime.textContent = formatDaSeconds(snap.time);
    if (snap.mode === 'freestyle') {
      this.endMetricK.textContent = 'STIL';
      this.endMetricV.textContent = `${snap.styleScore}`;
    } else if (snap.mode === 'yeti') {
      this.endMetricK.textContent = 'ÆDT';
      this.endMetricV.textContent = `${snap.skiersCaught}`;
    } else {
      this.endMetricK.textContent = 'PORTE';
      this.endMetricV.textContent = `${snap.gatesPassed}/${snap.gatesTotal}`;
    }
    this.endBest.textContent = snap.bestScoreLabel;
    this.switchCamEndBtn.textContent =
      snap.cameraMode === 'first' ? 'PRØV 3. PERSON' : 'PRØV 1. PERSON';
  }
}
