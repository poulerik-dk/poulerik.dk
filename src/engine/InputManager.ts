export interface InputState {
  steer: number; // -1 (hard left) .. +1 (hard right)
  brake: boolean; // braking / snowplow (W / ArrowUp)
  boost: boolean; // Fast mode (F / Shift / Boost button)
  jumpPressed: boolean; // edge-triggered jump, mid-air trick, or Yeti pounce
  glanceBack: boolean; // hold B or Look Back button in 1st person
  gloat: boolean; // hold T/E or HÅN button to gloat/teabag as the Yeti
}

export class InputManager {
  private keys = new Set<string>();
  private mouseSteer = 0;
  private mouseActive = false;

  // Touch drag steering
  private activeTouchId: number | null = null;
  private touchOriginX = 0;
  private touchStartY = 0;
  private touchStartTime = 0;
  private touchSteer = 0;
  private touchMoved = false;

  // Virtual HUD button holds
  private uiBoostHeld = false;
  private uiGlanceHeld = false;
  private uiGloatHeld = false;
  private queuedJump = false;

  // Optional mobile tilt steering
  private tiltEnabled = false;
  private tiltSteer = 0;
  public readonly isTouchDevice: boolean;

  private canvas: HTMLCanvasElement;
  private onToggleCamera?: () => void;
  private onRestart?: () => void;
  private onToggleAudio?: () => void;
  private onSkipIntro?: () => void;
  private onAnyInteract?: () => void;

  constructor(
    canvas: HTMLCanvasElement,
    callbacks: {
      onToggleCamera?: () => void;
      onRestart?: () => void;
      onToggleAudio?: () => void;
      onSkipIntro?: () => void;
      onAnyInteract?: () => void;
    }
  ) {
    this.canvas = canvas;
    this.onToggleCamera = callbacks.onToggleCamera;
    this.onRestart = callbacks.onRestart;
    this.onToggleAudio = callbacks.onToggleAudio;
    this.onSkipIntro = callbacks.onSkipIntro;
    this.onAnyInteract = callbacks.onAnyInteract;
    this.isTouchDevice = 'ontouchstart' in window || navigator.maxTouchPoints > 0;

    this.bindEvents();
  }

  private bindEvents(): void {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);

    // Classic SkiFree mouse steering across the canvas
    this.canvas.addEventListener('mousemove', this.handleMouseMove);
    this.canvas.addEventListener('mousedown', this.handleMouseDown);

    // Mobile touch steering (drag to carve, quick tap or swipe up to jump/trick)
    this.canvas.addEventListener('touchstart', this.handleTouchStart, { passive: false });
    this.canvas.addEventListener('touchmove', this.handleTouchMove, { passive: false });
    this.canvas.addEventListener('touchend', this.handleTouchEnd, { passive: false });
    this.canvas.addEventListener('touchcancel', this.handleTouchEnd, { passive: false });

