/**
 * Mécanique de la voiture de la simulation : Peugeot 308 (2021-2023), 1.5 diesel 130, boîte manuelle 6.
 *
 * Cotes : notice Peugeot. Comportements repris de la notice : démarrage au point mort, embrayage à fond ;
 * après un calage, relâcher l'embrayage puis le renfoncer à fond relance le moteur ; frein de
 * stationnement électrique qui se desserre seul au démarrage ; bague à soulever pour la marche arrière.
 * Rapports, inertie et courbe de couple : valeurs plausibles pour ce moteur, pas des données constructeur.
 *
 * Aucune dépendance : ce fichier tourne aussi sous Node (scripts/check-plateau.ts).
 * Repère du plan : x à droite, y vers le haut, `a` en radians ; la pose est celle de l'essieu arrière.
 */
export const CAR = {
  length: 4.365, width: 1.85, widthMirrors: 2.062, height: 1.46,
  wheelbase: 2.675, front: 0.9, rear: 0.785, track: 1.555, wheelR: 0.316, tyre: 0.205,
  mirrorX: 1.95,
  /** Épaules et yeux du conducteur, devant l'essieu arrière ; à gauche de l'axe. */
  shoulderX: 1.2, eyeX: 1.25, driverSide: 0.37, eyeY: 1.17,
} as const;
/** Rayon mini suivi par l'essieu arrière : 10,51 m de diamètre de braquage. */
export const MIN_RADIUS = Math.sqrt(5.255 ** 2 - CAR.wheelbase ** 2) - (CAR.track + CAR.tyre) / 2;
/** Volant de butée à centre : 1,4 tour. */
export const WHEEL_MAX = 1.4 * 2 * Math.PI;
export const STEER_MAX = Math.atan(CAR.wheelbase / MIN_RADIUS);

export type Gear = -1 | 0 | 1 | 2 | 3 | 4 | 5 | 6;
const RATIO: Record<Gear, number> = { [-1]: -3.42, 0: 0, 1: 3.54, 2: 1.92, 3: 1.28, 4: 0.91, 5: 0.67, 6: 0.56 };
const FINAL = 3.87;
const MASS = 1510; // voiture, conducteur, examinateur, inertie des roues
const JE = 0.24; // moteur et volant d'inertie
const RPM = 30 / Math.PI;
export const IDLE = 800;
const STALL = 400;
/** Course de l'embrayage : 1 = pédale à fond. Le disque commence à prendre en dessous de BITE. */
export const BITE = 0.66;
export const GRIP = 0.2;
const CLUTCH_MAX = 400;
/** Au-delà, l'embrayage est considéré « à fond ». */
export const CLUTCH_DOWN = 0.9;

const CURVE: [number, number][] = [[0, 0], [400, 95], [800, 140], [1000, 165], [1250, 225], [1500, 280], [1750, 300], [2500, 290], [3000, 268], [3750, 243], [4500, 165], [5000, 0]];
function fullTorque(rpm: number) {
  for (let i = 1; i < CURVE.length; i++) {
    const [r1, t1] = CURVE[i];
    if (rpm <= r1) {
      const [r0, t0] = CURVE[i - 1];
      return t0 + ((t1 - t0) * (rpm - r0)) / (r1 - r0);
    }
  }
  return 0;
}
/** Couple maxi que laisse passer l'embrayage selon la pédale. */
export function clutchTorque(pedal: number) {
  const s = Math.min(1, Math.max(0, (BITE - pedal) / (BITE - GRIP)));
  return CLUTCH_MAX * s ** 1.9;
}

