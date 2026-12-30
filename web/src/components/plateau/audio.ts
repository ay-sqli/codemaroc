/**
 * Sons de la voiture, fabriqués par le code : moteur diesel qui suit le régime, démarreur, calage, clignotant,
 * chocs. Rien à télécharger, donc rien à attendre et aucune licence à gérer.
 */
import type { Car } from "./car";

export class CarAudio {
  private ctx: AudioContext | null = null;
  private out!: GainNode;
  private fire!: OscillatorNode;
  private sub!: OscillatorNode;
  private knock!: OscillatorNode;
  private engine!: GainNode;
  private tone!: BiquadFilterNode;
  private road!: GainNode;
  private noise!: AudioBuffer;
  private tick = false;
  on = true;

  /** À appeler dans un geste de l'utilisateur : le navigateur refuse le son avant. */
  unlock() {
    if (!this.on) return;
    try {
      if (!this.ctx) this.build();
      if (this.ctx!.state !== "running") void this.ctx!.resume();
    } catch {
      this.ctx = null; // son indisponible : la simulation marche sans
    }
  }
  setOn(on: boolean) {
    this.on = on;
    if (on) this.unlock();
    else void this.ctx?.suspend();
  }
  private build() {
    const c = (this.ctx = new AudioContext()), t = c.currentTime;
    this.out = c.createGain();
    this.out.gain.value = 0.5;
    const limit = c.createDynamicsCompressor();
    this.out.connect(limit).connect(c.destination);
    this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    this.engine = c.createGain();
    this.engine.gain.value = 0;
    this.tone = c.createBiquadFilter();
    this.tone.type = "lowpass";
    this.tone.frequency.value = 320;
    this.engine.connect(this.tone).connect(this.out);
    const osc = (type: OscillatorType, gain: number) => {
      const o = c.createOscillator(), g = c.createGain();
      o.type = type;
      g.gain.value = gain;
      o.connect(g).connect(this.engine);
      o.start(t);
      return o;
    };
    this.fire = osc("sawtooth", 0.5);
    this.sub = osc("triangle", 0.8);
    // Claquement du diesel : du bruit découpé au rythme des explosions.
    const n = c.createBufferSource(), band = c.createBiquadFilter(), chop = c.createGain();
    n.buffer = this.noise;
    n.loop = true;
    band.type = "bandpass";
    band.frequency.value = 900;
    band.Q.value = 0.8;
    chop.gain.value = 0.1;
    this.knock = c.createOscillator();
    this.knock.type = "square";
    const depth = c.createGain();
    depth.gain.value = 0.1;
    this.knock.connect(depth).connect(chop.gain);
    n.connect(band).connect(chop).connect(this.engine);
    n.start(t);
    this.knock.start(t);
    // roulement
    const r = c.createBufferSource(), low = c.createBiquadFilter();
    r.buffer = this.noise;
    r.loop = true;
    low.type = "lowpass";
    low.frequency.value = 260;
    this.road = c.createGain();
    this.road.gain.value = 0;
    r.connect(low).connect(this.road).connect(this.out);
    r.start(t);
  }
  update(car: Car, time: number) {
    const c = this.ctx;
    if (!c || !this.on) return;
    const t = c.currentTime, f = Math.max(4, car.rpm / 30); // quatre cylindres : deux explosions par tour
    const wob = car.running && car.rpm < 700 ? Math.sin(time * 40) * 1.4 : 0;
    this.fire.frequency.setTargetAtTime(f + wob, t, 0.02);
    this.sub.frequency.setTargetAtTime(f / 2 + wob, t, 0.02);
    this.knock.frequency.setTargetAtTime(f, t, 0.02);
    const loud = car.running ? 0.32 + car.gas * 0.28 + Math.min(0.2, car.rpm / 16000) : car.cranking > 0 ? 0.3 : car.rpm > 30 ? 0.2 : 0;
    this.engine.gain.setTargetAtTime(loud, t, 0.04);
    this.tone.frequency.setTargetAtTime(260 + car.rpm * 0.32 + car.gas * 700, t, 0.05);
    this.road.gain.setTargetAtTime(Math.min(0.16, car.kmh * 0.008), t, 0.1);
    const lit = car.blinker !== "off" && time % 0.72 < 0.36;
    if (lit !== this.tick) {
      this.tick = lit;
      if (car.blinker !== "off" || !lit) this.click(lit ? 1500 : 1100, 0.05);
    }
  }
  private click(freq: number, gain: number) {
    const c = this.ctx;
    if (!c || !this.on) return;
    const o = c.createOscillator(), g = c.createGain(), t = c.currentTime;
    o.frequency.value = freq;
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0004, t + 0.03);
    o.connect(g).connect(this.out);
    o.start(t);
    o.stop(t + 0.04);
  }
  private burst(freq: number, q: number, dur: number, gain: number) {
    const c = this.ctx;
    if (!c || !this.on) return;
    const n = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime;
    n.buffer = this.noise;
    b.type = "bandpass";
    b.frequency.value = freq;
    b.Q.value = q;
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    n.connect(b).connect(g).connect(this.out);
    n.start(t);
    n.stop(t + dur + 0.02);
  }
  /** Barre métallique qui tombe : quelques harmoniques non accordées, puis un rebond. */
  clang() {
    const c = this.ctx;
    if (!c || !this.on) return;
    for (const [at, k] of [[0, 1], [0.42, 0.7], [0.55, 0.35]]) for (const f of [523, 1187, 1893, 2710]) {
      const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at;
      o.frequency.value = f * (1 + at * 0.05);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.16 * k * (600 / f + 0.2), t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0003, t + 0.5);
      o.connect(g).connect(this.out);
      o.start(t);
      o.stop(t + 0.55);
    }
  }
  thud() { this.burst(95, 1.2, 0.24, 2.2); }
  crunch() { this.burst(1700, 3, 0.3, 0.6); }
  gear() { this.burst(420, 2, 0.06, 0.5); }
  stall() { this.burst(70, 1, 0.5, 2.4); }
  chime(good: boolean) {
    const c = this.ctx;
    if (!c || !this.on) return;
    (good ? [660, 880, 1175] : [330, 247]).forEach((f, i) => {
      const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + i * 0.12;
      o.type = "triangle";
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.22, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0004, t + 0.36);
      o.connect(g).connect(this.out);
      o.start(t);
      o.stop(t + 0.4);
    });
  }
  dispose() {
    void this.ctx?.close();
    this.ctx = null;
  }
}
