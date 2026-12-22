/**
 * Moteur de la carte : le décor de chaque lieu, les panneaux d'étape, le taxi et ses trajets.
 * React ne fait qu'afficher ce qui est autour (bandeau, bouton, fiches) et lui transmet la progression.
 */

import { asset } from "@/lib/base";
import type { Lang } from "@/lib/i18n";
import { sfx } from "../sounds";
import { drawBay, drawBeam, drawBoard, drawCrossing, drawGround, drawHalo, drawPole, drawPool, drawShadow, drawSign, loadFonts, type SignState } from "./drawings";
import { ROAD_HALF, createGlobe, roadSlope, roadX, type Flat, type Globe, type Light, type Standing, type Tex } from "./globe";
import { GAP, stepNear, type Trip, type TripPlace } from "./trip";

export type LightName = "day" | "evening" | "night";
/** Ce que propose le bouton du bas : jouer, revenir au taxi, ou rien (le taxi roule). */
export type Mode = "play" | "back" | "busy";
export interface View {
  place: number;
  /** Étape regardée (donne l'unité affichée en haut). */
  step: number;
  mode: Mode;
}

export interface Progress {
  /** Première étape non validée. */
  cur: number;
  /** Étoiles de chaque étape (0 = pas encore réussie) et étapes dont des erreurs sont à revoir. */
  stars: number[];
  review: boolean[];
}

interface Options {
  trip: Trip;
  lang: Lang;
  light: LightName;
  progress: Progress;
  /** Étape où se trouvait le taxi à la dernière visite. */
  from: number;
  horizon: (w: number, h: number) => number;
  names: (step: number) => string;
  onReady: () => void;
  onStep: (i: number) => void;
  onView: (v: View) => void;
  /** Taxi posé directement à une étape, sans trajet. */
  onPlaced: (step: number) => void;
  /** Le taxi vient d'atteindre une nouvelle étape. */
  onArrive: (step: number, before: number) => void;
  onLost: () => void;
}

/** Largeur dans le monde, et part du dessin placée devant son point d'ancrage. */
const SIZE: Record<string, [number, number]> = {
  "maison-blanche": [132, 0.24], "maison-tuiles": [128, 0.2], "maison-ocre": [122, 0.19], riad: [146, 0.2], etal: [136, 0.19], cafe: [142, 0.2],
  palmier: [84, 0.04], oranger: [82, 0.05], cypres: [36, 0.04], figuier: [100, 0.05], buisson: [44, 0.16], pots: [44, 0.12], agave: [44, 0.14], lampadaire: [25, 0.03],
  phare: [168, 0.17], mosquee: [196, 0.16], kasbah: [204, 0.14], fontaine: [122, 0.3], "auto-ecole": [148, 0.22], station: [168, 0.24],
  "fes-maison": [118, 0.17], "bab-boujeloud": [214, 0.12], medersa: [190, 0.16], tannerie: [186, 0.26], "fes-poterie": [146, 0.2], olivier: [112, 0.05],
  ksar: [136, 0.22], "kasbah-sud": [208, 0.18], dune: [230, 0.24], dromadaire: [122, 0.2], tente: [184, 0.22], garage: [168, 0.22],
  "maison-rouge": [130, 0.19], koutoubia: [176, 0.12], menara: [142, 0.18], "jus-orange": [130, 0.18], caleche: [170, 0.16], "porte-rouge": [204, 0.14],
  immeuble: [140, 0.17], "mosquee-hassan": [214, 0.12], "tours-casa": [138, 0.08], tramway: [220, 0.24], cinema: [160, 0.2], commissariat: [150, 0.22],
  chalet: [142, 0.2], "chalet-pierre": [136, 0.2], cedre: [104, 0.04], sapin: [70, 0.05], "lion-ifrane": [146, 0.2], macaque: [92, 0.18],
  ferme: [156, 0.22], peage: [212, 0.2], eolienne: [96, 0.05], "aire-repos": [186, 0.24], depannage: [150, 0.22], eucalyptus: [90, 0.04],
  "maison-oudayas": [132, 0.2], "tour-hassan": [116, 0.12], oudayas: [204, 0.14], tribunal: [190, 0.2],
  pic: [270, 0.14], "village-berbere": [190, 0.18], refuge: [150, 0.2], arrivee: [272, 0.05], sommet: [128, 0.06],
};
/** Images utiles partout : taxi, feux, petites plantes et lampadaire. */
const SHARED = ["taxi-dos", "taxi-face", "feu-rouge", "feu-vert", "lampadaire"];

