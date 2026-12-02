// Sunset Ridge Grand Prix — synthesised sound.
// One file, one job: every sound the game makes, built with WebAudio
// oscillators and filtered noise. No audio files, no network, and the
// context only starts after a user gesture.

export class GameAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
    this.skidGain = null;
    this.skidSource = null;
  }

  // Call from a click or keypress: browsers require a gesture.
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    // Engine hum: a sawtooth whose pitch follows the speed.
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 55;
    const engineFilter = this.ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 420;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(engineFilter);
    engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.ctx.destination);
    this.engineOsc.start();
    // Skid: looped noise through a band-pass, silent until sliding.
    const noiseLen = this.ctx.sampleRate;
    const buffer = this.ctx.createBuffer(1, noiseLen, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < noiseLen; i++) data[i] = Math.random() * 2 - 1;
    this.skidSource = this.ctx.createBufferSource();
    this.skidSource.buffer = buffer;
    this.skidSource.loop = true;
    const skidFilter = this.ctx.createBiquadFilter();
    skidFilter.type = 'bandpass';
    skidFilter.frequency.value = 900;
    skidFilter.Q.value = 0.8;
    this.skidGain = this.ctx.createGain();
    this.skidGain.gain.value = 0;
    this.skidSource.connect(skidFilter);
    skidFilter.connect(this.skidGain);
    this.skidGain.connect(this.ctx.destination);
    this.skidSource.start();
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.engineGain) {
      this.engineGain.gain.value = 0;
    }
    if (this.skidGain) {
      this.skidGain.gain.value = 0;
    }
  }

  // Called every frame while racing: speed in px/s, sliding or not.
  updateEngine(speed, sliding) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const norm = Math.min(1, Math.abs(speed) / 700);
    this.engineOsc.frequency.setTargetAtTime(55 + norm * 165, t, 0.08);
    this.engineGain.gain.setTargetAtTime(0.028 + norm * 0.05, t, 0.1);
    this.skidGain.gain.setTargetAtTime(sliding ? 0.06 : 0, t, 0.06);
  }

  stopEngine() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.engineGain.gain.setTargetAtTime(0, t, 0.1);
    this.skidGain.gain.setTargetAtTime(0, t, 0.05);
  }

  // A short two-note chime when a lap is completed.
  lapChime() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    for (const [offset, freq] of [
      [0, 660],
      [0.12, 880],
    ]) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t + offset);
      gain.gain.exponentialRampToValueAtTime(0.12, t + offset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + offset + 0.35);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t + offset);
      osc.stop(t + offset + 0.4);
    }
  }

  // A low thud when the car scrapes the wall.
  scrapeThud() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(140, t);
    osc.frequency.exponentialRampToValueAtTime(60, t + 0.12);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.08, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.16);
  }

  // Three rising beeps for the start lights, then a long GO tone.
  countdownBeep(final) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = final ? 880 : 440;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.1, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + (final ? 0.5 : 0.18));
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + (final ? 0.55 : 0.22));
  }
}
