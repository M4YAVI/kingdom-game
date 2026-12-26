export type FarmSfx =
  | 'water'
  | 'well'
  | 'collect'
  | 'coin'
  | 'cluck'
  | 'moo'
  | 'baa'
  | 'oink'
  | 'meow'
  | 'bark'
  | 'roar'
  | 'cageClick'
  | 'cageLock'
  | 'factoryStart'
  | 'factoryPop'
  | 'overclock'
  | 'truck'
  | 'airship'
  | 'breed'
  | 'fever'
  | 'trade'
  | 'win'
  | 'error';

/**
 * Procedural tactile WebAudio sound engine crafted specifically for Farm Frenzy:
 * juicy pop harmonics, sparkling water droplets, cozy barnyard voices, iron cage clangs,
 * coin cascades, factory steam chugs, and celebratory chords.
 */
export class FarmAudio {
  muted = false;
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private lastAt: Partial<Record<FarmSfx, number>> = {};

  unlock() {
    if (this.muted) return false;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return false;
      try {
        this.ctx = new AC();
      } catch {
        return false;
      }
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.55;
      this.master.connect(this.ctx.destination);

      const len = Math.floor(this.ctx.sampleRate * 1.0);
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const ch = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return true;
  }

  private tone(
    type: OscillatorType,
    f0: number,
    f1: number,
    dur: number,
    gainVal: number,
    delay = 0,
  ) {
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(30, f0), t);
    if (f1 !== f0) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    }
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gainVal, t + Math.min(0.014, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  private noise(freq: number, q: number, dur: number, gainVal: number, delay = 0) {
    if (!this.ctx || !this.master || !this.noiseBuf) return;
    const t = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(freq, t);
    bp.Q.setValueAtTime(q, t);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gainVal, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(bp).connect(g).connect(this.master);
    src.start(t, Math.random() * 0.4, dur + 0.02);
  }

  play(sfx: FarmSfx, comboStep = 0) {
    if (this.muted || !this.unlock() || !this.ctx || this.ctx.state !== 'running') return;
    const now = performance.now();
    const minGap = sfx === 'water' ? 55 : sfx === 'collect' ? 40 : 85;
    if (now - (this.lastAt[sfx] ?? 0) < minGap) return;
    this.lastAt[sfx] = now;

    const pitchScale = 1 + Math.min(12, comboStep) * 0.055;

    switch (sfx) {
      case 'water':
        this.noise(1450 + Math.random() * 450, 1.8, 0.14, 0.24);
        this.tone('sine', 420, 880, 0.11, 0.16);
        this.tone('sine', 680, 1280, 0.09, 0.12, 0.03);
        break;
      case 'well':
        this.noise(900, 1.4, 0.25, 0.26);
        this.tone('triangle', 260, 480, 0.18, 0.18);
        this.tone('sine', 520, 740, 0.16, 0.15, 0.1);
        break;
      case 'collect':
        this.tone('sine', 520 * pitchScale, 920 * pitchScale, 0.12, 0.22);
        this.tone('triangle', 780 * pitchScale, 1180 * pitchScale, 0.09, 0.14, 0.035);
        break;
      case 'coin':
        [0, 0.055, 0.11, 0.165].forEach((d, i) => {
          this.tone('sine', 1180 + i * 240, 1340 + i * 260, 0.16, 0.18, d);
        });
        break;
      case 'cluck':
        this.tone('triangle', 680, 460, 0.08, 0.14);
        this.tone('triangle', 760, 520, 0.09, 0.13, 0.085);
        break;
      case 'moo':
        this.tone('sawtooth', 148, 122, 0.34, 0.09);
        this.tone('triangle', 296, 240, 0.32, 0.08);
        break;
      case 'baa':
        this.tone('sawtooth', 320, 270, 0.22, 0.09);
        this.tone('triangle', 340, 290, 0.2, 0.08, 0.05);
        break;
      case 'oink':
        this.tone('sawtooth', 210, 310, 0.11, 0.1);
        this.tone('sawtooth', 190, 280, 0.11, 0.09, 0.11);
        break;
      case 'meow':
        this.tone('triangle', 620, 960, 0.12, 0.12);
        this.tone('sine', 960, 560, 0.16, 0.12, 0.11);
        break;
      case 'bark':
        this.noise(980, 2.2, 0.11, 0.22);
        this.tone('sawtooth', 360, 190, 0.12, 0.18);
        this.tone('sawtooth', 380, 200, 0.1, 0.15, 0.12);
        break;
      case 'roar':
        this.noise(260, 1.3, 0.45, 0.34);
        this.tone('sawtooth', 120, 68, 0.42, 0.22);
        break;
      case 'cageClick':
        this.noise(2400, 3.0, 0.07, 0.24);
        this.tone('square', 420 * pitchScale, 280, 0.08, 0.16);
        break;
      case 'cageLock':
        this.noise(1900, 2.5, 0.14, 0.28);
        this.tone('triangle', 480, 720, 0.14, 0.22);
        this.tone('sine', 720, 1080, 0.2, 0.22, 0.09);
        break;
      case 'factoryStart':
        this.noise(520, 1.5, 0.16, 0.22);
        this.tone('triangle', 220, 340, 0.16, 0.18);
        break;
      case 'factoryPop':
        this.tone('sine', 587, 880, 0.15, 0.22);
        this.tone('triangle', 880, 1174, 0.18, 0.18, 0.06);
        break;
      case 'overclock':
        this.tone('sawtooth', 440, 980, 0.12, 0.14);
        this.tone('sine', 880, 1480, 0.14, 0.18, 0.04);
        break;
      case 'truck':
        this.tone('triangle', 220, 240, 0.18, 0.18);
        this.tone('triangle', 294, 330, 0.22, 0.18, 0.14);
        this.noise(340, 1.2, 0.32, 0.2);
        break;
      case 'airship':
        this.tone('triangle', 196, 294, 0.34, 0.2);
        this.tone('sine', 392, 440, 0.3, 0.15, 0.12);
        break;
      case 'breed':
        this.tone('sine', 523, 659, 0.14, 0.18);
        this.tone('sine', 659, 784, 0.16, 0.18, 0.09);
        this.tone('sine', 784, 1046, 0.22, 0.18, 0.18);
        break;
      case 'fever':
        [523, 659, 784, 1046, 1318].forEach((f, i) => {
          this.tone('triangle', f, f * 1.04, 0.32, 0.2, i * 0.06);
        });
        break;
      case 'trade':
        [587, 740, 880, 1175].forEach((f, i) => {
          this.tone('sine', f, f, 0.22, 0.2, i * 0.07);
        });
        break;
      case 'win':
        [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) => {
          this.tone('triangle', f, f, 0.28, 0.22, i * 0.09);
        });
        break;
      case 'error':
        this.tone('sawtooth', 190, 145, 0.14, 0.14);
        break;
    }
  }

  dispose() {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
