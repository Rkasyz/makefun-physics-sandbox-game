// Tumbleforge sound: every effect is synthesised with WebAudio at play time.
// No audio files are shipped, so the game loads nothing over the network.
export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.lastThud = 0;
  }

  ensure() {
    if (!this.ctx) {
      try {
        this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      } catch {
        this.ctx = null;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') void this.ctx.resume();
    return this.ctx;
  }

  setMuted(muted) {
    this.muted = muted;
  }

  tone(freq, dur, type, gain, slideTo) {
    if (this.muted) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const t0 = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  noise(dur, gain, lowpass) {
    if (this.muted) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const t0 = ctx.currentTime;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(ctx.destination);
    src.start(t0);
  }

  // A soft thud scaled by impact speed; throttled so a pile-up is one sound.
  thud(speed) {
    const now = performance.now();
    if (now - this.lastThud < 70) return;
    this.lastThud = now;
    const v = Math.min(1, speed / 40);
    this.tone(90 + v * 60, 0.12, 'sine', 0.12 + v * 0.25, 45);
    this.noise(0.08, 0.05 + v * 0.12, 500);
  }

  snap() {
    this.noise(0.12, 0.25, 1800);
    this.tone(320, 0.08, 'square', 0.08, 120);
  }

  pop() {
    this.tone(520, 0.09, 'sine', 0.15, 880);
  }

  boom() {
    this.noise(0.5, 0.5, 900);
    this.tone(70, 0.45, 'sine', 0.4, 30);
  }

  chime() {
    this.tone(660, 0.18, 'sine', 0.18);
    setTimeout(() => this.tone(880, 0.22, 'sine', 0.18), 110);
    setTimeout(() => this.tone(1320, 0.3, 'sine', 0.16), 230);
  }

  click() {
    this.tone(900, 0.04, 'square', 0.06);
  }
}
