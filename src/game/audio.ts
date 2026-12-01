import { BENGALURU_FM_STATIONS } from './rules';
import type { RadioStationId, VehicleId } from './types';

interface StationPattern {
  leadScale: number[];
  bassSeq: number[];
  chordIntervals: number[];
  wave: OscillatorType;
  percDrive: number;
}

const STATION_PATTERNS: Record<Exclude<RadioStationId, 'off'>, StationPattern> = {
  'radio-city': {
    // 91.1 FM Indie Groove (Warm Major 7th / Indie Rhodes feel)
    leadScale: [261.63, 293.66, 329.63, 392.0, 440.0, 523.25],
    bassSeq: [130.81, 130.81, 164.81, 196.0, 146.83, 146.83, 196.0, 174.61],
    chordIntervals: [0, 4, 7, 11],
    wave: 'triangle',
    percDrive: 0.75,
  },
  'big-fm': {
    // 92.7 FM Sandalwood Retro Melodies (Warm Flute/Bell Pentatonic)
    leadScale: [293.66, 329.63, 392.0, 440.0, 523.25, 587.33],
    bassSeq: [146.83, 0, 196.0, 146.83, 164.81, 0, 220.0, 196.0],
    chordIntervals: [0, 4, 7],
    wave: 'sine',
    percDrive: 0.55,
  },
  'red-fm': {
    // 93.5 FM Desi Bass High Energy
    leadScale: [246.94, 277.18, 329.63, 369.99, 440.0, 493.88],
    bassSeq: [123.47, 123.47, 146.83, 123.47, 164.81, 146.83, 123.47, 110.0],
    chordIntervals: [0, 3, 7],
    wave: 'sawtooth',
    percDrive: 1.0,
  },
  'radio-mirchi': {
    // 98.3 FM Mirchi Pop & Synth
    leadScale: [261.63, 311.13, 349.23, 392.0, 466.16, 523.25],
    bassSeq: [130.81, 196.0, 155.56, 196.0, 174.61, 130.81, 196.0, 174.61],
    chordIntervals: [0, 3, 7, 10],
    wave: 'triangle',
    percDrive: 0.88,
  },
  'air-rainbow': {
    // 101.3 FM AIR Rainbow (Mohanam Raga / Carnatic Folk Fusion)
    leadScale: [261.63, 293.66, 329.63, 392.0, 440.0, 523.25],
    bassSeq: [130.81, 130.81, 196.0, 130.81, 130.81, 196.0, 130.81, 196.0],
    chordIntervals: [0, 7],
    wave: 'sine',
    percDrive: 0.65,
  },
  'fever-fm': {
    // 104.0 FM ORR Evening Electronic Lounge
    leadScale: [220.0, 261.63, 293.66, 329.63, 392.0, 440.0],
    bassSeq: [110.0, 0, 110.0, 130.81, 146.83, 0, 164.81, 130.81],
    chordIntervals: [0, 3, 7, 11],
    wave: 'sine',
    percDrive: 0.8,
  },
};

