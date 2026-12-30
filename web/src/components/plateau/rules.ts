/**
 * Déroulé et règles de l'épreuve de manœuvres.
 *
 * Règles reprises du guide d'évaluation (arrêté n° 2709-10, annexe 4) : deux essais par manœuvre ; monter sur
 * le trottoir ou renverser une barre est éliminatoire ; 20 m de marche arrière sans s'arrêter ; pas plus de deux
 * corrections au stationnement, roues droites à la fin ; trois calages = inapte.
 * Les tolérances en centimètres sont les nôtres : le texte n'en donne pas.
 */
import type { Car } from "./car";
import type { Bar, Plan, T2 } from "./plan";

export type Mode = "guide" | "examen";
export type Fault = "bar" | "kerb" | "stalls" | "stopped" | "side" | "moves";
export type RuleEvent =
  | { type: "step"; index: number }
  | { type: "bar"; bar: Bar; vx: number; vy: number }
  | { type: "kerb"; wheel: number; up: boolean }
  | { type: "wall" }
  | { type: "fault"; fault: Fault; out: boolean }
  | { type: "end"; passed: boolean };

export const FAULTS: Record<Fault, T2> = {
  bar: ["Barre touchée", "لمس العمود"],
  kerb: ["Trottoir monté", "الصعود فوق الرصيف"],
  stalls: ["Trois calages", "توقف المحرك ثلاث مرات"],
  stopped: ["Arrêt pendant la marche arrière", "توقف أثناء الرجوع إلى الخلف"],
  side: ["Barre contournée du mauvais côté", "المرور من الجهة الخطأ للعمود"],
  moves: ["Plus de deux corrections", "أكثر من تصحيحين"],
};

/** Rayon d'une barre métallique. */
export const BAR_R = 0.025;
const near = (a: number, b: number, deg: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) <= (deg * Math.PI) / 180;
const UP = Math.PI / 2;

function inPoly(poly: [number, number][], x: number, y: number) {
  let r = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [a, b] = poly[i], [c, d] = poly[j];
    if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a) r = !r;
  }
  return r;
}

export class Exam {
  index = 0;
  /** Essais déjà ratés à l'étape en cours. */
  misses = 0;
  /** Étape en échec : il faut la recommencer (ou l'examen est fini). */
  fault: Fault | null = null;
  over: "passed" | "failed" | null = null;
  fallen = new Set<string>();
  /** Roues sur le trottoir : avant gauche, avant droite, arrière gauche, arrière droite. */
  onKerb = [false, false, false, false];
  faults: { fault: Fault; step: number }[] = [];
  time = 0;
  private still = 0;
  private moved = false;
  private lastDir = 0;
  private moves = 0;
  private lastY = 0;
  private stalls0: number;
  private safe: { x: number; y: number; a: number };

  readonly plan: Plan;
  readonly mode: Mode;
  constructor(plan: Plan, mode: Mode, car: Car, index = 0) {
    this.plan = plan;
    this.mode = mode;
    this.index = index;
    this.stalls0 = car.stalls;
    this.safe = car.pose;
    this.lastY = car.y;
  }
  get step() { return this.plan.steps[this.index]; }
  get startPose() { const { x, y, a } = this.step.path[0]; return { x, y, a }; }
  stalls(car: Car) { return car.stalls - this.stalls0; }

  /** Recommence l'étape en cours, voiture replacée. */
  retry(car: Car) {
    car.place(this.startPose, true);
    this.fallen.clear();
    this.onKerb = [false, false, false, false];
    this.fault = null;
    this.safe = car.pose;
    this.enter(car);
  }
  private enter(car: Car) {
    this.still = 0;
    this.moved = false;
    this.lastDir = 0;
    this.moves = 0;
    this.lastY = car.y;
  }
  private corners(car: Car): [number, number][] {
    const c = Math.cos(car.a), s = Math.sin(car.a), { rear, wheelbase, front, width } = car.dim, W = width / 2, E = wheelbase + front;
    return ([[-rear, -W], [E, -W], [E, W], [-rear, W]] as const).map(([u, v]) => [car.x + u * c - v * s, car.y + u * s + v * c]);
  }
  /** Distance signée (m) entre les épaules du conducteur et le trait : positive s'il reste à avancer vers le bas. */
  toMark(car: Car) { return car.y + car.dim.shoulderX * Math.sin(car.a) - this.plan.mark.y; }

  private fail(fault: Fault, out: boolean, ev: RuleEvent[]) {
    this.faults.push({ fault, step: this.index });
    ev.push({ type: "fault", fault, out });
    if (this.mode === "guide" && (fault === "bar" || fault === "kerb" || fault === "stalls")) return;
    this.fault = fault;
    this.misses++;
    if (this.mode === "examen" && (out || this.misses >= 2)) this.end(false, ev);
  }
  private end(passed: boolean, ev: RuleEvent[]) {
    this.over = passed ? "passed" : "failed";
    ev.push({ type: "end", passed });
  }

