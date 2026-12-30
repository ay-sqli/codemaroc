/**
 * Les deux terrains, en mètres : celui de l'examen et celui de l'entraînement, dessinés par le candidat et
 * confirmés sur le plan 2D (prototype/plateau). Barres, trottoirs, lignes au sol, trait du garage, et le trajet
 * idéal de chaque étape. Aucune dépendance d'exécution : scripts/check-plateau.ts y fait rouler la voiture sous Node.
 *
 * Repère : x vers la droite, y vers le haut ; une pose est celle du milieu de l'essieu arrière.
 */
export type PlanId = "examen" | "entrainement";
export type T2 = [fr: string, ar: string];
export type Pt = [number, number];
export interface P3 { x: number; y: number; a: number }
export interface Sample extends P3 { /** courbure */ k: number; dir: 1 | -1 }
export interface Bar { id: string; x: number; y: number }
export interface Box { x0: number; x1: number; y0: number; y1: number }
export interface Step { id: string; title: T2; text: T2; path: Sample[] }
export interface Plan {
  id: PlanId;
  bars: Bar[];
  /** Trottoirs : polygones pleins. */
  kerbs: Pt[][];
  /** Lignes blanches peintes au sol. */
  lines: Pt[][];
  mark: { y: number; color: string; name: T2 };
  /** Barre à contourner. */
  pole: { x: number; y: number };
  garage: Box;
  park?: Box;
  /** Ligne jaune peinte au sol dans la place de créneau, devant le trottoir : la voiture s'aligne dessus. */
  align?: Pt[];
  lineX: number;
  /** La voiture ne sort pas de ce rectangle. */
  bounds: Box;
  steps: Step[];
}

const RAD = Math.PI / 180;
const HALF = 1.85 / 2;
const REAR = 0.785;
const SHOULDER = 1.2;
const pose = (x: number, y: number, deg: number): P3 => ({ x, y, a: deg * RAD });
const mod = (a: number) => ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);

/** Plus court chemin arc, droite, arc entre deux poses (Dubins). */
function dubins(p: P3, q: P3, R: number) {
  const dx = (q.x - p.x) / R, dy = (q.y - p.y) / R, d = Math.hypot(dx, dy), t = Math.atan2(dy, dx);
  const A = mod(p.a - t), B = mod(q.a - t);
  const sa = Math.sin(A), sb = Math.sin(B), ca = Math.cos(A), cb = Math.cos(B), c = Math.cos(A - B);
  const out: { w: string; s: number[] }[] = [];
  let k = 2 + d * d - 2 * c + 2 * d * (sa - sb);
  if (k >= 0) { const h = Math.atan2(cb - ca, d + sa - sb); out.push({ w: "LSL", s: [mod(h - A), Math.sqrt(k), mod(B - h)] }); }
  k = 2 + d * d - 2 * c + 2 * d * (sb - sa);
  if (k >= 0) { const h = Math.atan2(ca - cb, d - sa + sb); out.push({ w: "RSR", s: [mod(A - h), Math.sqrt(k), mod(h - B)] }); }
  k = -2 + d * d + 2 * c + 2 * d * (sa + sb);
  if (k >= 0) { const r = Math.sqrt(k), h = Math.atan2(-ca - cb, d + sa + sb) - Math.atan2(-2, r); out.push({ w: "LSR", s: [mod(h - A), r, mod(h - B)] }); }
  k = -2 + d * d + 2 * c - 2 * d * (sa + sb);
  if (k >= 0) { const r = Math.sqrt(k), h = Math.atan2(ca + cb, d - sa - sb) - Math.atan2(2, r); out.push({ w: "RSL", s: [mod(A - h), r, mod(B - h)] }); }
  // Un tour complet dû aux arrondis vaut zéro.
  for (const o of out) for (const i of [0, 2]) if (o.s[i] > 2 * Math.PI - 1e-6) o.s[i] = 0;
  const len = (o: { s: number[] }) => o.s[0] + o.s[1] + o.s[2];
  const best = out.sort((a, b) => len(a) - len(b))[0];
  return best.s.map((v, i) => ({ k: i === 1 ? 0 : (best.w[i] === "L" ? 1 : -1) / R, len: v * R }));
}
function advance(p: P3, k: number, s: number): P3 {
  if (Math.abs(k) < 1e-9) return { x: p.x + s * Math.cos(p.a), y: p.y + s * Math.sin(p.a), a: p.a };
  const a = p.a + k * s;
  return { x: p.x + (Math.sin(a) - Math.sin(p.a)) / k, y: p.y - (Math.cos(a) - Math.cos(p.a)) / k, a };
}
/** Tronçon : rejoindre une pose avec un rayon (`back` : en reculant), ou rouler `s` mètres avec une courbure. */
type Leg = { to: P3; R: number; back?: boolean } | { s: number; k?: number };
function drive(start: P3, legs: Leg[]) {
  const pts: Sample[] = [];
  let p = start;
  for (const leg of legs) {
    let segs: { k: number; s: number }[];
    if ("to" in leg) {
      const flip = leg.back ? Math.PI : 0, m = leg.back ? -1 : 1;
      segs = dubins({ ...p, a: p.a + flip }, { ...leg.to, a: leg.to.a + flip }, leg.R).map((g) => ({ k: m * g.k, s: m * g.len }));
    } else segs = [{ k: leg.k ?? 0, s: leg.s }];
    for (const g of segs) {
      if (Math.abs(g.s) < 1e-6) continue;
      const n = Math.max(1, Math.ceil(Math.abs(g.s) / 0.05));
      for (let i = pts.length ? 1 : 0; i <= n; i++) pts.push({ ...advance(p, g.k, (g.s * i) / n), k: g.k, dir: g.s < 0 ? -1 : 1 });
      p = advance(p, g.k, g.s);
    }
  }
  return { pts, end: p };
}
function chain(start: P3, defs: { id: string; title: T2; text: T2; legs: Leg[] }[]): Step[] {
  let p = start;
  return defs.map(({ legs, ...d }) => {
    const r = drive(p, legs);
    p = r.end;
    return { ...d, path: r.pts };
  });
}
const thin = (pts: Sample[]): Pt[] => pts.filter((_, i) => i % 5 === 0 || i === pts.length - 1).map((p) => [p.x, p.y]);
/** Rayon des manœuvres à fond, un peu au-dessus du mini de la voiture. */
const TURN = 3.75;
const WIDTH = 2.8;

