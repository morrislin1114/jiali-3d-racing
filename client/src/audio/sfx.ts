export class GameAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private engine: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  muted = false;

  async unlock() {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.18;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") await this.ctx.resume();
    this.ensureEngine();
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.18;
  }

  private ensureEngine() {
    if (!this.ctx || !this.master || this.engine) return;
    this.engine = this.ctx.createOscillator();
    this.engine.type = "sawtooth";
    this.engine.frequency.value = 70;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0.0001;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 980;
    this.engine.connect(filter);
    filter.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.engine.start();
  }

  setEngine(speed: number, boosting: boolean, racing: boolean, rpm = 0.3) {
    if (!this.engine || !this.engineGain || !this.ctx) return;
    const hz = 62 + rpm * 160 + Math.min(80, Math.abs(speed) * 1.6) + (boosting ? 36 : 0);
    this.engine.frequency.setTargetAtTime(hz, this.ctx.currentTime, 0.05);
    this.engineGain.gain.setTargetAtTime(racing ? 0.045 : 0.0001, this.ctx.currentTime, 0.08);
  }

  beep(freq: number, dur = 0.12, type: OscillatorType = "square") {
    if (!this.ctx || !this.master || this.muted) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.value = 0.08;
    g.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start();
    osc.stop(this.ctx.currentTime + dur);
  }

  drift() {
    this.noise(0.08, 0.05);
  }

  nitro() {
    this.beep(180, 0.22, "sawtooth");
    this.noise(0.16, 0.04);
  }

  countdown(n: number) {
    this.beep(n === 0 ? 660 : 330, n === 0 ? 0.28 : 0.12);
  }

  lap() {
    this.beep(520, 0.16);
    this.beep(780, 0.2);
  }

  checkpoint() {
    this.beep(640, 0.12, "triangle");
    this.beep(880, 0.16, "triangle");
  }

  finish() {
    this.beep(523, 0.16);
    setTimeout(() => this.beep(659, 0.16), 120);
    setTimeout(() => this.beep(784, 0.28), 240);
  }

  private noise(dur: number, gain: number) {
    if (!this.ctx || !this.master || this.muted) return;
    const buffer = this.ctx.createBuffer(1, this.ctx.sampleRate * dur, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    src.connect(g);
    g.connect(this.master);
    src.start();
  }
}
