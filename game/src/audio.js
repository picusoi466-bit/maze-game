// Every sound in Lanterndeep is synthesised with WebAudio — no audio files.
// A low stone-room drone under soft footsteps, chimes for treasure, a heavy
// clunk for gates, a dissonant sting when the warden finds you, and a small
// major arpeggio when the portal takes you home. M toggles mute.

export class LanternAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.ambientNodes = [];
  }

  /** Create the context on first user gesture (browser autoplay rules). */
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    this.ctx = new AudioCtor();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(this.ctx.destination);
    this.startAmbientDrone();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  /** Two detuned low oscillators through a slow-breathing filter: deep stone air. */
  startAmbientDrone() {
    const ctx = this.ctx;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 220;
    const gain = ctx.createGain();
    gain.gain.value = 0.035;
    filter.connect(gain).connect(this.master);
    for (const freq of [55, 55 * 1.5, 110.7]) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      osc.connect(filter);
      osc.start();
      this.ambientNodes.push(osc);
    }
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 70;
    lfo.connect(lfoGain).connect(filter.frequency);
    lfo.start();
    this.ambientNodes.push(lfo);
  }

  /** One enveloped tone; the building block for every effect below. */
  tone({ freq, endFreq, type = 'sine', seconds = 0.2, volume = 0.2, delay = 0 }) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), start + seconds);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    osc.connect(gain).connect(this.master);
    osc.start(start);
    osc.stop(start + seconds + 0.05);
  }

  /** Filtered noise burst: footsteps on stone, gate grinding, portal whoosh. */
  noise({ seconds = 0.12, volume = 0.12, filterFreq = 800, delay = 0 }) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const start = ctx.currentTime + delay;
    const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const gain = ctx.createGain();
    gain.gain.value = volume;
    source.connect(filter).connect(gain).connect(this.master);
    source.start(start);
  }

  footstep() {
    this.noise({ seconds: 0.07, volume: 0.05, filterFreq: 420 + Math.random() * 160 });
  }

  bumpWall() {
    this.tone({ freq: 90, endFreq: 55, type: 'triangle', seconds: 0.09, volume: 0.08 });
  }

  pickupGem() {
    this.tone({ freq: 1318, seconds: 0.16, volume: 0.12 });
    this.tone({ freq: 1975, seconds: 0.22, volume: 0.09, delay: 0.06 });
  }

  pickupLantern() {
    for (const [i, freq] of [523, 659, 784].entries()) {
      this.tone({ freq, seconds: 0.3, volume: 0.11, delay: i * 0.07 });
    }
  }

  pickupKey() {
    this.tone({ freq: 2093, type: 'triangle', seconds: 0.12, volume: 0.1 });
    this.tone({ freq: 1568, type: 'triangle', seconds: 0.2, volume: 0.1, delay: 0.08 });
  }

  pickupCompass() {
    this.tone({ freq: 880, seconds: 0.25, volume: 0.1 });
    this.tone({ freq: 1174, seconds: 0.35, volume: 0.1, delay: 0.1 });
  }

  gateOpens() {
    this.noise({ seconds: 0.45, volume: 0.16, filterFreq: 300 });
    this.tone({ freq: 130, endFreq: 65, type: 'sawtooth', seconds: 0.45, volume: 0.06 });
    this.tone({ freq: 1046, type: 'triangle', seconds: 0.18, volume: 0.08, delay: 0.4 });
  }

  gateLocked() {
    this.tone({ freq: 196, type: 'square', seconds: 0.1, volume: 0.05 });
    this.tone({ freq: 185, type: 'square', seconds: 0.14, volume: 0.05, delay: 0.11 });
  }

  brazierRefill() {
    this.noise({ seconds: 0.5, volume: 0.07, filterFreq: 1400 });
    this.tone({ freq: 392, seconds: 0.4, volume: 0.07 });
  }

  wardenSting() {
    this.tone({ freq: 466, endFreq: 440, type: 'sawtooth', seconds: 0.5, volume: 0.12 });
    this.tone({ freq: 494, endFreq: 466, type: 'sawtooth', seconds: 0.5, volume: 0.12 });
    this.noise({ seconds: 0.4, volume: 0.1, filterFreq: 2400 });
  }

  exitPortal() {
    for (const [i, freq] of [523, 659, 784, 1046, 1318].entries()) {
      this.tone({ freq, seconds: 0.55, volume: 0.12, delay: i * 0.09 });
    }
    this.noise({ seconds: 0.8, volume: 0.05, filterFreq: 3000 });
  }

  uiClick() {
    this.tone({ freq: 740, type: 'triangle', seconds: 0.07, volume: 0.07 });
  }
}