    window.addEventListener('deviceorientation', this.handleDeviceOrientation);
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    this.onAnyInteract?.();
    const code = e.code;

    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(code)) {
      e.preventDefault();
    }

    if (!this.keys.has(code)) {
      if (code === 'Escape' || code === 'Enter') {
        this.onSkipIntro?.();
      } else if (code === 'Space') {
        this.onSkipIntro?.();
        this.queuedJump = true;
      } else if (code === 'KeyV' || code === 'KeyC') {
        this.onToggleCamera?.();
      } else if (code === 'KeyR') {
        this.onRestart?.();
      } else if (code === 'KeyM') {
        this.onToggleAudio?.();
      }
    }

    if (
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'KeyA' ||
      code === 'KeyD'
    ) {
      this.mouseActive = false;
    }

    this.keys.add(code);
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private handleMouseMove = (e: MouseEvent): void => {
    if (this.isTouchDevice && this.activeTouchId !== null) return;
    const rect = this.canvas.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    // Slight deadzone in center for crisp straight-downhill tucking
    const abs = Math.abs(nx);
    if (abs < 0.06) {
      this.mouseSteer = 0;
    } else {
      const scaled = (abs - 0.06) / 0.72;
      this.mouseSteer = Math.sign(nx) * Math.min(1, scaled);
    }
    this.mouseActive = true;
  };

  private handleMouseDown = (e: MouseEvent): void => {
    if (e.button !== 0) return;
    this.onAnyInteract?.();
    this.queuedJump = true;
  };

  private handleTouchStart = (e: TouchEvent): void => {
    e.preventDefault();
    this.onAnyInteract?.();
    if (this.activeTouchId !== null) return;
    const t = e.changedTouches[0];
    if (!t) return;
    this.activeTouchId = t.identifier;
    this.touchOriginX = t.clientX;
    this.touchStartY = t.clientY;
    this.touchStartTime = performance.now();
    this.touchMoved = false;
    this.mouseActive = false;
  };

  private handleTouchMove = (e: TouchEvent): void => {
    e.preventDefault();
    if (this.activeTouchId === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === this.activeTouchId) {
        const dx = t.clientX - this.touchOriginX;
        const dy = t.clientY - this.touchStartY;
        const maxDrag = Math.min(140, window.innerWidth * 0.28);
        if (Math.abs(dx) > 8 || Math.abs(dy) > 8) {
          this.touchMoved = true;
        }
        // Swipe up triggers jump/trick naturally
        if (dy < -46) {
          this.queuedJump = true;
          this.touchStartY = t.clientY;
        }
        this.touchSteer = Math.max(-1, Math.min(1, dx / maxDrag));
        break;
      }
    }
  };

  private handleTouchEnd = (e: TouchEvent): void => {
    if (this.activeTouchId === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === this.activeTouchId) {
        const elapsed = performance.now() - this.touchStartTime;
        // Quick tap on canvas triggers jump / mid-air trick
        if (!this.touchMoved && elapsed < 240) {
          this.queuedJump = true;
        }
        this.activeTouchId = null;
        this.touchSteer = 0;
        break;
      }
    }
  };

  private handleDeviceOrientation = (e: DeviceOrientationEvent): void => {
    if (!this.tiltEnabled) return;
    const gamma = e.gamma; // left-right tilt in degrees (-90..90)
    if (typeof gamma !== 'number') return;
    const clamped = Math.max(-28, Math.min(28, gamma));
    this.tiltSteer = Math.abs(clamped) < 3 ? 0 : clamped / 26;
  };

  public async toggleTilt(): Promise<boolean> {
    if (!this.tiltEnabled) {
      const devOri = DeviceOrientationEvent as unknown as {
        requestPermission?: () => Promise<'granted' | 'denied'>;
      };
      if (typeof devOri?.requestPermission === 'function') {
        try {
          const res = await devOri.requestPermission();
          if (res !== 'granted') return false;
        } catch {
          return false;
        }
      }
      this.tiltEnabled = true;
    } else {
      this.tiltEnabled = false;
      this.tiltSteer = 0;
    }
    return this.tiltEnabled;
  }

  public isTiltEnabled(): boolean {
    return this.tiltEnabled;
  }

  public setUiBoost(held: boolean): void {
    this.onAnyInteract?.();
    this.uiBoostHeld = held;
  }

  public setUiGlance(held: boolean): void {
    this.uiGlanceHeld = held;
  }

  public setUiGloat(held: boolean): void {
    this.onAnyInteract?.();
    this.uiGloatHeld = held;
  }

  public triggerUiJump(): void {
    this.onAnyInteract?.();
    this.queuedJump = true;
  }

  public sample(): InputState {
    let steer = 0;
    const left = this.keys.has('ArrowLeft') || this.keys.has('KeyA');
    const right = this.keys.has('ArrowRight') || this.keys.has('KeyD');

    if (left && !right) {
      steer = -1;
    } else if (right && !left) {
      steer = 1;
    } else if (this.activeTouchId !== null) {
      steer = this.touchSteer;
    } else if (this.tiltEnabled) {
      steer = this.tiltSteer;
    } else if (this.mouseActive) {
      steer = this.mouseSteer;
    }

    const brake = this.keys.has('ArrowUp') || this.keys.has('KeyW');
    const boost =
      this.uiBoostHeld ||
      this.keys.has('KeyF') ||
      this.keys.has('ShiftLeft') ||
      this.keys.has('ShiftRight') ||
      this.keys.has('ArrowDown') ||
      this.keys.has('KeyS');

    const glanceBack = this.uiGlanceHeld || this.keys.has('KeyB');
    const gloat = this.uiGloatHeld || this.keys.has('KeyT') || this.keys.has('KeyE');
    const jumpPressed = this.queuedJump;
    this.queuedJump = false;

    return {
      steer,
      brake,
      boost,
      jumpPressed,
      glanceBack,
      gloat,
    };
  }
}
