/**
 * Procedural Web Audio synthesizer for SkiFree 3D.
 * Zero external audio assets — unlocks cleanly on first user gesture.
 * Includes dual-formant monster voice & evil laugh synthesis with stereo panning.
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
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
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

  private connectOutput(node: AudioNode, pan = 0): void {
    if (!this.ctx) return;
    if (typeof this.ctx.createStereoPanner === 'function' && Math.abs(pan) > 0.01) {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = Math.max(-0.9, Math.min(0.9, pan));
      node.connect(panner);
      panner.connect(this.ctx.destination);
    } else {
      node.connect(this.ctx.destination);
    }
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

  public updateSkiBeds(
    speedRatio: number,
    carveIntensity: number,
    airborne: boolean,
    active: boolean
  ): void {
    if (!this.ctx || !this.windGain || !this.windFilter || !this.carveGain || !this.carveFilter) {
      return;
    }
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

  /**
   * Dual-formant monster vocal syllable helper for authentic Yeti voice & evil laugh.
   */
  private playYetiSyllable(opts: {
    startTime: number;
    duration: number;
    pitchStart: number;
    pitchEnd: number;
    f1Start: number;
    f1End: number;
    f2Start: number;
    f2End: number;
    volume: number;
    gravelHz: number;
    pan: number;
  }): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t0 = opts.startTime;
    const t1 = t0 + opts.duration;

    // Dual detuned vocal-cord oscillators for thick monstrous timbre
    const oscA = ctx.createOscillator();
    const oscB = ctx.createOscillator();
    oscA.type = 'sawtooth';
    oscB.type = 'sawtooth';
    oscA.frequency.setValueAtTime(opts.pitchStart, t0);
    oscA.frequency.exponentialRampToValueAtTime(Math.max(40, opts.pitchEnd), t1);
    oscB.frequency.setValueAtTime(opts.pitchStart * 0.505, t0); // sub-octave chest resonance
    oscB.frequency.exponentialRampToValueAtTime(Math.max(30, opts.pitchEnd * 0.505), t1);

    // Gravelly vocal-fry LFO
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.setValueAtTime(opts.gravelHz, t0);
    lfoGain.gain.setValueAtTime(16, t0);
    lfo.connect(lfoGain);
    lfoGain.connect(oscA.frequency);

    // Parallel formant filters (F1 = throat/jaw openness, F2 = vowel character)
    const f1 = ctx.createBiquadFilter();
    f1.type = 'bandpass';
    f1.Q.value = 3.2;
    f1.frequency.setValueAtTime(opts.f1Start, t0);
    f1.frequency.linearRampToValueAtTime(opts.f1End, t1);

    const f2 = ctx.createBiquadFilter();
    f2.type = 'bandpass';
    f2.Q.value = 4.2;
    f2.frequency.setValueAtTime(opts.f2Start, t0);
    f2.frequency.linearRampToValueAtTime(opts.f2End, t1);

    const subLow = ctx.createBiquadFilter();
    subLow.type = 'lowpass';
    subLow.frequency.value = 220;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.001, t0);
    env.gain.linearRampToValueAtTime(opts.volume, t0 + Math.min(0.045, opts.duration * 0.25));
    env.gain.exponentialRampToValueAtTime(0.001, t1);

    oscA.connect(f1);
    oscA.connect(f2);
    oscB.connect(subLow);

    // Add breathy raspy air noise through the vowel formants
    if (this.noiseBuffer) {
      const nSrc = ctx.createBufferSource();
      nSrc.buffer = this.noiseBuffer;
      const nGain = ctx.createGain();
      nGain.gain.value = 0.28;
      nSrc.connect(nGain);
      nGain.connect(f1);
      nGain.connect(f2);
      nSrc.start(t0);
      nSrc.stop(t1 + 0.02);
    }

    f1.connect(env);
    f2.connect(env);
    subLow.connect(env);
    this.connectOutput(env, opts.pan);

    oscA.start(t0);
    oscB.start(t0);
    lfo.start(t0);
    oscA.stop(t1 + 0.02);
    oscB.stop(t1 + 0.02);
    lfo.stop(t1 + 0.02);
  }

  /**
   * Deep booming formant Yeti roar ("GRRR-AAAHH!") on ambush or lunge.
   */
  public playYetiRoar(pan = 0): void {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    this.playYetiSyllable({
      startTime: now,
      duration: 0.72,
      pitchStart: 132,
      pitchEnd: 74,
      f1Start: 420,
      f1End: 760,
      f2Start: 920,
      f2End: 1320,
      volume: 0.28,
      gravelHz: 31,
      pan,
    });
  }

  /**
   * Iconic villainous Abominable Snowman evil laugh: "MUAAH - HA - HA - HA - HAA!"
   */
  public playYetiEvilLaugh(proximity: number, pan = 0, isVictory = false): void {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const volBase = isVictory ? 0.27 : 0.09 + Math.min(1, proximity) * 0.2;

    // 5-syllable descending maniacal cadence: "MUAH! HA! HA! HA! HAAA!"
    const syllables = [
      { offset: 0.0, dur: 0.2, p0: 148, p1: 118, f1: 680, f2: 1240, gain: 1.05 },
      { offset: 0.22, dur: 0.16, p0: 134, p1: 108, f1: 720, f2: 1340, gain: 0.98 },
      { offset: 0.4, dur: 0.15, p0: 122, p1: 98, f1: 660, f2: 1220, gain: 0.94 },
      { offset: 0.57, dur: 0.15, p0: 112, p1: 90, f1: 610, f2: 1150, gain: 0.9 },
      { offset: 0.74, dur: 0.34, p0: 104, p1: 72, f1: 700, f2: 1100, gain: 1.08 },
    ];

    for (const s of syllables) {
      this.playYetiSyllable({
        startTime: now + s.offset,
        duration: s.dur,
        pitchStart: isVictory ? s.p0 * 1.08 : s.p0,
        pitchEnd: isVictory ? s.p1 * 1.04 : s.p1,
        f1Start: s.f1,
        f1End: s.f1 * 0.86,
        f2Start: s.f2,
        f2End: s.f2 * 0.88,
        volume: volBase * s.gain,
        gravelHz: 26 + Math.random() * 6,
        pan,
      });
    }
  }

  /**
   * Close-range hungry guttural growl when the Yeti is right behind you.
   */
  public playYetiGrowl(proximity: number, pan = 0): void {
    if (!this.enabled || !this.ctx || proximity <= 0.15) return;
    const now = this.ctx.currentTime;
    this.playYetiSyllable({
      startTime: now,
      duration: 0.42,
      pitchStart: 96,
      pitchEnd: 68,
      f1Start: 360,
      f1End: 520,
      f2Start: 780,
      f2End: 960,
      volume: 0.08 + proximity * 0.18,
      gravelHz: 38,
      pan,
    });
  }

  /**
   * Heavy snow-crunching bass stomp scaling with distance — acts as an unmistakable proximity cue.
   */
  public playYetiStomp(proximity: number, pan = 0): void {
    if (!this.enabled || !this.ctx || proximity <= 0.02) return;
    const now = this.ctx.currentTime;
    const prox = Math.min(1, Math.max(0, proximity));

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(72 + prox * 38, now);
    osc.frequency.exponentialRampToValueAtTime(30, now + 0.16);
    gain.gain.setValueAtTime(0.05 + prox * 0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    this.connectOutput(gain, pan);
    osc.start(now);
    osc.stop(now + 0.19);

    // Crisp heavy snow crunch accompanying close footsteps
    if (this.noiseBuffer && prox > 0.2) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 600 + prox * 900;
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(prox * 0.08, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      src.connect(filter);
      filter.connect(nGain);
      this.connectOutput(nGain, pan);
      src.start(now);
      src.stop(now + 0.12);
    }
  }

  public playChomp(pan = 0): void {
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
      this.connectOutput(gain, pan);
      osc.start(t);
      osc.stop(t + 0.13);
    }
  }

  /**
   * Comedic formant-filtered skier panic scream ("AAAHHH!!") or abrupt captured yelp!
   */
  public playSkierScream(pan = 0, isCaptured = false): void {
    if (!this.enabled || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const dur = isCaptured ? 0.28 : 0.48 + Math.random() * 0.22;
    // Randomized voice register so different fleeing skiers sound distinct
    const voiceBase = 480 + Math.random() * 290;

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(voiceBase * 0.86, now);
    osc.frequency.exponentialRampToValueAtTime(voiceBase * (isCaptured ? 1.48 : 1.24), now + 0.08);
    osc.frequency.exponentialRampToValueAtTime(
      voiceBase * (isCaptured ? 1.15 : 0.72),
      now + dur
    );

    // Terror vibrato
    const vib = ctx.createOscillator();
    const vibGain = ctx.createGain();
    vib.frequency.setValueAtTime(20 + Math.random() * 8, now);
    vibGain.gain.setValueAtTime(isCaptured ? 36 : 26, now);
    vib.connect(vibGain);
    vibGain.connect(osc.frequency);

    // Open-mouth "AAAH!" vowel formant filter
    const formant = ctx.createBiquadFilter();
    formant.type = 'bandpass';
    formant.frequency.setValueAtTime(1100 + Math.random() * 450, now);
    formant.Q.value = 2.6;

    const gain = ctx.createGain();
    const peak = isCaptured ? 0.17 : 0.12;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.03);
    gain.gain.setValueAtTime(peak * 0.88, now + dur * 0.72);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.connect(formant);
    formant.connect(gain);
    this.connectOutput(gain, pan);

    osc.start(now);
    vib.start(now);
    osc.stop(now + dur + 0.02);
    vib.stop(now + dur + 0.02);
  }

  /**
   * Bouncy, smug mocking Yeti gloat laugh ("HØH-HØH-HØH-HAA!") while teabagging & jumping!
   */
  public playYetiGloatLaugh(pan = 0): void {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const beats = [
      { offset: 0.0, dur: 0.13, p0: 156, p1: 128 },
      { offset: 0.15, dur: 0.13, p0: 168, p1: 136 },
      { offset: 0.3, dur: 0.13, p0: 152, p1: 122 },
      { offset: 0.45, dur: 0.24, p0: 176, p1: 105 },
    ];
    for (const b of beats) {
      this.playYetiSyllable({
        startTime: now + b.offset,
        duration: b.dur,
        pitchStart: b.p0,
        pitchEnd: b.p1,
        f1Start: 640,
        f1End: 520,
        f2Start: 1320,
        f2End: 1080,
        volume: 0.22,
        gravelHz: 30,
        pan,
      });
    }
  }

  /**
   * Comedic Yeti snow-sneeze ("aaah... ATJUU!")
   */
  public playYetiSneeze(pan = 0): void {
    if (!this.enabled || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // Quick inhale windup ("aah-")
    this.playYetiSyllable({
      startTime: now,
      duration: 0.16,
      pitchStart: 130,
      pitchEnd: 210,
      f1Start: 520,
      f1End: 780,
      f2Start: 1050,
      f2End: 1450,
      volume: 0.12,
      gravelHz: 22,
      pan,
    });

    // Explosive sneeze ("TJUU!")
    if (this.noiseBuffer) {
      const t = now + 0.17;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(2200, t);
      filter.frequency.exponentialRampToValueAtTime(480, t + 0.28);
      filter.Q.value = 1.6;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.24, t + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
      src.connect(filter);
      filter.connect(gain);
      this.connectOutput(gain, pan);
      src.start(t);
      src.stop(t + 0.32);
    }

    this.playYetiSyllable({
      startTime: now + 0.18,
      duration: 0.22,
      pitchStart: 195,
      pitchEnd: 88,
      f1Start: 760,
      f1End: 380,
      f2Start: 1500,
      f2End: 780,
      volume: 0.18,
      gravelHz: 28,
      pan,
    });
  }

  /**
   * Muffled stubbed-toe yelp ("AV!") when kicking a boulder
   */
  public playYetiOuch(pan = 0): void {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    this.playYetiSyllable({
      startTime: now,
      duration: 0.28,
      pitchStart: 225,
      pitchEnd: 138,
      f1Start: 780,
      f1End: 520,
      f2Start: 1480,
      f2End: 980,
      volume: 0.21,
      gravelHz: 34,
      pan,
    });
  }

  /**
   * Breathless disappointed sigh ("puuuha... øøøv...") when outrun or going hungry
   */
  public playYetiSigh(pan = 0): void {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    this.playYetiSyllable({
      startTime: now,
      duration: 0.72,
      pitchStart: 118,
      pitchEnd: 62,
      f1Start: 520,
      f1End: 290,
      f2Start: 960,
      f2End: 620,
      volume: 0.18,
      gravelHz: 18,
      pan,
    });
  }

  /**
   * Tiny pitiful baby-Yeti squeak when knocked over in the intro cinematic!
   */
  public playBabyWhimper(pan = 0): void {
    if (!this.enabled || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(820, now + 0.08);
    osc.frequency.exponentialRampToValueAtTime(390, now + 0.36);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    osc.connect(gain);
    this.connectOutput(gain, pan);
    osc.start(now);
    osc.stop(now + 0.4);
  }

  /**
   * Hollow hungry stomach grumble when the Snemand hasn't eaten!
   */
  public playTummyRumble(): void {
    if (!this.enabled || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(68, now);
    osc.frequency.linearRampToValueAtTime(48, now + 0.65);

    lfo.frequency.setValueAtTime(14, now);
    lfoGain.gain.setValueAtTime(12, now);
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    filter.type = 'lowpass';
    filter.frequency.value = 180;

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.14);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.72);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    lfo.start(now);
    osc.stop(now + 0.75);
    lfo.stop(now + 0.75);
  }

  /**
   * Crisp Doppler ski-by whoosh when a reckless skier blasts past in the intro.
   */
  public playWhoosh(pan = 0): void {
    if (!this.enabled || !this.ctx || !this.noiseBuffer) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.6;
    filter.frequency.setValueAtTime(320, now);
    filter.frequency.exponentialRampToValueAtTime(1650, now + 0.18);
    filter.frequency.exponentialRampToValueAtTime(280, now + 0.45);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.16, now + 0.16);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);

    src.connect(filter);
    filter.connect(gain);
    this.connectOutput(gain, pan);
    src.start(now);
    src.stop(now + 0.5);
  }

  /**
   * Deep dramatic alpine bass-horn tension swell right before Dad Snemand erupts!
   */
  public playCinematicStinger(): void {
    if (!this.enabled || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const freqs = [55, 82.4, 110];
    for (let i = 0; i < freqs.length; i++) {
      const osc = ctx.createOscillator();
      osc.type = i === 0 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(freqs[i] * 0.92, now);
      osc.frequency.exponentialRampToValueAtTime(freqs[i] * 1.04, now + 0.92);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(180, now);
      filter.frequency.exponentialRampToValueAtTime(920, now + 0.88);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(i === 0 ? 0.11 : 0.06, now + 0.78);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.05);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 1.08);
    }
  }

  /**
   * Warm 3-note cozy morning alpine chime at the start of the intro.
   */
  public playHearthChime(): void {
    if (!this.enabled || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99]; // C5 - E5 - G5
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const t = now + idx * 0.16;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.045, t + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.58);
    });
  }
}
