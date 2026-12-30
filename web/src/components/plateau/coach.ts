/** Conseils pendant l'entraînement : quoi faire maintenant, quelle distance reste, où mettre le volant. */
import type { Car, Gear } from "./car";
import type { T2 } from "./plan";
import type { Exam } from "./rules";

export type Focus = "clutch" | "brake" | "gas" | "gear" | "start" | "epb" | "wheel";
export interface Tip { text: T2; focus?: Focus; /** Rapport à passer. */ gear?: Gear }

/**
 * Vitres arrière droites, là où le regard les traverse (x de la voiture, à hauteur des yeux) : la petite vitre
 * fixe du montant, puis le milieu de la vitre de porte. `z` : plan des vitres ; `eye` : tête tournée vers elles.
 * Taille de la petite vitre estimée, la notice ne la donne pas.
 */
export const SIDE_GLASS = { small: [-0.41, -0.12], middle: [0.28, 0.6], z: 0.74, eye: [1.18, -0.234] } as const;

const m1 = (v: number) => Math.abs(v).toFixed(1);
const fr = (v: number) => m1(v).replace(".", ",");

export interface Measure { text: T2; hit: boolean; glass?: boolean }

export class Coach {
  private i = 0;
  private step = -1;
  reset() { this.step = -1; }

  /** Avance le long du trajet conseillé, sans revenir en arrière. */
  private follow(car: Car, exam: Exam) {
    const p = exam.step.path;
    if (this.step !== exam.index) {
      this.step = exam.index;
      this.i = 0;
    }
    let best = Infinity, at = this.i;
    for (let k = this.i; k < Math.min(p.length, this.i + 160); k++) {
      const s = p[k], d = Math.hypot(s.x - car.x, s.y - car.y) + 0.8 * Math.abs(Math.atan2(Math.sin(s.a - car.a), Math.cos(s.a - car.a)));
      if (d < best - 1e-3) { best = d; at = k; }
    }
    this.i = at;
    // Tout au bout d'un tronçon : c'est le sens suivant qui compte.
    for (let k = at; k < Math.min(p.length, at + 8); k++) if (p[k].dir !== p[at].dir) return p[k];
    return p[at];
  }

  tip(car: Car, exam: Exam): Tip {
    if (car.cranking > 0) return { text: ["Le moteur démarre.", "المحرك ينطلق."] };
    if (!car.running) {
      if (car.stalled) return { text: ["Calé. Relâche l'embrayage, puis renfonce-le à fond : le moteur repart.", "توقف المحرك. حرر القابض ثم اضغط عليه إلى الآخر: سيعود المحرك للعمل."], focus: "clutch" };
      if (car.gear !== 0) return { text: ["Embrayage à fond, puis levier au point mort.", "اضغط القابض إلى الآخر ثم ضع المبدل في الوضع المحايد."], focus: car.clutch < 0.72 ? "clutch" : "gear", gear: 0 };
      if (car.clutch < 0.9) return { text: ["Enfonce l'embrayage à fond : glisse la pédale vers le haut.", "اضغط القابض إلى الآخر: اسحب الدواسة إلى الأعلى."], focus: "clutch" };
      return { text: ["Appuie sur START/STOP.", "اضغط على START/STOP."], focus: "start" };
    }
    const s = this.follow(car, exam), back = s.dir < 0, right = back ? car.gear === -1 : car.gear > 0;
    if (!car.stopped) return { text: exam.step.text };
    if (!right) {
      if (car.clutch < 0.72) return { text: ["Embrayage à fond pour changer de vitesse.", "اضغط القابض إلى الآخر لتغيير السرعة."], focus: "clutch" };
      return back
        ? { text: ["Marche arrière : doigt sur la bague dorée sous le levier, glisse à gauche jusqu'au bout, puis monte vers R.", "الرجوع إلى الخلف: ضع إصبعك على الحلقة الذهبية تحت المقبض، اسحب يسارا إلى الآخر، ثم اصعد نحو R."], focus: "gear", gear: -1 }
        : { text: ["Passe la première : à gauche puis en avant.", "ضع السرعة الأولى: يسارا ثم إلى الأمام."], focus: "gear", gear: 1 };
    }
    if (car.epb) return { text: ["Frein à main serré : garde le frein enfoncé et touche P avec l'autre main.", "فرامل الوقوف مشدودة: أبق الفرامل مضغوطة والمس P باليد الأخرى."], focus: car.brake > 0.12 ? "epb" : "brake" };
    if (car.clutch > 0.7) return { text: ["Relâche l'embrayage tout doucement jusqu'à la zone de patinage : la voiture avance seule.", "حرر القابض ببطء حتى منطقة الانزلاق: ستتحرك السيارة وحدها."], focus: "clutch" };
    return { text: exam.step.text };
  }

  /**
   * Créneau, avant de braquer : où la barre du coin de la place est vue à travers les vitres arrière droites
   * (x de la voiture, plus grand = plus en avant). Null dès que la voiture tourne, ou hors du créneau.
   */
  sight(car: Car, exam: Exam): number | null {
    const p = exam.plan.park;
    if (exam.step.id !== "creneau" || !p || Math.abs(Math.sin(car.a)) > 0.14 || Math.cos(car.a) < 0) return null;
    const c = Math.cos(car.a), s = Math.sin(car.a), dx = p.x1 - car.x, dy = p.y1 - car.y, X = dx * c + dy * s, Z = dx * s - dy * c, [ex, ez] = SIDE_GLASS.eye;
    return Z < 1.1 || X > ex ? null : ex + ((X - ex) * (SIDE_GLASS.z - ez)) / (Z - ez);
  }

