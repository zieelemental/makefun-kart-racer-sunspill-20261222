// audio.js — all sound is synthesised with WebAudio: a puttering engine
// whose pitch tracks speed, a breezy marimba loop, and one-shot effects for
// pickups, boosts, hits and the countdown. No audio files, no network.

export class GameAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.musicTimer = 0;
    this.step = 0;
  }

  // Browsers require a user gesture; main.js calls this on first input.
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    // Engine: two detuned saws through a lowpass, pitch set per frame.
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc2 = this.ctx.createOscillator();
    this.engineOsc2.type = 'square';
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 700;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(this.engineFilter);
    this.engineOsc2.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.engineOsc.start(); this.engineOsc2.start();
  }

  setEngine(speedFrac, racing) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const pitch = 55 + speedFrac * 165;
    this.engineOsc.frequency.setTargetAtTime(pitch, t, 0.05);
    this.engineOsc2.frequency.setTargetAtTime(pitch * 1.5 + 3, t, 0.05);
    this.engineFilter.frequency.setTargetAtTime(500 + speedFrac * 1600, t, 0.08);
    this.engineGain.gain.setTargetAtTime(racing && !this.muted ? 0.045 + speedFrac * 0.05 : 0, t, 0.1);
  }

  tone(freq, dur, { type = 'sine', vol = 0.16, slideTo = null, delay = 0 } = {}) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain); gain.connect(this.master);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }

  noise(dur, { vol = 0.14, from = 400, to = 2400, delay = 0 } = {}) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource(); src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass'; filter.Q.value = 1.1;
    filter.frequency.setValueAtTime(from, t0);
    filter.frequency.exponentialRampToValueAtTime(to, t0 + dur);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(filter); filter.connect(gain); gain.connect(this.master);
    src.start(t0);
  }

  pickup() { this.tone(880, 0.12, { type: 'triangle' }); this.tone(1318, 0.16, { type: 'triangle', delay: 0.07 }); }
  itemReady() { [659, 880, 1174].forEach((f, i) => this.tone(f, 0.13, { type: 'triangle', delay: i * 0.06 })); }
  boost() { this.noise(0.55, { vol: 0.16, from: 500, to: 3200 }); this.tone(220, 0.5, { type: 'sawtooth', vol: 0.05, slideTo: 660 }); }
  driftBoost() { this.noise(0.4, { vol: 0.12, from: 900, to: 3600 }); }
  shieldUp() { this.tone(523, 0.3, { type: 'sine', slideTo: 1046 }); }
  shieldPop() { this.noise(0.25, { vol: 0.15, from: 1800, to: 500 }); this.tone(392, 0.25, { type: 'triangle', slideTo: 196 }); }
  slick() { this.tone(300, 0.28, { type: 'sine', slideTo: 90 }); }
  firefly() { this.tone(1568, 0.35, { type: 'sine', vol: 0.1, slideTo: 2093 }); }
  crown() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.3, { type: 'triangle', delay: i * 0.09 })); }
  spin() { this.tone(740, 0.7, { type: 'square', vol: 0.07, slideTo: 140 }); this.noise(0.4, { vol: 0.1, from: 1200, to: 300 }); }
  bump() { this.noise(0.12, { vol: 0.1, from: 300, to: 120 }); }
  countBeep(final) { this.tone(final ? 1046 : 523, final ? 0.55 : 0.22, { type: 'square', vol: 0.11 }); }
  lapJingle(final) { [784, 988, 1174, final ? 1568 : 1318].forEach((f, i) => this.tone(f, 0.22, { type: 'triangle', delay: i * 0.09 })); }
  fanfare() { [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) => this.tone(f, 0.42, { type: 'triangle', vol: 0.15, delay: i * 0.16 })); }

  // A sunny 8th-note marimba loop in C major pentatonic over a soft bass.
  updateMusic(dt, playing) {
    if (!this.ctx || this.muted || !playing) return;
    this.musicTimer -= dt;
    if (this.musicTimer > 0) return;
    this.musicTimer = 0.21;
    const melody = [523, 0, 659, 784, 0, 659, 880, 784, 659, 0, 587, 659, 0, 523, 587, 0,
                    440, 0, 523, 659, 0, 587, 659, 523, 587, 0, 494, 587, 0, 0, 0, 0];
    const bass = [131, 0, 0, 0, 175, 0, 0, 0, 196, 0, 0, 0, 147, 0, 0, 0];
    const note = melody[this.step % melody.length];
    if (note) this.tone(note, 0.24, { type: 'triangle', vol: 0.055 });
    const root = bass[this.step % bass.length];
    if (root) this.tone(root, 0.5, { type: 'sine', vol: 0.09 });
    if (this.step % 4 === 2) this.noise(0.05, { vol: 0.02, from: 6000, to: 8000 });
    this.step++;
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }
}