const LIGHTS: Record<LightName, Light> = {
  day: { tint: [1, 1, 1], ui: [1, 1, 1], haze: [0.8, 0.9, 0.93], night: 0 },
  evening: { tint: [1, 0.83, 0.7], ui: [1, 0.95, 0.9], haze: [0.98, 0.72, 0.5], night: 0.45 },
  night: { tint: [0.4, 0.47, 0.76], ui: [0.86, 0.89, 1], haze: [0.15, 0.22, 0.45], night: 1 },
};

/** Dessin préparé seulement quand on s'en approche : 226 panneaux d'un coup rempliraient la mémoire. */
interface Lazy {
  o: Standing;
  draw: () => HTMLCanvasElement;
}
interface Sign extends Standing {
  i: number;
  pop: number;
}
interface Chunk {
  standing: Standing[];
  flats: Flat[];
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const inOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export type RoadMapEngine = NonNullable<ReturnType<typeof createEngine>>;

export function createEngine(canvas: HTMLCanvasElement, opts: Options) {
  const { trip } = opts;
  const N = trip.nodes.length;
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let lang = opts.lang;
  let progress = opts.progress;
  /** Étape affichée comme « en cours » : en retard sur la vraie pendant que le taxi rattrape son chemin. */
  let shown = Math.min(progress.cur, Math.max(0, opts.from));
  let paused = false;
  let dead = false;

  const taxi = { s: 0, x: 0, y: 0, w: 60, h: 71, foot: 0.03, roll: 0, ui: true, tex: null as Tex | null, mode: "face" as "face" | "dos", squash: 1, busy: false, jump: 0 };
  const stopAt = (i: number) => (i < N ? trip.s[i] - 6 : trip.s[N - 1] + 60);
  const camOnTaxi = () => taxi.s + 96;

  const made = createGlobe(canvas, {
    ends: [-560, trip.end + 900],
    range: [trip.s[0] - 20, trip.s[N - 1] + 150],
    horizon: opts.horizon,
    soil(focus) {
      // Frontière la plus proche : on ne voit jamais deux changements de lieu à la fois.
      let k = 1;
      while (k < trip.places.length - 1 && focus > (trip.places[k].s0 + trip.places[k + 1].s0) / 2) k++;
      const to = trip.places[Math.min(k, trip.places.length - 1)];
      const from = trip.places[Math.max(0, to.i - 1)];
      return { from: from.soil, to: to.soil, border: to.s0 };
    },
    paused: () => paused || document.hidden,
    busy: () => taxi.busy || tweens.size > 0,
    onFrame: frame,
  });
  if (!made) return null;
  const globe: Globe = made;

  // ───────────── images ─────────────
  const tex = new Map<string, Tex>();
  const loading = new Map<string, Promise<void>>();
  function load(name: string) {
    let p = loading.get(name);
    if (!p) {
      p = new Promise<void>((done) => {
        const im = new Image();
        im.onload = () => {
          if (!dead) tex.set(name, globe.texture(im));
          done();
        };
        // Image absente (hors ligne, par exemple) : le reste de la carte s'affiche quand même.
        im.onerror = () => done();
        im.src = asset(`/carte/${name}.webp`);
      });
      loading.set(name, p);
    }
    return p;
  }
  const drawn = {
    shadow: globe.texture(drawShadow()),
    halo: globe.texture(drawHalo()),
    pool: globe.texture(drawPool()),
    beam: globe.texture(drawBeam()),
    crossing: globe.texture(drawCrossing()),
    bay: globe.texture(drawBay()),
    pole: globe.texture(drawPole()),
  };
  globe.setGround(drawGround());

  // ───────────── décor d'un lieu ─────────────
  const signs: Sign[] = [];
  const lazy: Lazy[] = [];
  const lamps = new Map<number, Standing>(); // feux des défis
  const chunks = new Map<number, Chunk>();
  const building = new Set<number>();

  const stateOf = (i: number): SignState => (progress.stars[i] && i !== shown ? (progress.review[i] ? "review" : "done") : i === shown ? "current" : "locked");
  const paintSign = (i: number) => drawSign(trip.kind[i], stateOf(i), trip.nodes[i].index, progress.stars[i]);

  function buildPlace(place: TripPlace): Chunk {
    const st: Standing[] = [];
    const fl: Flat[] = [];
    let seed = 11 + place.i * 7919;
    const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const pick = (a: string[]) => a[Math.floor(rnd() * a.length)];
    const put = (name: string, s: number, off: number, k = 1): Standing | null => {
      const t = tex.get(name);
      const [w0, foot] = SIZE[name] ?? [100, 0.1];
      if (!t) return null;
      const w = w0 * k;
      // Jamais sur la chaussée : le bord de l'image reste à quelques mètres du trottoir (sauf l'arche, posée dessus).
      if (off) off = Math.sign(off) * Math.max(Math.abs(off), ROAD_HALF + Math.min(6, w * 0.08) + w * (foot < 0.08 ? 0.36 : 0.5));
      const o: Standing = { x: roadX(s) + off, s, w, h: (w * t.h) / t.w, foot, tex: t };
      st.push(o);
      if (off) fl.push({ x: o.x + w * 0.05, s: s + 2, w: w * 1.12, l: Math.min(w * 0.62, 110), tex: drawn.shadow });
      return o;
    };
    const board = (title: string, small: string | null, color: string, s: number, off: number) => {
      const b: Standing = { x: roadX(s) + off, s, w: 128, h: 75, foot: 0.03, ui: true, tex: null };
      st.push(b);
      lazy.push({ o: b, draw: () => drawBoard(title, small, color, lang) });
      fl.push({ x: b.x, s, w: 150, l: 34, tex: drawn.shadow });
    };

    const isUnit = (i: number) => i >= place.from && i < place.to && !!trip.unitOf[i] && (i === place.from || trip.unitOf[i - 1] !== trip.unitOf[i]);
    // Un monument toutes les quatre étapes environ, jamais à côté d'un défi ni d'un panneau d'unité.
    const mark = new Map<number, string>();
    for (let i = place.from + 1, last = -3, k = 0; i < place.to; i++) {
      if (i - place.from - last < 3 || isUnit(i) || trip.kind[i] === "challenge" || trip.kind[i] === "summit") continue;
      mark.set(i, place.marks[k++ % place.marks.length]);
      last = i - place.from;
    }
    // Bord de route : un panneau d'étape à droite, puis à gauche ; les maisons remplissent l'autre côté.
    for (let i = place.from; i < place.to; i++) {
      const s = trip.s[i];
      const kind = trip.kind[i];
      const unit = trip.unitOf[i];
      const side = i % 2 ? -1 : 1;
      if (kind === "summit") {
        const goal: Sign = { x: roadX(s) + ROAD_HALF + 62, s, w: 138, h: 138, foot: 0.05, ui: true, tex: tex.get("sommet") ?? null, i, pop: 0 };
        if (goal.tex) goal.h = (goal.w * goal.tex.h) / goal.tex.w;
        signs[i] = goal;
        st.push(goal);
        fl.push({ x: goal.x, s, w: 120, l: 60, tex: drawn.shadow });
        put("arrivee", s + 190, 0);
        put("pic", s + 640, -330, 1.8);
        put("pic", s + 720, 340, 2.2);
        put("refuge", s - 30, -(ROAD_HALF + 92));
        continue;
      }
      const o: Sign = { x: roadX(s) + side * (ROAD_HALF + 37), s, w: 74, h: 111, foot: 0.045, ui: true, tex: null, i, pop: 0 };
      signs[i] = o;
      st.push(o);
      lazy.push({ o, draw: () => paintSign(i) });
      fl.push({ x: o.x, s, w: 58, l: 40, tex: drawn.shadow });

      // Derrière le panneau : une maison, sauf si un monument ou un panneau d'unité prend la place juste après.
      if (!isUnit(i + 1) && !mark.has(i + 1)) put(pick(place.houses), s + 84, side * (ROAD_HALF + 92 + rnd() * 14), 0.94 + rnd() * 0.12);
      else put(pick(place.small), s + 62, side * (ROAD_HALF + 58 + rnd() * 20));
      const m = mark.get(i);
      if (isUnit(i) && unit) {
        board(opts.names(i), null, "#14508f", s - 8, -side * (ROAD_HALF + 76));
        put(pick(place.trees), s + 74, -side * (ROAD_HALF + 90 + rnd() * 50));
      } else if (m) put(m, s - 14, -side * (ROAD_HALF + 20 + (SIZE[m]?.[0] ?? 100) / 2));
      else {
        put(pick(place.trees), s + 8, -side * (ROAD_HALF + 66 + rnd() * 30), 0.9 + rnd() * 0.3);
        put(pick(place.small), s - 44, -side * (ROAD_HALF + 36 + rnd() * 10), 0.8 + rnd() * 0.3);
      }
      put(pick(place.small), s + 46, side * (ROAD_HALF + 28), 0.75 + rnd() * 0.25);

      // Lampadaires en face du panneau, pour ne jamais le cacher.
      if (!isUnit(i) && kind !== "challenge") {
        const lo = put("lampadaire", s + 14, -side * (ROAD_HALF + 13));
        if (lo) {
          st.push({ x: lo.x, s: s + 13, w: 92, h: 92, foot: 0.5 - (lo.h * 0.8) / 92, tex: drawn.halo, add: true, night: true });
          fl.push({ x: lo.x + side * 26, s: s + 8, w: 190, l: 150, tex: drawn.pool, add: true, night: true });
        }
      }
      // Défi : passage piéton et feu, qui passe au vert quand le défi est réussi.
      if (kind === "challenge") {
        const c = s + 50;
        fl.push({ x: roadX(c), s: c, w: ROAD_HALF * 1.62, l: 56, angle: Math.atan(roadSlope(c)), tex: drawn.crossing });
        const open = !!progress.stars[i] && i !== shown;
        const lamp: Standing = { x: roadX(c) - side * (ROAD_HALF + 14), s: c - 22, w: open ? 34 : 44, h: 64, foot: -0.2, ui: true, tex: tex.get(open ? "feu-vert" : "feu-rouge") ?? null };
        st.push({ x: lamp.x, s: c - 21.5, w: 6, h: 22, foot: 0, tex: drawn.pole }, lamp);
        lamps.set(i, lamp);
      }
      scatter(s);
    }
    // Entrée du lieu : le panneau vert de la ville, entre des arbres.
    const s0 = trip.s[place.from];
    const name = place.name[lang];
    if (place.i === 0) {
      for (let k = 1; k < 4; k++) for (const sd of [-1, 1]) put(pick(place.trees), s0 - k * 95, sd * (ROAD_HALF + 60 + rnd() * 50));
      board(name, null, "#0b7a4b", s0 - 108, -(ROAD_HALF + 74));
    } else {
      board(name, null, "#0b7a4b", s0 - 150, -(ROAD_HALF + 74));
      for (let s = place.s0 + 60; s < s0 - 60; s += 95) {
        for (const sd of [-1, 1]) if (sd > 0 || Math.abs(s - (s0 - 150)) > 90) put(pick(s < s0 - 260 ? [...place.trees, ...place.houses] : place.trees), s, sd * (ROAD_HALF + 74 + rnd() * 60));
        scatter(s);
      }
    }
    if (place.i === trip.places.length - 1) for (let k = 1; k < 9; k++) for (const sd of [-1, 1]) put(pick(place.trees), s0 + 170 + k * 100, sd * (ROAD_HALF + 90 + rnd() * 110));

    /** Arrière-plans, visibles sur les écrans larges. */
    function scatter(s: number) {
      for (const sd of [-1, 1]) for (let x = 330 + rnd() * 60; x < 1150; x += 150 + rnd() * 90) put(pick(place.far), s + rnd() * 120, sd * x, 1 + rnd() * 0.25);
    }
    return { standing: st, flats: fl };
  }

  const near = (p: TripPlace, s: number) => p.s1 > s - 900 && p.s0 < s + 2700;
  const namesOf = (p: TripPlace) => [...new Set([...p.houses, ...p.trees, ...p.small, ...p.marks, ...p.far, ...(p.section ? [] : ["arrivee", "sommet"])])];
  async function ensure(p: TripPlace) {
    if (chunks.has(p.i) || building.has(p.i)) return;
    building.add(p.i);
    await Promise.all([...SHARED, ...namesOf(p)].map(load));
    building.delete(p.i);
    if (dead) return;
    chunks.set(p.i, buildPlace(p));
    assemble();
  }
  /** Lieux proches du point regardé : eux seuls sont donnés à dessiner. */
  let active = "";
  function assemble(force = true) {
    const on = trip.places.filter((p) => chunks.has(p.i) && near(p, globe.focus));
    const key = on.map((p) => p.i).join();
    if (!force && key === active) return;
    active = key;
    globe.setObjects([...on.flatMap((p) => chunks.get(p.i)!.standing), taxi as Standing], [...on.flatMap((p) => chunks.get(p.i)!.flats), bay, taxiShadow, beam]);
  }
  function paintNear() {
    for (const l of lazy) {
      const d = l.o.s - globe.focus;
      if (d > -800 && d < 1600) l.o.tex ??= globe.texture(l.draw());
      else if (l.o.tex && (d < -1400 || d > 2400)) {
        globe.free(l.o.tex);
        l.o.tex = null;
      }
    }
  }
  function repaint(i: number) {
    const o = signs[i];
    if (o?.tex && trip.kind[i] !== "summit") globe.redraw(o.tex, paintSign(i));
  }
  function rebuild() {
    for (const l of lazy) if (l.o.tex) globe.free(l.o.tex);
    lazy.length = 0;
    signs.length = 0;
    lamps.clear();
    chunks.clear();
    for (const p of trip.places) if (near(p, globe.focus)) void ensure(p);
  }

  // ───────────── taxi ─────────────
  const bay: Flat = { x: 0, s: 0, w: 92, l: 92, tex: drawn.bay };
  const taxiShadow: Flat = { x: 0, s: 0, w: 74, l: 50, tex: drawn.shadow };
  const beam: Flat = { x: 0, s: 0, w: 120, l: 190, tex: drawn.beam, add: true, night: true };

  function placeTaxi(now: number) {
    taxi.x = roadX(taxi.s) + ROAD_HALF * 0.38;
    taxi.roll = taxi.mode === "dos" ? -roadSlope(taxi.s) * 0.34 : 0;
    taxi.tex = tex.get(`taxi-${taxi.mode}`) ?? null;
    const hop = taxi.jump ? Math.max(0, Math.sin(((now - taxi.jump) / 420) * Math.PI)) * 16 : 0;
    if (taxi.jump && now - taxi.jump > 420) taxi.jump = 0;
    taxi.y = hop + (taxi.busy ? Math.abs(Math.sin(now / 55)) * 1.6 : 0);
    const breathe = taxi.busy || calm ? 0 : Math.sin(now / 420) * 0.012;
    taxi.h = 71 * (1 + breathe);
    taxi.w = taxi.tex ? ((71 * taxi.tex.w) / taxi.tex.h) * (1 - breathe) * taxi.squash : 60;
    taxiShadow.x = taxi.x;
    taxiShadow.s = taxi.s;
    beam.s = taxi.s + 118;
    beam.x = roadX(beam.s) + ROAD_HALF * 0.38;
    beam.angle = Math.atan(roadSlope(taxi.s + 60));
    beam.alpha = taxi.mode === "dos" ? taxi.squash : 0;
    bay.s = stopAt(Math.min(shown, N - 1));
    bay.x = roadX(bay.s) + ROAD_HALF * 0.38;
    bay.alpha = shown < N && !taxi.busy ? 0.65 + (calm ? 0 : 0.35 * Math.sin(now / 330)) : 0;
    bay.w = bay.l = 88 + (calm ? 0 : 6 * Math.sin(now / 330));
  }

  const tweens = new Set<{ ms: number; fn: (k: number) => void; done: () => void; t0: number }>();
  const tween = (ms: number, fn: (k: number) => void) => new Promise<void>((done) => void tweens.add({ ms, fn, done, t0: performance.now() }));
  /** Le taxi se retourne : de face quand il attend, de dos quand il roule. */
  async function turn(mode: "face" | "dos") {
    if (taxi.mode === mode) return;
    if (!calm) await tween(130, (k) => void (taxi.squash = 1 - k * 0.92));
    taxi.mode = mode;
    if (!calm) await tween(150, (k) => void (taxi.squash = 0.08 + k * 0.92));
    taxi.squash = 1;
  }
  async function drive(to: number) {
    taxi.busy = true;
    globe.follow(camOnTaxi);
    const from = taxi.s;
    if (calm) taxi.s = to;
    else {
      await turn("dos");
      const ms = 1150 + Math.min(2200, Math.abs(to - from) * 3.2);
      sfx.engine(ms / 1000);
      await tween(ms, (k) => {
        taxi.s = lerp(from, to, inOut(k));
        globe.sort();
      });
    }
    globe.sort();
    taxi.busy = false;
    await turn("face");
  }

  /** Rattrape la vraie progression : les panneaux passent au vert, puis le taxi roule jusqu'à l'étape en cours. */
  let advancing = false;
  async function advance() {
    if (advancing || dead) return;
    if (progress.cur < shown || progress.cur - shown > 6) {
      // Autre appareil, autre compte ou progression effacée : le taxi est posé à la bonne étape, sans trajet.
      const old = shown;
      shown = progress.cur;
      for (let i = Math.min(old, shown); i <= Math.min(Math.max(old, shown), N - 1); i++) repaint(i);
      taxi.s = stopAt(shown);
      globe.follow(camOnTaxi, true);
      globe.sort();
      opts.onPlaced(shown);
      return;
    }
    if (progress.cur === shown) return;
    advancing = true;
    taxi.busy = true;
    const before = shown;
    // Attend que la carte soit visible (une fiche ou l'histoire peut être ouverte).
    while (paused && !dead) await wait(150);
    await wait(calm ? 0 : 450);
    while (shown < progress.cur && !dead) {
      const i = shown++;
      repaint(i);
      if (signs[i]) signs[i].pop = performance.now();
      const lamp = lamps.get(i);
      if (lamp) Object.assign(lamp, { tex: tex.get("feu-vert") ?? lamp.tex, w: 34 });
      // Une seule étape gagnée : ses étoiles tintent une à une. Plusieurs d'un coup : une note par panneau.
      const won = progress.cur - before === 1 ? progress.stars[i] : 1;
      for (let k = 0; k < won; k++) {
        sfx.star(won > 1 ? k : Math.min(2, i - before));
        if (k < won - 1) await wait(150);
      }
      await wait(calm ? 0 : 260);
    }
    if (dead) return;
    await wait(calm ? 0 : 300);
    opts.onArrive(shown, before);
    await drive(stopAt(shown));
    if (shown < N) {
      repaint(shown);
      if (signs[shown]) signs[shown].pop = performance.now();
    }
    advancing = false;
    if (progress.cur !== shown) void advance();
  }

  // ───────────── image par image ─────────────
  let view: View = { place: -1, step: -1, mode: "busy" };
  let lastPaint = 0;
  let hand: HTMLElement | null = null;
  function frame(api: Globe, now: number) {
    for (const w of tweens) {
      const k = Math.min(1, Math.max(0, (now - w.t0) / w.ms));
      w.fn(k);
      if (k >= 1) {
        tweens.delete(w);
        w.done();
      }
    }
    placeTaxi(now);
    const at = stepNear(trip, api.focus);
    for (let i = Math.max(0, at - 6); i < Math.min(N, at + 12); i++) {
      const o = signs[i];
      if (!o) continue;
      if (o.pop) {
        const k = Math.min(1, (now - o.pop) / 620);
        o.scale = 1 + Math.sin(k * Math.PI) * 0.5 * (1 - k * 0.4);
        if (k >= 1) o.pop = 0;
      } else if (i === shown) {
        o.scale = 1.16 + (calm ? 0 : Math.sin(now / 260) * 0.035);
        o.y = calm ? 0 : Math.max(0, Math.sin(now / 260)) * 5;
      } else {
        o.scale = 1;
        o.y = 0;
      }
    }
    if (hand && signs[shown]) {
      const p = api.project(signs[shown].x, signs[shown].s, 62);
      hand.style.transform = `translate(${p.x - 10}px, ${p.y - 4}px)`;
    }
    if (now - lastPaint < 120) return;
    lastPaint = now;
    for (const p of trip.places) if (near(p, api.focus)) void ensure(p);
    assemble(false);
    paintNear();
    const seen = stepNear(trip, api.focus - 60);
    const away = !api.following && Math.abs(api.focus - camOnTaxi()) > 230;
    const mode: Mode = taxi.busy ? "busy" : away ? "back" : "play";
    const place = trip.placeOf[seen];
    // Petit cran quand on fait défiler la route au doigt.
    if (seen !== view.step && view.step >= 0 && !api.following && !taxi.busy) sfx.notch();
    if (seen !== view.step || mode !== view.mode || place !== view.place) opts.onView((view = { place, step: seen, mode }));
  }

  // ───────────── lumière ─────────────
  function setLight(name: LightName, instant = false) {
    const to = LIGHTS[name];
    const from = structuredClone(globe.light);
    const set = (k: number) => {
      for (const c of ["tint", "ui", "haze"] as const) globe.light[c] = to[c].map((v, i) => lerp(from[c][i], v, k)) as Light["tint"];
      globe.light.night = lerp(from.night, to.night, k);
    };
    if (instant || calm) set(1);
    else void tween(1400, set);
  }

  // ───────────── toucher ─────────────
  let press: [number, number] | null = null;
  const onDown = (e: PointerEvent) => void (press = [e.clientX, e.clientY]);
  function onClick(e: MouseEvent) {
    if (!press || Math.hypot(e.clientX - press[0], e.clientY - press[1]) > 9 || taxi.busy) return;
    const box = canvas.getBoundingClientRect();
    const x = e.clientX - box.left;
    const y = e.clientY - box.top;
    let best = -1;
    let dist = 46;
    const at = stepNear(trip, globe.focus);
    for (let i = Math.max(0, at - 6); i < Math.min(N, at + 12); i++) {
      const o = signs[i];
      if (!o) continue;
      const p = globe.project(o.x, o.s, o.h * 0.56);
      if (p.a > 1.05) continue;
      const d = Math.hypot(p.x - x, p.y - y) / Math.max(1, (o.w * p.scale) / 90);
      if (d < dist) {
        dist = d;
        best = i;
      }
    }
    // Le taxi klaxonne quand on le touche.
    const c = globe.project(taxi.x, taxi.s, 32);
    if (Math.hypot(c.x - x, c.y - y) < Math.min(34, dist)) {
      taxi.jump = performance.now();
      sfx.horn();
      return;
    }
    if (best >= 0) opts.onStep(best);
  }
  function onKey(e: KeyboardEvent) {
    if (paused) return;
    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      e.preventDefault();
      globe.nudge(e.key === "ArrowUp" ? 130 : -130);
    } else if (e.key === "Enter" && shown < N) opts.onStep(shown);
  }
  const onLost = (e: Event) => {
    e.preventDefault();
    if (!dead) opts.onLost();
  };
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("click", onClick);
  canvas.addEventListener("keydown", onKey);
  canvas.addEventListener("webglcontextlost", onLost);