export type CarEvent = "start" | "stall" | "crunch" | "gear" | "epbOn" | "epbOff" | "needClutch" | "needNeutral" | "needStop" | "needBrake" | "needRing" | "stop" | "indicator";
export interface Pose { x: number; y: number; a: number }
export interface Input {
  /** Pédales : 0 relâchée, 1 à fond. */
  clutch: number; brake: number; gas: number;
}
export type Blinker = "off" | "left" | "right" | "hazard";

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export class Car {
  /** Cotes, lues par les règles et la vue. */
  readonly dim = CAR;
  x = 0; y = 0; a = 0;
  /** Vitesse signée (m/s), positive en marche avant. */
  v = 0;
  /** Accélération ressentie (m/s²), pour l'assiette de la caisse. */
  acc = 0;
  /** Angle du volant (rad), positif vers la gauche. */
  wheel = 0;
  gear: Gear = 0;
  /** Position réelle des pédales (elles suivent le pied avec une vitesse limitée). */
  clutch = 0; brake = 0; gas = 0;
  /** Régime moteur (rad/s). */
  w = 0;
  running = false;
  cranking = 0;
  /** Calé : la notice permet le redémarrage automatique à l'embrayage. */
  stalled = false;
  private clutchLifted = false;
  epb = true;
  stalls = 0;
  distance = 0;
  blinker: Blinker = "off";
  /** Secousse du calage, qui s'amortit. */
  shake = 0;
  events: CarEvent[] = [];
  private integral = 0;
  private blinkArmed = false;
  /** Secondes depuis le dernier appui sur le frein. */
  private offBrake = Infinity;

  constructor(pose?: Pose) {
    if (pose) this.place(pose);
  }
  get rpm() { return this.w * RPM; }
  get kmh() { return Math.abs(this.v) * 3.6; }
  /** Braquage moyen des roues avant (rad). */
  get steer() { return (this.wheel / WHEEL_MAX) * STEER_MAX; }
  get curvature() { return Math.tan(this.steer) / CAR.wheelbase; }
  get pose(): Pose { return { x: this.x, y: this.y, a: this.a }; }
  get stopped() { return Math.abs(this.v) < 0.03; }

  /** Pose la voiture à l'arrêt, frein serré. `keep` garde le moteur dans son état. */
  place(p: Pose, keep = false) {
    Object.assign(this, { x: p.x, y: p.y, a: p.a, v: 0, acc: 0, wheel: 0, gear: 0, epb: true, shake: 0, blinker: "off", offBrake: Infinity });
    if (!keep) Object.assign(this, { running: false, w: 0, stalled: false, cranking: 0 });
  }

  /* ───── commandes ───── */
  /** Bouton START/STOP. */
  startStop() {
    if (this.running) {
      if (!this.stopped) return void this.events.push("needStop");
      this.running = false;
      this.stalled = false;
      if (!this.epb) { this.epb = true; this.events.push("epbOn"); }
      return void this.events.push("stop");
    }
    if (this.cranking > 0) return;
    if (this.clutch < CLUTCH_DOWN) return void this.events.push("needClutch");
    if (this.gear !== 0) return void this.events.push("needNeutral");
    this.crank();
  }
  private crank() {
    this.cranking = 0.75;
    this.stalled = false;
    this.events.push("start");
  }
  /** Levier : renvoie faux si le rapport refuse de passer. `ring` : bague soulevée. */
  shift(g: Gear, ring = true): boolean {
    if (g === this.gear) return true;
    if (g === -1 && !ring) { this.events.push("needRing"); return false; }
    if (g === 0) {
      this.gear = 0;
      this.events.push("gear");
      return true;
    }
    if (this.clutch < 0.72 && (this.running || !this.stopped)) { this.events.push("crunch", "needClutch"); return false; }
    // Marche arrière : à l'arrêt seulement ; la première refuse aussi si l'on recule encore vite.
    if ((g === -1 && this.v > 0.25) || (g > 0 && this.v < -0.4) || (g === -1 && this.v < -1.5)) { this.events.push("crunch", "needStop"); return false; }
    this.gear = g;
    this.events.push("gear");
    return true;
  }
  /** Frein de stationnement électrique : tirer serre, pousser desserre (pied sur le frein, ou à peine levé : on peut jouer à un doigt). */
  toggleEpb() {
    if (this.epb) {
      if (this.offBrake > 1.5) return void this.events.push("needBrake");
      this.epb = false;
      this.events.push("epbOff");
    } else {
      this.epb = true;
      this.events.push("epbOn");
    }
  }
  setBlinker(b: Blinker) {
    this.blinker = this.blinker === b ? "off" : b;
    this.blinkArmed = false;
    this.events.push("indicator");
  }
  /** Tourne le volant de `d` radians. */
  turn(d: number) { this.wheel = clamp(this.wheel + d, -WHEEL_MAX, WHEEL_MAX); }

  /* ───── calcul ───── */
  /** Avance de `dt` secondes. `held` : les mains tiennent le volant. */
  update(dt: number, input: Input, held = true) {
    if (!(dt > 0)) return; // première image : aucune durée écoulée
    const n = Math.max(1, Math.ceil(dt / 0.004)), h = dt / n;
    for (let i = 0; i < n; i++) this.tick(h, input, held);
  }
  private follow(cur: number, to: number, up: number, down: number, h: number) {
    return cur < to ? Math.min(to, cur + up * h) : Math.max(to, cur - down * h);
  }
  private tick(h: number, input: Input, held: boolean) {
    this.clutch = this.follow(this.clutch, input.clutch, 7, 7, h);
    this.brake = this.follow(this.brake, input.brake, 6, 8, h);
    this.gas = this.follow(this.gas, input.gas, 5, 8, h);
    this.offBrake = this.brake >= 0.12 ? 0 : this.offBrake + h;

    // Redémarrage après calage : relâcher l'embrayage, puis le renfoncer à fond.
    if (this.stalled) {
      if (this.clutch < 0.5) this.clutchLifted = true;
      else if (this.clutchLifted && this.clutch >= CLUTCH_DOWN) this.crank();
    }

    const G = RATIO[this.gear] * FINAL; // tours moteur par tour de roue
    const r = CAR.wheelR;

    /* 1. moteur seul */
    let torque = 0;
    const rpm = this.rpm;
    if (this.cranking > 0) {
      this.cranking -= h;
      torque = clamp((260 / RPM - this.w) * 8, -80, 80);
      if (this.cranking <= 0) { this.running = true; this.w = Math.max(this.w, 700 / RPM); this.integral = 12; }
    } else if (this.running) {
      const drag = 9 + rpm * 0.009;
      // Régulateur de ralenti : il injecte plus quand le régime tombe, dans la limite du couple disponible.
      const err = (IDLE - rpm) / RPM;
      this.integral = clamp(this.integral + err * 22 * h, 0, 80);
      const idle = clamp(err * 8 + this.integral, 0, fullTorque(rpm) * 0.9);
      // L'accélérateur demande un couple qui diminue quand le régime monte : à vide, le moteur se stabilise.
      const ask = this.gas > 0.01 ? clamp(1.15 * this.gas ** 0.9 - (0.25 * (1 - this.gas) * Math.max(0, rpm - IDLE)) / 1000, 0, 1) : 0;
      torque = Math.min(fullTorque(rpm), ask * fullTorque(rpm) + idle) - drag;
      if (rpm < STALL) {
        this.running = false;
        this.stalled = true;
        this.clutchLifted = false;
        this.stalls++;
        this.shake = 1;
        this.events.push("stall");
      }
    } else {
      // Moteur arrêté : compression et frottements.
      torque = -Math.sign(this.w) * Math.min(65, (Math.abs(this.w) * JE) / h);
    }
    this.w = Math.max(0, this.w + (torque / JE) * h);

    /* 2. voiture seule */
    const v0 = this.v;
    this.v -= (Math.sign(this.v) * 0.42 * this.v * this.v * h) / MASS;

    /* 3. embrayage et freins : frottements, résolus ensemble pour rester stables à l'arrêt */
    // Le desserrage automatique : rapport engagé, moteur tournant, l'embrayage tire et le pied accélère.
    if (this.epb && this.running && this.gear !== 0 && this.gas > 0.04 && clutchTorque(this.clutch) > 24) {
      this.epb = false;
      this.events.push("epbOff");
    }
    const engineOff = !this.running && this.cranking <= 0;
    const cMax = this.gear ? clutchTorque(this.clutch) * h : 0;
    const bMax = (this.brake ** 1.4 * MASS * 9.2 + (this.epb ? MASS * 3.2 : 0) + MASS * 9.81 * 0.0125) * h;
    let pc = 0, pb = 0;
    const g = G / r, kc = 1 / JE + (g * g) / MASS;
    for (let i = 0; i < 12; i++) {
      if (cMax) {
        // Impulsion qui égalise moteur et boîte, limitée par ce que l'embrayage peut passer.
        const next = clamp(pc + (this.w - this.v * g) / kc, -cMax, cMax), d = next - pc;
        pc = next;
        this.w -= d / JE;
        this.v += (d * g) / MASS;
        if (engineOff) {
          // Moteur calé en prise : il retient la voiture.
          const hold = clamp(-this.w * JE, -60 * h, 60 * h);
          this.w += hold / JE;
        }
      }
      const nb = clamp(pb - this.v * MASS, -bMax, bMax), db = nb - pb;
      pb = nb;
      this.v += db / MASS;
    }
    if (engineOff && !cMax) this.w = Math.max(0, this.w);
    if (Math.abs(this.v) < 1e-4) this.v = 0;
    this.acc += ((this.v - v0) / h - this.acc) * Math.min(1, h * 14);
    this.shake = Math.max(0, this.shake - h * 1.6);

    /* 4. direction et trajectoire */
    if (!held) {
      // Le volant revient quand la voiture roule, presque pas au pas.
      const back = Math.min(5, Math.max(0, Math.abs(this.v) - 0.5) * 1.5) * h;
      this.wheel -= Math.sign(this.wheel) * Math.min(Math.abs(this.wheel), back);
    }
    // Adhérence : au-delà, la voiture élargit au lieu de tourner.
    let k = this.curvature;
    const kMax = 7.5 / Math.max(0.1, this.v * this.v);
    k = clamp(k, -kMax, kMax);
    const s = this.v * h;
    const a1 = this.a + k * s, am = this.a + (k * s) / 2;
    this.x += s * Math.cos(am);
    this.y += s * Math.sin(am);
    this.a = a1;
    this.distance += Math.abs(s);

    /* 5. clignotant : retour automatique après le virage */
    if (this.blinker === "left" || this.blinker === "right") {
      const side = this.blinker === "left" ? 1 : -1;
      if (this.wheel * side > 1.6) this.blinkArmed = true;
      else if (this.blinkArmed && this.wheel * side < 0.5) { this.blinker = "off"; this.blinkArmed = false; }
    }
  }
  /** Choc (trottoir) : freine d'un coup et secoue la caisse. */
  bump(loss: number) {
    this.v *= 1 - loss;
    this.shake = Math.max(this.shake, 0.6);
  }
  takeEvents(): CarEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }
}