  /** Créneau, voiture engagée dans la place : attendre, contre-braquer, ou déjà aligné sur la ligne jaune. */
  private swing(car: Car, exam: Exam): "wait" | "now" | "aligned" | null {
    const p = exam.step.path, end = p[p.length - 1];
    if (exam.step.id !== "creneau" || car.y > p[0].y - 0.05) return null;
    if (exam.parked(car)) return "aligned";
    if (Math.sin(car.a) < 0.14) return null;
    // Reste-t-il juste la place de se redresser, volant à fond à gauche ? C'est le moment.
    return car.y - end.y - (1 - Math.cos(car.a)) / Math.abs(end.k) > 0.1 ? "wait" : "now";
  }

  /** Volant conseillé à cet endroit du trajet. */
  steer(car: Car, exam: Exam): T2 {
    const swing = this.swing(car, exam);
    if (swing) return swing === "wait" ? ["à fond à droite", "إلى أقصى اليمين"] : swing === "now" ? ["à fond à gauche", "إلى أقصى اليسار"] : ["droit", "مستقيم"];
    const seen = this.sight(car, exam);
    if (seen !== null && seen < SIDE_GLASS.middle[0]) return ["droit", "مستقيم"];
    const k = this.follow(car, exam).k, a = Math.abs(k);
    if (a < 0.02) return ["droit", "مستقيم"];
    if (a > 0.25) return k > 0 ? ["à fond à gauche", "إلى أقصى اليسار"] : ["à fond à droite", "إلى أقصى اليمين"];
    return k > 0 ? ["un peu à gauche", "قليلا إلى اليسار"] : ["un peu à droite", "قليلا إلى اليمين"];
  }

  /** Distance utile à l'étape en cours. `glass` : à regarder par la petite vitre arrière droite. */
  measure(car: Car, exam: Exam): Measure | null {
    const id = exam.step.id, p = exam.step.path;
    if (id === "arriere") {
      const total = Math.abs(p[p.length - 1].y - p[0].y), done = Math.min(total, Math.max(0, p[0].y - car.y));
      return { text: [`Recul : ${fr(done)} m sur ${Math.round(total)}`, `الرجوع: ${m1(done)} م من ${Math.round(total)}`], hit: done > total * 0.88 };
    }
    if ((id === "tour" || id === "trait") && Math.sin(car.a) < -0.8) {
      const d = exam.toMark(car);
      if (Math.abs(car.x - p[p.length - 1].x) > 2.5 || d > 8) return null;
      if (Math.abs(d) < 0.25) return { text: ["Le trait est à tes épaules : arrête-toi", "الخط بمحاذاة كتفيك: توقف"], hit: true };
      return { text: d > 0 ? [`Trait dans ${fr(d)} m`, `الخط بعد ${m1(d)} م`] : [`Trait dépassé de ${fr(d)} m`, `تجاوزت الخط بـ ${m1(d)} م`], hit: false };
    }
    const seen = this.sight(car, exam);
    if (seen !== null) {
      const { small, middle } = SIDE_GLASS;
      if (seen < small[0]) return { text: ["Recule droit : guette la barre dans la petite vitre", "ارجع مستقيما: راقب العمود في النافذة الصغيرة"], hit: false, glass: true };
      if (seen <= small[1]) return { text: ["Barre dans la petite vitre : doucement, prépare-toi", "العمود في النافذة الصغيرة: ببطء، استعد"], hit: false, glass: true };
      if (seen < middle[0]) return { text: ["Barre dans la vitre de la porte : encore un peu", "العمود في نافذة الباب: قليلا بعد"], hit: false, glass: true };
      if (seen <= middle[1]) return { text: ["Barre au milieu de la vitre : braque à fond à droite", "العمود وسط النافذة: المقود إلى أقصى اليمين"], hit: true, glass: true };
      return { text: ["Barre trop en avant : avance un peu", "العمود متقدم كثيرا: تقدم قليلا"], hit: false, glass: true };
    }
    const swing = this.swing(car, exam);
    if (swing) {
      if (swing === "aligned") return { text: ["Aligné sur la ligne jaune : roues droites, arrête-toi", "أنت مستقيم مع الخط الأصفر: عجلات مستقيمة ثم توقف"], hit: true };
      if (swing === "wait") return { text: ["Garde tout à droite et regarde le rétro droit", "أبق المقود يمينا وراقب المرآة اليمنى"], hit: false };
      return { text: ["Maintenant tout à gauche : aligne-toi sur la ligne jaune", "الآن إلى أقصى اليسار: استقم مع الخط الأصفر"], hit: true };
    }
    if (id === "poteau") {
      const d = exam.plan.pole.y - car.y;
      if (Math.abs(d) < 0.25) return { text: ["Roue arrière au niveau du poteau : arrête-toi", "العجلة الخلفية بمحاذاة العمود: توقف"], hit: true };
      return { text: d > 0 ? [`Poteau dans ${fr(d)} m`, `العمود بعد ${m1(d)} م`] : [`Poteau dépassé de ${fr(d)} m`, `تجاوزت العمود بـ ${m1(d)} م`], hit: false };
    }
    return null;
  }
}
