// Synthesized sound for Lanterndeep: no audio files, everything is built
// from oscillators and filtered noise in WebAudio. The context is created
// on the first user gesture; screenshot staging never needs sound.

export class LanternAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.ambientTimer = 0;
    this.stepFlip = false;
  }

  ensureStarted() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.55;
    this.master.connect(this.ctx.destination);
    this.startAmbient();
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.55;
  }

  tone(freq, duration, type = "sine", volume = 0.2, delay = 0, glideTo = null) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (glideTo) osc.frequency.exponentialRampToValueAtTime(glideTo, t0 + duration);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(volume, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(gain).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + duration + 0.05);
  }

  noiseBurst(duration, volume, filterFreq, delay = 0) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const length = Math.max(1, Math.floor(this.ctx.sampleRate * duration));
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = filterFreq;
    const gain = this.ctx.createGain();
    gain.gain.value = volume;
    source.connect(filter).connect(gain).connect(this.master);
    source.start(t0);
  }

  footstep() {
    this.stepFlip = !this.stepFlip;
    this.noiseBurst(0.07, 0.1, this.stepFlip ? 520 : 430);
    this.tone(this.stepFlip ? 96 : 84, 0.06, "sine", 0.05);
  }

  bump() {
    this.noiseBurst(0.09, 0.14, 300);
    this.tone(70, 0.1, "triangle", 0.1);
  }

  keyChime() {
    this.tone(1318, 0.35, "sine", 0.18);
    this.tone(1760, 0.45, "sine", 0.16, 0.07);
    this.tone(2637, 0.5, "sine", 0.08, 0.14);
  }

  gemSparkle() {
    this.tone(2093, 0.22, "triangle", 0.14);
    this.tone(3136, 0.3, "sine", 0.1, 0.05);
  }

  gateUnlock() {
    for (const [i, freq] of [523, 659, 784, 1047].entries()) {
      this.tone(freq, 0.7, "triangle", 0.16, i * 0.11);
    }
    this.noiseBurst(0.5, 0.05, 2400, 0.1);
  }

  gateLocked() {
    this.tone(196, 0.18, "square", 0.05);
    this.tone(185, 0.24, "square", 0.05, 0.12);
  }

  wispWarning() {
    this.tone(880, 0.4, "sine", 0.06, 0, 1320);
    this.tone(1175, 0.4, "sine", 0.04, 0.08, 1760);
  }

  wispHit() {
    this.tone(660, 0.45, "sawtooth", 0.08, 0, 165);
    this.noiseBurst(0.3, 0.12, 900);
  }

  depthComplete() {
    for (const [i, freq] of [392, 523, 659, 784, 1047].entries()) {
      this.tone(freq, 0.9, "triangle", 0.17, i * 0.13);
      this.tone(freq * 2, 0.6, "sine", 0.05, i * 0.13);
    }
  }

  uiClick() {
    this.tone(740, 0.08, "triangle", 0.1);
  }

  // A slow, drowned arpeggio under everything: two detuned pads and a
  // sparse plucked figure in D minor, scheduled a bar at a time.
  startAmbient() {
    const chords = [
      [146.8, 220, 293.7],
      [116.5, 174.6, 233.1],
      [130.8, 196, 261.6],
      [110, 164.8, 220],
    ];
    let bar = 0;
    const playBar = () => {
      if (!this.ctx) return;
      const chord = chords[bar % chords.length];
      bar++;
      for (const freq of chord) {
        this.tone(freq, 4.6, "sine", 0.035);
        this.tone(freq * 1.003, 4.6, "triangle", 0.018);
      }
      const notes = [587.3, 523.3, 440, 349.2, 440, 523.3];
      notes.forEach((freq, i) => {
        if ((bar + i) % 3 !== 0) this.tone(freq, 1.1, "sine", 0.028, 0.6 + i * 0.62);
      });
      this.ambientTimer = window.setTimeout(playBar, 4000);
    };
    playBar();
  }
}