function examen(): Plan {
  const lineX = -1.9, g = { y: 10, mouth: -9.3, side: 4.2, depth: 5.5 }, k = { x: 4.5, length: 6.5, width: 2.2 };
  const pole = { x: -4.3, y: -5.5 }, mark = g.y + TURN - SHOULDER;
  const y1 = g.y - WIDTH / 2, y2 = g.y + WIDTH / 2;
  const fin = pose(-6.2, -12.5, 90);
  const parkY = 0.3 + HALF, parkBack = k.x + 0.3 + REAR, passY = k.width + 0.6 + HALF;
  const Rp = 3.75, phi = Math.acos(1 - (passY - parkY) / (2 * Rp)), passX = parkBack + 2 * Rp * Math.sin(phi);
  const at = pose(lineX, mark + SHOULDER, -90);
  const steps = chain(pose(-10, -12.5, 90), [
    { id: "depart", title: ["Départ", "الانطلاق"], text: ["Avance, la barre à ta droite, et rejoins la ligne blanche. Arrête-toi bien droit, la flèche jaune du pare-brise sur la ligne.", "تقدم والعمود على يمينك والتحق بالخط الأبيض. توقف مستقيما والسهم الأصفر للزجاج الأمامي فوق الخط."], legs: [{ to: pose(-8.3, -6.6, 78), R: 7 }, { to: pose(lineX, 4, 90), R: 4.4 }] },
    { id: "arriere", title: ["Marche arrière", "الرجوع إلى الخلف"], text: ["Recule de 20 m tout droit, sans t'arrêter. Garde la flèche jaune sur la ligne blanche.", "ارجع إلى الخلف 20 مترا في خط مستقيم دون توقف. أبق السهم الأصفر فوق الخط الأبيض."], legs: [{ s: -24 }] },
    { id: "barre", title: ["Tour de la barre", "الالتفاف حول العمود"], text: ["Avance en passant à gauche de la barre, puis tourne à droite dans la rue.", "تقدم مارا على يسار العمود، ثم انعطف يمينا إلى الزنقة."], legs: [{ to: pose(-7.6, -6.5, 90), R: 7 }, { to: pose(2, passY, 0), R: 5.5 }, { to: pose(passX, passY, 0), R: 5.5 }] },
    { id: "creneau", title: ["Créneau", "التوقف بين الأعمدة"], text: ["Dépasse la place et recule, volant à fond à droite. Puis tout à gauche pour t'aligner sur la ligne jaune, devant le trottoir.", "تجاوز المكان وارجع والمقود إلى أقصى اليمين، ثم إلى أقصى اليسار لتستقيم مع الخط الأصفر أمام الرصيف."], legs: [{ k: -1 / Rp, s: -Rp * phi }, { k: 1 / Rp, s: -Rp * phi }] },
    { id: "demitour", title: ["Demi-tour", "نصف دورة"], text: ["Sors en braquant à gauche, recule un peu vers le trottoir, puis repars à gauche.", "اخرج مع الدوران يسارا، ارجع قليلا نحو الرصيف، ثم انطلق يسارا."], legs: [{ k: 1 / 3.7, s: 3.7 * 66 * RAD }, { k: -1 / 3.8, s: -3.8 * 26 * RAD }, { to: pose(2, 6, 180), R: 3.8 }] },
    { id: "tour", title: ["Tour du garage", "الالتفاف حول المرآب"], text: ["Contourne le garage et reviens par le haut. Arrête-toi quand le trait rouge est au niveau de tes épaules.", "التف حول المرآب وعد من الأعلى. توقف عندما يكون الخط الأحمر بمحاذاة كتفيك."], legs: [{ to: pose(-12, 6, 180), R: 6 }, { to: pose(-18.6, 12, 90), R: 5.5 }, { to: pose(-2.4, 18, -82), R: 6 }, { to: { ...at, y: at.y + 0.4 }, R: 5 }, { to: at, R: 6 }] },
    { id: "garage", title: ["Entrée au garage", "الدخول إلى المرآب"], text: ["Volant à fond à droite, puis avance doucement entre les barres.", "أدر المقود إلى أقصى اليمين، ثم تقدم ببطء بين الأعمدة."], legs: [{ k: -1 / TURN, s: (TURN * Math.PI) / 2 }, { to: pose(g.mouth - 0.35 - REAR, g.y, 180), R: 6 }] },
    { id: "sortie", title: ["Sortie du garage", "الخروج من المرآب"], text: ["Recule tout droit, puis braque quand l'avant est presque dégagé.", "ارجع في خط مستقيم، ثم أدر المقود عندما يكاد مقدم السيارة يخرج."], legs: [{ to: pose(g.mouth + 3.5, g.y, 180), R: 6, back: true }, { k: 1 / TURN, s: -TURN * 48 * RAD }] },
    { id: "fin", title: ["Retour et fin", "العودة والنهاية"], text: ["Contourne le garage par le haut, redescends et arrête-toi près du départ.", "التف حول المرآب من الأعلى، انزل ثم توقف قرب نقطة الانطلاق."], legs: [{ to: pose(-10.5, 15.6, 180), R: 5 }, { to: pose(-16.6, 9.5, -90), R: 5 }, { to: pose(-16.6, -17, -90), R: 6 }, { to: { ...fin, y: -15 }, R: 5.2 }, { to: fin, R: 6 }] },
  ]);
  const by = (id: string) => thin(steps.find((s) => s.id === id)!.path);
  return {
    id: "examen", lineX, pole, garage: { x0: g.mouth - g.depth, x1: g.mouth, y0: y1, y1: y2 }, park: { x0: k.x, x1: k.x + k.length, y0: 0, y1: k.width }, align: [[k.x, 0.2], [k.x + k.length, 0.2]],
    mark: { y: mark, color: "#d3121f", name: ["trait rouge", "الخط الأحمر"] },
    bounds: { x0: -24, x1: 19, y0: -26, y1: 26 },
    bars: [
      { id: "g1", x: g.mouth, y: y2 }, { id: "g2", x: g.mouth, y: y1 }, { id: "g3", x: g.mouth - g.side, y: y2 }, { id: "g4", x: g.mouth - g.side, y: y1 }, { id: "g5", x: g.mouth - g.depth, y: g.y },
      { id: "p1", x: k.x, y: 0.2 }, { id: "p2", x: k.x, y: k.width }, { id: "p3", x: k.x + k.length, y: 0.2 }, { id: "p4", x: k.x + k.length, y: k.width },
      { id: "barre", ...pole },
    ],
    kerbs: [
      [[0, -30], [0, -1.4], [0.12, -0.8], [0.4, -0.4], [0.8, -0.12], [1.4, 0], [24, 0], [24, -30]],
      [[0, 30], [24, 30], [24, 8], [1.4, 8], [0.8, 8.12], [0.4, 8.4], [0.12, 8.8], [0, 9.4]],
    ],
    lines: [[[lineX, -20.5], [lineX, 24]], by("depart"), [...by("barre"), [18, passY]]],
    steps,
  };
}

