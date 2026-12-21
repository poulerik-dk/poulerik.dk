/**
 * Procedural Web Audio synthesizer for SkiFree 3D.
 * Zero external audio assets — unlocks cleanly on first user gesture.
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;
  private noiseBuffer: AudioBuffer | null = null;

  // Continuous alpine wind + carving snow bed
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private carveGain: GainNode | null = null;
  private carveFilter: BiquadFilterNode | null = null;
  private startedLoop = false;

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setEnabled(flag: boolean): void {
    this.enabled = flag;
    if (!this.enabled && this.windGain && this.carveGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.windGain.gain.setTargetAtTime(0, now, 0.06);
      this.carveGain.gain.setTargetAtTime(0, now, 0.06);
    }
  }

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    if (!this.startedLoop && this.ctx && this.noiseBuffer) {
      this.setupContinuousBeds();
    }
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private setupContinuousBeds(): void {
    if (!this.ctx || !this.noiseBuffer) return;
    this.startedLoop = true;

    // Wind rush
    const windSrc = this.ctx.createBufferSource();
    windSrc.buffer = this.noiseBuffer;
    windSrc.loop = true;

    const windFilter = this.ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 380;
    windFilter.Q.value = 0.8;

    const windGain = this.ctx.createGain();
    windGain.gain.value = 0;

    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(this.ctx.destination);
    windSrc.start();

    this.windFilter = windFilter;
    this.windGain = windGain;

    // Carving crisp snow scrape
    const carveSrc = this.ctx.createBufferSource();
    carveSrc.buffer = this.noiseBuffer;
    carveSrc.loop = true;

    const carveFilter = this.ctx.createBiquadFilter();
    carveFilter.type = 'highpass';
    carveFilter.frequency.value = 1600;

    const carveGain = this.ctx.createGain();
    carveGain.gain.value = 0;

    carveSrc.connect(carveFilter);
    carveFilter.connect(carveGain);
    carveGain.connect(this.ctx.destination);
    carveSrc.start();

    this.carveFilter = carveFilter;
    this.carveGain = carveGain;
  }

  public updateSkiBeds(speedRatio: number, carveIntensity: number, airborne: boolean, active: boolean): void {
    if (!this.ctx || !this.windGain || !this.windFilter || !this.carveGain || !this.carveFilter) return;
    const now = this.ctx.currentTime;
    if (!this.enabled || !active) {
      this.windGain.gain.setTargetAtTime(0, now, 0.08);
      this.carveGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }

    const clampedSpeed = Math.min(1.3, Math.max(0, speedRatio));
    this.windFilter.frequency.setTargetAtTime(280 + clampedSpeed * 780, now, 0.08);
    this.windGain.gain.setTargetAtTime(0.015 + clampedSpeed * 0.055, now, 0.08);

    const snowFactor = airborne ? 0 : Math.min(1, carveIntensity) * clampedSpeed;
    this.carveFilter.frequency.setTargetAtTime(1400 + snowFactor * 1600, now, 0.05);
    this.carveGain.gain.setTargetAtTime(snowFactor * 0.075, now, 0.05);
  }

  public playJump(isRamp: boolean): void {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = isRamp ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(isRamp ? 220 : 180, now);
    osc.frequency.exponentialRampToValueAtTime(isRamp ? 660 : 390, now + 0.16);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  public playTrick(combo: number): void {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const baseFreq = 440 * Math.pow(1.12, Math.min(combo, 6));
    const notes = [baseFreq, baseFreq * 1.25, baseFreq * 1.5];
    notes.forEach((freq, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'square';
      const t = now + idx * 0.045;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.06, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.15);
    });
  }

  public playGate(passed: boolean): void {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = passed ? 'triangle' : 'sawtooth';
    if (passed) {
      osc.frequency.setValueAtTime(587.3, now);
      osc.frequency.setValueAtTime(880, now + 0.06);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    } else {
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.linearRampToValueAtTime(125, now + 0.22);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    }
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  public playCrash(): void {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    // Low thud
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(135, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.22);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.25);

    // Snow burst noise
    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1200, now);
      filter.frequency.exponentialRampToValueAtTime(240, now + 0.2);
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.14, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      src.connect(filter);
      filter.connect(nGain);
      nGain.connect(this.ctx.destination);
      src.start(now);
      src.stop(now + 0.24);
    }
  }

  public playDogBark(): void {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    for (let b = 0; b < 2; b++) {
      const t = now + b * 0.12;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(420, t);
      osc.frequency.exponentialRampToValueAtTime(240, t + 0.08);
      gain.gain.setValueAtTime(0.09, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.1);
    }
  }

  public playYetiRoar(): void {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(150, now);
    osc.frequency.linearRampToValueAtTime(92, now + 0.55);

    lfo.frequency.setValueAtTime(28, now);
    lfoGain.gain.setValueAtTime(22, now);
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.22, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.65);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    lfo.start(now);
    osc.stop(now + 0.68);
    lfo.stop(now + 0.68);
  }

  public playYetiStomp(proximity: number): void {
    if (!this.enabled || !this.ctx || proximity <= 0.05) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(85, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.13);
    gain.gain.setValueAtTime(0.04 + proximity * 0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  public playChomp(): void {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const t = now + i * 0.24;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(220 - i * 25, t);
      osc.frequency.exponentialRampToValueAtTime(75, t + 0.1);
      gain.gain.setValueAtTime(0.14, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.13);
    }
  }
}