  // ───────────── départ ─────────────
  taxi.s = stopAt(shown);
  setLight(opts.light, true);
  globe.follow(camOnTaxi, true);
  void (async () => {
    const here = trip.places[trip.placeOf[Math.min(shown, N - 1)]];
    await Promise.all([loadFonts(lang), ...SHARED.map(load), ...namesOf(here).map(load)]);
    if (dead) return;
    await ensure(here);
    paintNear();
    globe.start();
    opts.onReady();
    void advance();
  })();

  const api = {
    /** Nouvelle progression (étape réussie, synchronisation avec le compte). */
    setProgress(p: Progress) {
      const old = progress;
      progress = p;
      for (let i = 0; i < N; i++) if (i < shown && (old.stars[i] !== p.stars[i] || old.review[i] !== p.review[i])) repaint(i);
      void advance();
    },
    setLang(l: Lang) {
      if (l === lang) return;
      lang = l;
      void loadFonts(l).then(() => !dead && rebuild());
    },
    setLight,
    setPaused: (v: boolean) => void (paused = v),
    /** Main qui montre l'étape en cours (élément placé au-dessus de la carte). */
    setHand: (el: HTMLElement | null) => void (hand = el),
    home: () => globe.follow(camOnTaxi),
    lookAt: (i: number) => globe.lookAt(trip.s[i] + 90),
    /** Petit rebond d'un panneau verrouillé que l'on touche. */
    shake: (i: number) => signs[i] && (signs[i].pop = performance.now()),
    /** Tour du lieu : la caméra part au loin puis revient au taxi. */
    async tour() {
      if (calm || taxi.busy) return;
      const p = trip.places[trip.placeOf[Math.min(shown, N - 1)]];
      let pos = Math.min(p.s1 - 200, taxi.s + 2300);
      const from = pos;
      globe.follow(() => pos, true);
      taxi.busy = true;
      await wait(350);
      await tween(3600, (k) => void (pos = lerp(from, camOnTaxi(), inOut(k))));
      taxi.busy = false;
      globe.follow(camOnTaxi);
    },
    /** Rectangle d'un panneau à l'écran, pour les captures du guide et les essais. */
    rect(i: number) {
      const o = signs[i];
      if (!o) return null;
      const p = globe.project(o.x, o.s, 0);
      const box = canvas.getBoundingClientRect();
      const w = o.w * p.scale;
      const h = o.h * p.scale;
      return { x: box.left + p.x - w / 2, y: box.top + p.y - h * (1 - (o.foot ?? 0)), w, h, a: p.a };
    },
    ids: trip.nodes.map((n) => n.id),
    places: trip.places.map(({ id, from, to }) => ({ id, from, to })),
    get shown() {
      return shown;
    },
    destroy() {
      dead = true;
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("click", onClick);
      canvas.removeEventListener("keydown", onKey);
      canvas.removeEventListener("webglcontextlost", onLost);
      globe.destroy();
    },
  };
  return api;
}

export { GAP };
