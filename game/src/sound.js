// Sound: every effect is synthesised with WebAudio — no audio files, no
// network. The engine hum follows the player's speed; the music is a small
// bass-and-hat loop that starts with the race.

export function makeSound() {
  const sound = {
    ctx: null,
    master: null,
    engineOsc: null,
    engineOsc2: null,
    engineGain: null,
    engineFilter: null,
    musicTimer: null,
    musicStep: 0,
    muted: false,
    started: false,
  };

  sound.ensure = function ensure() {
    if (sound.ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      sound.ctx = new AC();
      sound.master = sound.ctx.createGain();
      sound.master.gain.value = 0.5;
      sound.master.connect(sound.ctx.destination);
      // Engine: two detuned oscillators through a lowpass, pitch follows speed.
      sound.engineOsc = sound.ctx.createOscillator();
      sound.engineOsc.type = 'sawtooth';
      sound.engineOsc2 = sound.ctx.createOscillator();
      sound.engineOsc2.type = 'square';
      sound.engineFilter = sound.ctx.createBiquadFilter();
      sound.engineFilter.type = 'lowpass';
      sound.engineFilter.frequency.value = 700;
      sound.engineGain = sound.ctx.createGain();
      sound.engineGain.gain.value = 0;
      sound.engineOsc.connect(sound.engineFilter);
      sound.engineOsc2.connect(sound.engineFilter);
      sound.engineFilter.connect(sound.engineGain);
      sound.engineGain.connect(sound.master);
      sound.engineOsc.start();
      sound.engineOsc2.start();
      sound.started = true;
      return true;
    } catch {
      return false;
    }
  };

  sound.resume = function resume() {
    if (sound.ctx && sound.ctx.state === 'suspended') sound.ctx.resume();
  };

  sound.setMuted = function setMuted(m) {
    sound.muted = m;
    if (sound.master) sound.master.gain.value = m ? 0 : 0.5;
  };

  sound.engine = function engine(speedRatio, boosting) {
    if (!sound.ctx || sound.muted) return;
    const t = sound.ctx.currentTime;
    const base = 55 + speedRatio * 165;
    sound.engineOsc.frequency.setTargetAtTime(base, t, 0.05);
    sound.engineOsc2.frequency.setTargetAtTime(base * 1.5 + 3, t, 0.05);
    sound.engineFilter.frequency.setTargetAtTime(500 + speedRatio * 1800 + (boosting ? 1200 : 0), t, 0.08);
    sound.engineGain.gain.setTargetAtTime(0.05 + speedRatio * 0.05, t, 0.1);
  };

  sound.engineOff = function engineOff() {
    if (!sound.ctx) return;
    sound.engineGain.gain.setTargetAtTime(0, sound.ctx.currentTime, 0.1);
  };

  function tone(freq, dur, type, vol, when, slideTo) {
    if (!sound.ctx || sound.muted) return;
    const t = sound.ctx.currentTime + (when || 0);
    const osc = sound.ctx.createOscillator();
    const gain = sound.ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(vol || 0.2, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain);
    gain.connect(sound.master);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  function noise(dur, vol, filterFreq, when) {
    if (!sound.ctx || sound.muted) return;
    const t = sound.ctx.currentTime + (when || 0);
    const len = Math.floor(sound.ctx.sampleRate * dur);
    const buf = sound.ctx.createBuffer(1, len, sound.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = sound.ctx.createBufferSource();
    src.buffer = buf;
    const filter = sound.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq || 1200;
    const gain = sound.ctx.createGain();
    gain.gain.value = vol || 0.25;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(sound.master);
    src.start(t);
  }

  sound.pickup = function pickup() {
    tone(880, 0.12, 'sine', 0.22);
    tone(1318, 0.18, 'sine', 0.2, 0.07);
  };

  sound.boost = function boost() {
    noise(0.5, 0.3, 900);
    tone(220, 0.45, 'sawtooth', 0.12, 0, 660);
  };

  sound.oil = function oil() {
    tone(600, 0.5, 'sine', 0.2, 0, 140);
  };

  sound.bump = function bump() {
    noise(0.12, 0.3, 300);
    tone(90, 0.12, 'square', 0.2);
  };

  sound.beep = function beep(final) {
    tone(final ? 880 : 440, final ? 0.4 : 0.18, 'sine', 0.25);
  };

  sound.fanfare = function fanfare() {
    const notes = [523, 659, 784, 1046, 784, 1046];
    notes.forEach((f, i) => tone(f, 0.22, 'triangle', 0.22, i * 0.13));
  };

  // A tiny loop: a bass line and a hat tick, scheduled a bar at a time.
  const bassLine = [110, 0, 110, 131, 98, 0, 110, 147];
  sound.startMusic = function startMusic() {
    if (!sound.ctx || sound.musicTimer) return;
    sound.musicStep = 0;
    sound.musicTimer = setInterval(() => {
      if (sound.muted || !sound.ctx) return;
      const step = sound.musicStep % 8;
      const bass = bassLine[step];
      if (bass) tone(bass, 0.22, 'triangle', 0.14);
      if (step % 2 === 0) noise(0.03, 0.05, 6000);
      sound.musicStep++;
    }, 230);
  };

  sound.stopMusic = function stopMusic() {
    if (sound.musicTimer) {
      clearInterval(sound.musicTimer);
      sound.musicTimer = null;
    }
  };

  return sound;
}