  update(dt: number, car: Car): RuleEvent[] {
    const ev: RuleEvent[] = [];
    if (this.over) return ev;
    this.time += dt;
    const c = Math.cos(car.a), s = Math.sin(car.a), dir = Math.sign(car.v), d = car.dim, L = d.wheelbase, TR = d.track / 2;

    /* barres : la carrosserie ou un rétroviseur les renverse */
    for (const b of this.plan.bars) {
      if (this.fallen.has(b.id)) continue;
      const dx = b.x - car.x, dy = b.y - car.y, u = dx * c + dy * s, v = Math.abs(-dx * s + dy * c);
      const body = Math.hypot(Math.max(-d.rear - u, 0, u - L - d.front), Math.max(v - d.width / 2, 0));
      const mirror = Math.hypot(Math.max(Math.abs(u - d.mirrorX) - 0.1, 0), Math.max(v - d.widthMirrors / 2, 0));
      if (Math.min(body, mirror) > BAR_R) continue;
      this.fallen.add(b.id);
      const w = car.v * car.curvature;
      ev.push({ type: "bar", bar: b, vx: car.v * c - w * dy, vy: car.v * s + w * dx });
      this.fail("bar", true, ev);
      if (this.over) return ev;
    }
    /* trottoirs : une roue qui monte */
    ([[L, TR], [L, -TR], [0, TR], [0, -TR]] as const).forEach(([u, v], i) => {
      const x = car.x + u * c - v * s, y = car.y + u * s + v * c;
      const on = this.plan.kerbs.some((k) => inPoly(k, x, y));
      if (on === this.onKerb[i]) return;
      const first = on && !this.onKerb.some(Boolean);
      this.onKerb[i] = on;
      ev.push({ type: "kerb", wheel: i, up: on });
      if (first && !this.over) this.fail("kerb", true, ev);
    });
    if (this.over) return ev;
    /* limites du terrain */
    const q = this.plan.bounds;
    if (this.corners(car).some(([x, y]) => x < q.x0 || x > q.x1 || y < q.y0 || y > q.y1)) {
      Object.assign(car, this.safe);
      if (Math.abs(car.v) > 0.3) ev.push({ type: "wall" });
      car.v = 0;
    } else this.safe = car.pose;

    if (this.mode === "examen" && this.stalls(car) >= 3) {
      this.fail("stalls", true, ev);
      return ev;
    }
    if (this.fault) return ev;

    /* manœuvres comptées : chaque changement de sens après le premier */
    if (Math.abs(car.v) > 0.08) {
      if (this.lastDir && dir !== this.lastDir) this.moves++;
      this.lastDir = dir;
      this.moved = true;
      this.still = 0;
    } else this.still += dt;

    const id = this.step.id;
    if (id === "arriere" && this.moved && this.still > 0.6 && this.progress(car) > 0.06 && this.progress(car) < 0.88) this.fail("stopped", false, ev);
    else if (id === "barre" && this.lastY < this.plan.pole.y && car.y >= this.plan.pole.y && car.x > this.plan.pole.x) this.fail("side", false, ev);
    else if (id === "creneau" && this.moves > 5) this.fail("moves", false, ev);
    this.lastY = car.y;
    if (this.fault) return ev;

    if (this.done(car)) {
      if (this.index === this.plan.steps.length - 1) this.end(true, ev);
      else {
        this.index++;
        this.misses = 0;
        this.enter(car);
        ev.push({ type: "step", index: this.index });
      }
    }
    return ev;
  }
  /** Part de la marche arrière déjà faite, de 0 à 1. */
  private progress(car: Car) {
    const p = this.step.path, y0 = p[0].y, y1 = p[p.length - 1].y;
    return (car.y - y0) / (y1 - y0);
  }

  private done(car: Car): boolean {
    const p = this.plan, stop = car.stopped && this.still > 0.35, end = this.step.path[this.step.path.length - 1];
    const all = (t: (x: number, y: number) => boolean) => this.corners(car).every(([x, y]) => t(x, y));
    switch (this.step.id) {
      case "depart":
      case "avancer":
        return stop && near(car.a, UP, 7) && Math.abs(car.x - p.lineX) < 0.75 && car.y > end.y - 2.5;
      case "arriere":
        return stop && this.progress(car) >= 0.88 && near(car.a, UP, 12);
      case "barre":
        return car.x > 1 && near(car.a, 0, 25);
      case "creneau":
        return stop && this.parked(car) && Math.abs(car.wheel) < 0.7;
      case "demitour":
        return p.id === "examen" ? car.x < 3.5 && car.v > 0 && near(car.a, Math.PI, 30) : car.y < 13.5 && car.v > 0 && near(car.a, -UP, 25);
      case "avancer2":
        return car.y > end.y - 2 && car.x < p.pole.x - 1.05;
      case "poteau":
        return stop && Math.abs(car.y - p.pole.y) < 0.45 && car.x < p.pole.x - 1.05 && near(car.a, UP, 12);
      case "tour":
      case "trait":
        return stop && near(car.a, -UP, 10) && Math.abs(car.x - end.x) < 1.1 && Math.abs(this.toMark(car)) < 0.45;
      case "garage":
        return stop && this.inGarage(car);
      case "sortie":
        // Dehors, et assez tourné (ou assez loin) pour repartir en avant sans toucher le garage.
        return stop && all((x) => x > p.garage.x1 + 0.05) && (!near(car.a, Math.PI, 35) || car.x > p.garage.x1 + 6.5);
      default:
        return stop && Math.hypot(car.x - end.x, car.y - end.y) < 1.8 && near(car.a, end.a, 20);
    }
  }
  /** Les quatre coins dans la place, voiture parallèle au trottoir. */
  parked(car: Car) {
    const q = this.plan.park;
    return !!q && near(car.a, 0, 7) && this.corners(car).every(([x, y]) => x > q.x0 - 0.02 && x < q.x1 + 0.02 && y > q.y0 - 0.1 && y < q.y1 + 0.03);
  }
  inGarage(car: Car) {
    const g = this.plan.garage;
    return near(car.a, Math.PI, 12) && this.corners(car).every(([x, y]) => x < g.x1 && x > g.x0 && y > g.y0 - 0.05 && y < g.y1 + 0.05);
  }
}
