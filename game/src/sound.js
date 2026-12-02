// Synthesised sound: no audio files anywhere. A WebAudio engine hum
// follows the player's speed, a bass line loops underneath, and short
// blips cover the countdown, pickups, boosts and spins. Everything is
// created lazily on the first key press, so browsers never complain
// about autoplay.

const BASS_LINE = [55.0, 0, 55.0, 65.41, 55.0, 0, 82.41, 73.42, 49.0, 0, 49.0, 58.27, 65.41, 0, 73.42, 82.41];
const STEP_SECONDS = 60 / 116 / 2;

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
    this.engineFilter = null;
    this.musicTimer = null;
    this.nextNote = 0;
    this.noteIndex = 0;
    this._noise = null;
  }

  // Build the graph. Call from a user gesture (key or click).
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new Ctx();
    } catch {
      return;
    }
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(this.ctx.destination);

    // The engine: a sawtooth through a low-pass, pitched by speed.
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 52;
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 520;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.engineOsc.start();

    // The bass loop: a quiet scheduler that stays a bar ahead.
    this.nextNote = this.ctx.currentTime + 0.1;
    this.noteIndex = 0;
    this.musicTimer = window.setInterval(() => this.scheduleBass(), 170);
  }

  scheduleBass() {
    if (!this.ctx) return;
    while (this.nextNote < this.ctx.currentTime + 0.45) {
      const freq = BASS_LINE[this.noteIndex % BASS_LINE.length];
      if (freq > 0) this.bassNote(freq, this.nextNote, STEP_SECONDS * 0.92);
      this.nextNote += STEP_SECONDS;
      this.noteIndex += 1;
    }
  }

  bassNote(freq, when, dur) {
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = freq;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(0.16, when + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, when + dur);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(when);
    osc.stop(when + dur + 0.05);
  }

  // The engine hum, called every frame while racing.
  setEngine(speedNorm, boosting, running) {
    if (!this.ctx || !this.engineGain) return;
    const t = this.ctx.currentTime;
    const level = running ? 0.045 + speedNorm * 0.085 : 0;
    this.engineGain.gain.setTargetAtTime(level, t, 0.08);
    this.engineOsc.frequency.setTargetAtTime(52 + speedNorm * 175 + (boosting ? 42 : 0), t, 0.06);
    this.engineFilter.frequency.setTargetAtTime(480 + speedNorm * 1500, t, 0.1);
  }

  blip(freq, dur, type, vol, when = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + when;
    const osc = this.ctx.createOscillator();
    osc.type = type || 'sine';
    osc.frequency.value = freq;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(vol || 0.2, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  countBeep(final) {
    this.blip(final ? 880 : 440, final ? 0.5 : 0.16, 'square', 0.14);
  }

  chime() {
    this.blip(987.77, 0.22, 'sine', 0.22);
    this.blip(1318.5, 0.3, 'sine', 0.18, 0.07);
  }

  fanfare() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.blip(f, 0.4, 'triangle', 0.2, i * 0.13));
  }

  thud() {
    this.blip(70, 0.25, 'sine', 0.3);
  }

  whoosh() {
    if (!this.ctx) return;
    if (!this._noise) {
      const len = this.ctx.sampleRate;
      const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this._noise = buffer;
    }
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this._noise;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.1;
    filter.frequency.setValueAtTime(380, t);
    filter.frequency.exponentialRampToValueAtTime(2600, t + 0.45);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.22, t + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start(t);
    src.stop(t + 0.55);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }
}