function entrainement(): Plan {
  const lineX = -2.15, carX = -4.6, mouth = -12, pole = { x: -4.4, y: 21.9 }, mark = TURN - SHOULDER;
  const yard = { x0: -21.5, x1: 0, y0: -9, y1: 28.5 };
  const start = pose(-6.6, 6.6, 90), at = pose(carX, mark + SHOULDER, -90), w = 4;
  return {
    id: "entrainement", lineX, pole, garage: { x0: mouth - 8, x1: mouth, y0: -WIDTH / 2, y1: WIDTH / 2 },
    mark: { y: mark, color: "#f6c90e", name: ["trait jaune", "الخط الأصفر"] },
    bounds: { x0: yard.x0 - 1, x1: 1, y0: yard.y0 - 1, y1: yard.y1 + 1 },
    bars: [{ id: "g1", x: mouth, y: WIDTH / 2 }, { id: "g2", x: mouth, y: -WIDTH / 2 }, { id: "poteau", ...pole }],
    kerbs: [
      [[0, yard.y0 - w], [0, yard.y1 + w], [w, yard.y1 + w], [w, yard.y0 - w]],
      [[yard.x0, yard.y0 - w], [yard.x0 - w, yard.y0 - w], [yard.x0 - w, yard.y1 + w], [yard.x0, yard.y1 + w]],
      [[yard.x0, yard.y1], [yard.x0, yard.y1 + w], [0, yard.y1 + w], [0, yard.y1]],
      [[yard.x0, yard.y0], [0, yard.y0], [0, yard.y0 - w], [yard.x0, yard.y0 - w]],
    ],
    lines: [],
    steps: chain(start, [
      { id: "avancer", title: ["Avancer devant", "التقدم إلى الأمام"], text: ["Avance et rejoins le trottoir de droite. Arrête-toi bien droit.", "تقدم واقترب من الرصيف الأيمن. توقف في وضع مستقيم."], legs: [{ to: pose(lineX, 18, 90), R: 7.5 }, { s: 1.5 }] },
      { id: "arriere", title: ["Marche arrière", "الرجوع إلى الخلف"], text: ["Recule de 20 m tout droit le long du trottoir, sans t'arrêter.", "ارجع إلى الخلف 20 مترا في خط مستقيم بمحاذاة الرصيف دون توقف."], legs: [{ s: -20 }] },
      { id: "avancer2", title: ["Avancer devant", "التقدم إلى الأمام"], text: ["Repars en avant en te décalant à gauche du poteau.", "تقدم من جديد مع الميل إلى يسار العمود."], legs: [{ to: pose(-6.9, 17.5, 90), R: 8 }] },
      { id: "poteau", title: ["Roue avec le poteau", "العجلة مع العمود"], text: ["Arrête-toi quand la roue arrière droite est au niveau du poteau.", "توقف عندما تكون العجلة الخلفية اليمنى بمحاذاة العمود."], legs: [{ to: pose(-6.9, pole.y, 90), R: 6 }] },
      { id: "demitour", title: ["Arrière et demi-tour", "الرجوع ونصف دورة"], text: ["Volant à fond à droite et recule autour du poteau, puis à fond à gauche et avance.", "أدر المقود إلى أقصى اليمين وارجع حول العمود، ثم إلى أقصى اليسار وتقدم."], legs: [{ k: -1 / TURN, s: (-TURN * Math.PI) / 2 }, { to: pose(carX, 8, -90), R: 4 }] },
      { id: "trait", title: ["Avancer jusqu'au trait", "التقدم حتى الخط"], text: ["Descends et arrête-toi quand le trait jaune est au niveau de tes épaules.", "انزل وتوقف عندما يكون الخط الأصفر بمحاذاة كتفيك."], legs: [{ to: at, R: 6 }] },
      { id: "garage", title: ["Garage", "المرآب"], text: ["Volant à fond à droite, puis avance doucement entre les deux poteaux.", "أدر المقود إلى أقصى اليمين، ثم تقدم ببطء بين العمودين."], legs: [{ k: -1 / TURN, s: (TURN * Math.PI) / 2 }, { to: pose(mouth - 0.35 - REAR, 0, 180), R: 6 }] },
      { id: "sortie", title: ["Sortir du garage", "الخروج من المرآب"], text: ["Recule tout droit, puis braque à fond quand l'avant est presque dégagé.", "ارجع في خط مستقيم، ثم أدر المقود إلى أقصاه عندما يكاد مقدم السيارة يخرج."], legs: [{ to: pose(mouth + 3.5, 0, 180), R: 6, back: true }, { k: 1 / TURN, s: (-TURN * Math.PI) / 2 }] },
      { id: "fin", title: ["Fin", "النهاية"], text: ["Avance jusqu'à ta place de départ et arrête-toi.", "تقدم حتى مكان الانطلاق ثم توقف."], legs: [{ to: start, R: 6 }] },
    ]),
  };
}

const cache: Partial<Record<PlanId, Plan>> = {};
export const getPlan = (id: PlanId): Plan => (cache[id] ??= id === "examen" ? examen() : entrainement());