export class BengaluruAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineOsc1: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;

  private screechGain: GainNode | null = null;
  private screechFilter: BiquadFilterNode | null = null;
  private rainGain: GainNode | null = null;
  private radioGain: GainNode | null = null;

  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private active = false;
  private vehicleId: VehicleId = 'namma-auto';
  private radioStation: RadioStationId = 'radio-mirchi';
  private radioStep = 0;
  private lastRadioStepTime = 0;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.72, this.ctx.currentTime, 0.04);
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public setRadioStation(station: RadioStationId, playSweep = true): void {
    const changed = this.radioStation !== station;
    this.radioStation = station;
    this.radioStep = 0;
    if (this.radioGain && this.ctx) {
      const target = station === 'off' || !this.active ? 0 : 0.24;
      this.radioGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.06);
    }
    if (changed && playSweep && station !== 'off') {
      this.playTuningStaticSweep();
    }
  }

  public playTuningStaticSweep(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(900, now);
    filter.frequency.exponentialRampToValueAtTime(3400, now + 0.18);
    filter.Q.value = 3.2;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.14, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.24);
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.72;
      this.masterGain.connect(this.ctx.destination);
      this.noiseBuffer = this.buildNoiseBuffer(this.ctx);
      this.setupContinuousLoops(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  private buildNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buf;
  }

  private setupContinuousLoops(ctx: AudioContext): void {
    if (!this.masterGain || !this.noiseBuffer) return;

    // Engine oscillators
    this.engineOsc1 = ctx.createOscillator();
    this.engineOsc2 = ctx.createOscillator();
    this.engineFilter = ctx.createBiquadFilter();
    this.engineGain = ctx.createGain();

    this.engineOsc1.type = 'sawtooth';
    this.engineOsc2.type = 'triangle';
    this.engineOsc1.frequency.value = 55;
    this.engineOsc2.frequency.value = 110;

    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 220;
    this.engineFilter.Q.value = 2.2;

    this.engineGain.gain.value = 0;

    this.engineOsc1.connect(this.engineFilter);
    this.engineOsc2.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.masterGain);

    this.engineOsc1.start();
    this.engineOsc2.start();

    // Tire screech loop
    const screechSrc = ctx.createBufferSource();
    screechSrc.buffer = this.noiseBuffer;
    screechSrc.loop = true;
    this.screechFilter = ctx.createBiquadFilter();
    this.screechFilter.type = 'bandpass';
    this.screechFilter.frequency.value = 1850;
    this.screechFilter.Q.value = 6.5;
    this.screechGain = ctx.createGain();
    this.screechGain.gain.value = 0;
    screechSrc.connect(this.screechFilter);
    this.screechFilter.connect(this.screechGain);
    this.screechGain.connect(this.masterGain);
    screechSrc.start();

    // Rain loop
    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = this.noiseBuffer;
    rainSrc.loop = true;
    const rainFilter = ctx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.value = 1200;
    rainFilter.Q.value = 0.6;
    this.rainGain = ctx.createGain();
    this.rainGain.gain.value = 0;
    rainSrc.connect(rainFilter);
    rainFilter.connect(this.rainGain);
    this.rainGain.connect(this.masterGain);
    rainSrc.start();

    // Bengaluru FM Car Stereo bus
    this.radioGain = ctx.createGain();
    this.radioGain.gain.value = 0;
    const radioEq = ctx.createBiquadFilter();
    radioEq.type = 'lowpass';
    radioEq.frequency.value = 3800;
    this.radioGain.connect(radioEq);
    radioEq.connect(this.masterGain);
  }

  private stepRadioSequencer(now: number): void {
    if (
      !this.ctx ||
      this.ctx.state !== 'running' ||
      !this.radioGain ||
      this.muted ||
      !this.active ||
      this.radioStation === 'off'
    ) {
      return;
    }

    const stationInfo = BENGALURU_FM_STATIONS.find((s) => s.id === this.radioStation);
    const bpm = stationInfo?.bpm ?? 110;
    const stepSec = 60 / bpm / 2; // 8th-note groove
    if (now - this.lastRadioStepTime < stepSec) return;
    this.lastRadioStepTime = now;

    const pat = STATION_PATTERNS[this.radioStation];
    const step = this.radioStep++;

    // 1. Kick / Bass drum pulse on beats
    if (step % 2 === 0 || (this.radioStation === 'red-fm' && step % 4 === 3)) {
      const kOsc = this.ctx.createOscillator();
      const kGain = this.ctx.createGain();
      kOsc.type = 'sine';
      kOsc.frequency.setValueAtTime(115, now);
      kOsc.frequency.exponentialRampToValueAtTime(42, now + 0.11);
      kGain.gain.setValueAtTime(0.28 * pat.percDrive, now);
      kGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      kOsc.connect(kGain);
      kGain.connect(this.radioGain);
      kOsc.start(now);
      kOsc.stop(now + 0.15);
    }

    // 2. Crisp hi-hat / shaker on offbeats
    if (this.noiseBuffer && step % 2 === 1) {
      const hSrc = this.ctx.createBufferSource();
      hSrc.buffer = this.noiseBuffer;
      const hFilt = this.ctx.createBiquadFilter();
      hFilt.type = 'highpass';
      hFilt.frequency.value = 5400;
      const hGain = this.ctx.createGain();
      hGain.gain.setValueAtTime(0.06 * pat.percDrive, now);
      hGain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
      hSrc.connect(hFilt);
      hFilt.connect(hGain);
      hGain.connect(this.radioGain);
      hSrc.start(now);
      hSrc.stop(now + 0.06);
    }

    // 3. Bassline
    const bassFreq = pat.bassSeq[step % pat.bassSeq.length];
    if (bassFreq > 0) {
      const bOsc = this.ctx.createOscillator();
      const bGain = this.ctx.createGain();
      bOsc.type = this.radioStation === 'red-fm' ? 'sawtooth' : 'triangle';
      bOsc.frequency.setValueAtTime(bassFreq, now);
      bGain.gain.setValueAtTime(0.18, now);
      bGain.gain.exponentialRampToValueAtTime(0.001, now + stepSec * 0.9);
      bOsc.connect(bGain);
      bGain.connect(this.radioGain);
      bOsc.start(now);
      bOsc.stop(now + stepSec);
    }

    // 4. Warm Chord Stab every 4 steps
    if (step % 4 === 0) {
      const root = pat.leadScale[(step / 4) % 3] * 0.5;
      for (const semi of pat.chordIntervals) {
        const cFreq = root * Math.pow(2, semi / 12);
        const cOsc = this.ctx.createOscillator();
        const cGain = this.ctx.createGain();
        cOsc.type = 'sine';
        cOsc.frequency.setValueAtTime(cFreq, now);
        cGain.gain.setValueAtTime(0.001, now);
        cGain.gain.linearRampToValueAtTime(0.055, now + 0.04);
        cGain.gain.exponentialRampToValueAtTime(0.001, now + stepSec * 3.4);
        cOsc.connect(cGain);
        cGain.connect(this.radioGain);
        cOsc.start(now);
        cOsc.stop(now + stepSec * 3.5);
      }
    }

    // 5. Syncopated Lead Melody Motif
    if ((step * 5 + 3) % 7 < 4) {
      const noteIdx = (step * 3 + (step >> 2)) % pat.leadScale.length;
      const lOsc = this.ctx.createOscillator();
      const lGain = this.ctx.createGain();
      lOsc.type = pat.wave;
      lOsc.frequency.setValueAtTime(pat.leadScale[noteIdx], now);
      lGain.gain.setValueAtTime(0.001, now);
      lGain.gain.linearRampToValueAtTime(0.11, now + 0.015);
      lGain.gain.exponentialRampToValueAtTime(0.001, now + stepSec * 1.4);
      lOsc.connect(lGain);
      lGain.connect(this.radioGain);
      lOsc.start(now);
      lOsc.stop(now + stepSec * 1.5);
    }
  }

  public setVehicle(id: VehicleId): void {
    this.vehicleId = id;
    if (!this.engineOsc1 || !this.engineOsc2) return;
    if (id === 'namma-auto') {
      this.engineOsc1.type = 'sawtooth';
      this.engineOsc2.type = 'square';
    } else if (id === 'bengaluru-suv') {
      this.engineOsc1.type = 'sawtooth';
      this.engineOsc2.type = 'sawtooth';
    } else {
      this.engineOsc1.type = 'triangle';
      this.engineOsc2.type = 'sawtooth';
    }
  }

  public updateContinuous(params: {
    playing: boolean;
    speedKmh: number;
    gas: boolean;
    screechIntensity: number;
    isRain: boolean;
  }): void {
    if (
      !this.ctx ||
      !this.engineOsc1 ||
      !this.engineOsc2 ||
      !this.engineFilter ||
      !this.engineGain ||
      !this.screechGain ||
      !this.rainGain
    ) {
      return;
    }
    const now = this.ctx.currentTime;
    this.active = params.playing;

    if (this.radioGain) {
      const radioVol = params.playing && this.radioStation !== 'off' ? 0.24 : 0;
      this.radioGain.gain.setTargetAtTime(radioVol, now, 0.08);
    }

    if (!params.playing) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.08);
      this.screechGain.gain.setTargetAtTime(0, now, 0.05);
      this.rainGain.gain.setTargetAtTime(params.isRain ? 0.035 : 0, now, 0.25);
      return;
    }

    this.stepRadioSequencer(now);

    const absSpeed = Math.abs(params.speedKmh);
    const baseFreq =
      this.vehicleId === 'namma-auto'
        ? 58
        : this.vehicleId === 'bengaluru-suv'
          ? 40
          : 46;
    const revFreq =
      baseFreq +
      absSpeed * (this.vehicleId === 'namma-auto' ? 1.45 : 1.15) +
      (params.gas ? 14 : 0);
    const harmonic = this.vehicleId === 'namma-auto' ? 1.5 : 2.0;

    this.engineOsc1.frequency.setTargetAtTime(revFreq, now, 0.06);
    this.engineOsc2.frequency.setTargetAtTime(revFreq * harmonic, now, 0.06);
    this.engineFilter.frequency.setTargetAtTime(
      190 + absSpeed * 8 + (params.gas ? 240 : 0),
      now,
      0.08,
    );
    const targetEngineGain =
      0.055 + (params.gas ? 0.042 : 0.0) + Math.min(0.045, absSpeed * 0.0006);
    this.engineGain.gain.setTargetAtTime(targetEngineGain, now, 0.08);

    const clampedScreech = Math.max(0, Math.min(1, params.screechIntensity));
    this.screechGain.gain.setTargetAtTime(clampedScreech * 0.14, now, 0.04);

    this.rainGain.gain.setTargetAtTime(params.isRain ? 0.07 : 0, now, 0.3);
  }

  public playHorn(kind: 'player' | 'auto' | 'bus' | 'scooter' = 'player'): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    if (kind === 'bus') {
      // Deep BMTC air horn
      this.toneBurst(now, 185, 0.35, 'sawtooth', 0.18);
      this.toneBurst(now, 233, 0.35, 'sawtooth', 0.16);
      return;
    }

    if (kind === 'auto' || (kind === 'player' && this.vehicleId === 'namma-auto')) {
      // Classic sharp Indian auto horn ("peep-peep")
      this.toneBurst(now, 540, 0.11, 'sawtooth', 0.18);
      this.toneBurst(now + 0.14, 560, 0.15, 'sawtooth', 0.18);
      return;
    }

    if (kind === 'scooter') {
      this.toneBurst(now, 660, 0.09, 'square', 0.1);
      return;
    }

    // Classic Indian car dual-tone horn
    const f1 = this.vehicleId === 'bengaluru-suv' ? 320 : 410;
    const f2 = this.vehicleId === 'bengaluru-suv' ? 405 : 515;
    this.toneBurst(now, f1, 0.14, 'sawtooth', 0.14);
    this.toneBurst(now, f2, 0.14, 'triangle', 0.14);
    this.toneBurst(now + 0.17, f1, 0.18, 'sawtooth', 0.14);
    this.toneBurst(now + 0.17, f2, 0.18, 'triangle', 0.14);
  }

  public playIndicatorClick(high: boolean): void {
    if (!this.ctx || !this.masterGain || this.muted || !this.active) return;
    const now = this.ctx.currentTime;
    this.toneBurst(now, high ? 1150 : 880, 0.022, 'triangle', 0.065);
  }

  public playCoin(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    this.toneBurst(now, 880, 0.08, 'sine', 0.16);
    this.toneBurst(now + 0.065, 1318.5, 0.15, 'sine', 0.18);
  }

  public playCollision(intensity = 1): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const amp = Math.min(1, Math.max(0.3, intensity));

    // Low impact thud
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.22);
    gain.gain.setValueAtTime(0.38 * amp, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.25);

    // Metallic crunch noise
    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 950;
      filter.Q.value = 1.4;
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.28 * amp, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      src.connect(filter);
      filter.connect(nGain);
      nGain.connect(this.masterGain);
      src.start(now);
      src.stop(now + 0.22);
    }
  }

  public playOutcome(victory: boolean): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    if (victory) {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((n, idx) => {
        this.toneBurst(now + idx * 0.09, n, 0.22, 'triangle', 0.18);
      });
    } else {
      const notes = [349.23, 311.13, 261.63];
      notes.forEach((n, idx) => {
        this.toneBurst(now + idx * 0.14, n, 0.26, 'sawtooth', 0.14);
      });
    }
  }

  public playPlaceDiscovery(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const chord = [587.33, 739.99, 880.0, 1174.66];
    chord.forEach((freq, i) => {
      this.toneBurst(now + i * 0.065, freq, 0.28, 'triangle', 0.14);
    });
  }

  public playVehicleDoor(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    this.toneBurst(now, 105, 0.09, 'sine', 0.22);
    this.toneBurst(now + 0.055, 420, 0.04, 'triangle', 0.1);
  }

  private toneBurst(
    startTime: number,
    freq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
  ): void {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);
    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  public dispose(): void {
    try {
      this.engineOsc1?.stop();
      this.engineOsc2?.stop();
      void this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
  }
}
