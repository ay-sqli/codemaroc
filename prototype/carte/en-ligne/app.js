/** Prototype « La route de Tanger » : le monde, le taxi, les étapes, l'histoire et les questions. */
import { createGlobe, roadX, roadSlope, ROAD_HALF } from "./globe.js";

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const lerp = (a, b, t) => a + (b - a) * t;
const inOut = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

// ───────────── textes : une seule langue à la fois ─────────────
const T = {
  fr: {
    city: "Tanger", next: "Fès", play: (n) => `Jouer l'étape ${n}`, back: "Revenir au taxi", menu: "Menu", close: "Fermer",
    step: (n) => `Étape ${n}`, kind: { sign: "Reconnaître les panneaux", rule: "Comprendre les règles", defi: "Le défi du quartier" },
    three: "3 questions. Sans erreur, tu gagnes 3 étoiles.", start: "Commencer", again: "Rejouer", go: "Continuer", skip: "Passer",
    locked: (n) => `Termine d'abord l'étape ${n}`, good: "Bien vu !", bad: "Pas tout à fait", right: (a) => `Bonne réponse : ${a}`,
    tap: "Touche le panneau pour commencer ta première étape.", first: "Regarde le panneau, puis touche sa signification.",
    win: ["Étape passée !", "Très bien !", "Sans faute !"],
    winSub: ["Rejoue-la quand tu veux pour gagner les étoiles qui manquent.", "Encore un petit effort pour les 3 étoiles.", "Driss est fier de toi. Le taxi peut repartir."],
    defiWin: "Le feu passe au vert. Zerbane, lui, attend toujours.",
    end: "Tanger est terminée. Prochaine ville : Fès.", endBtn: "Revoir Tanger",
    lang: "Langue", light: "Moment de la journée", lights: { auto: "Auto", day: "Jour", evening: "Soir", night: "Nuit" }, sound: "Sons", on: "Activés", off: "Coupés",
    intro: "Revoir l'histoire", reset: "Recommencer", drag: "Fais glisser la route pour voir la suite.",
    driss: ["Driss, moniteur à Tanger", ["Bienvenue à Tanger ! Moi, c'est Driss, ton moniteur.", "Un panneau appris, un bout de route gagné. On démarre ?"]],
    zerbane: ["Zerbane, toujours pressé", ["Zerbane n'attend jamais : il s'est arrêté sur le passage piéton !", "Réussis le défi et montre-lui comment on conduit."]],
  },
  ar: {
    city: "طنجة", next: "فاس", play: (n) => `ابدأ المرحلة ${n}`, back: "العودة إلى الطاكسي", menu: "القائمة", close: "إغلاق",
    step: (n) => `المرحلة ${n}`, kind: { sign: "التعرف على العلامات", rule: "فهم القواعد", defi: "تحدي الحي" },
    three: "3 أسئلة. بدون خطأ تربح 3 نجوم.", start: "ابدأ", again: "أعد المرحلة", go: "متابعة", skip: "تخطي",
    locked: (n) => `أكمل المرحلة ${n} أولا`, good: "أحسنت !", bad: "ليس تماما", right: (a) => `الجواب الصحيح : ${a}`,
    tap: "المس العلامة لتبدأ مرحلتك الأولى.", first: "انظر إلى العلامة ثم المس معناها.",
    win: ["اجتزت المرحلة !", "جيد جدا !", "بدون أي خطأ !"],
    winSub: ["أعدها متى شئت لتربح النجوم الناقصة.", "مجهود صغير آخر وتربح 3 نجوم.", "إدريس فخور بك. يمكن للطاكسي أن ينطلق."],
    defiWin: "أصبح الضوء أخضر. أما زربان فما زال ينتظر.",
    end: "أنهيت طنجة. المدينة المقبلة : فاس.", endBtn: "شاهد طنجة من جديد",
    lang: "اللغة", light: "وقت اليوم", lights: { auto: "تلقائي", day: "نهار", evening: "مساء", night: "ليل" }, sound: "الأصوات", on: "مفعلة", off: "متوقفة",
    intro: "أعد مشاهدة القصة", reset: "ابدأ من جديد", drag: "اسحب الطريق لترى ما ينتظرك.",
    driss: ["إدريس، مدرب السياقة بطنجة", ["مرحبا بك في طنجة ! أنا إدريس، مدربك على السياقة.", "كل علامة تتعلمها تقربك من الرخصة. هل ننطلق ؟"]],
    zerbane: ["زربان، مستعجل دائما", ["زربان لا ينتظر أبدا : لقد وقف فوق ممر الراجلين !", "انجح في التحدي وأره كيف تكون السياقة."]],
  },
};

// ───────────── progression (gardée sur l'appareil) ─────────────
const KEY = "code-maroc-proto-tanger";
let S = { stars: [], lang: "fr", light: "auto", sound: true, seen: {} };
try {
  S = { ...S, ...JSON.parse(localStorage.getItem(KEY) || "{}") };
} catch { /* stockage indisponible : la partie dure le temps de la visite */ }
if (params.has("done")) S = { ...S, stars: Array.from({ length: +params.get("done") }, (_, i) => 1 + ((i * 7 + 2) % 3)), seen: { driss: 1, zerbane: 1 } };
if (params.has("lang")) S.lang = params.get("lang") === "ar" ? "ar" : "fr";
if (params.has("light")) S.light = params.get("light");
const save = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify(S));
  } catch { /* idem */ }
};
const t = () => T[S.lang];
const L = (pair) => pair[S.lang === "ar" ? 1 : 0];

// ───────────── sons ─────────────
let ac = null;
const buffers = {};
function audio() {
  if (ac || !S.sound) return;
  try {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    for (const n of ["tap", "correct", "wrong", "complete", "horn", "summit"])
      fetch(`assets/sfx/${n}.wav`).then((r) => r.arrayBuffer()).then((b) => ac.decodeAudioData(b)).then((b) => (buffers[n] = b)).catch(() => {});
  } catch { ac = null; }
}
addEventListener("pointerdown", audio, { capture: true });
addEventListener("keydown", audio, { capture: true });
function sound(name, vol = 0.7) {
  if (!ac || !S.sound || !buffers[name]) return;
  const src = ac.createBufferSource();
  const g = ac.createGain();
  src.buffer = buffers[name];
  g.gain.value = vol;
  src.connect(g).connect(ac.destination);
  src.start();
}
/** Petit moteur : deux oscillateurs filtrés dont la hauteur suit la vitesse. */
function engine(seconds) {
  if (!ac || !S.sound) return;
  const now = ac.currentTime;
  const g = ac.createGain();
  const f = ac.createBiquadFilter();
  f.type = "lowpass";
  f.frequency.value = 520;
  g.gain.setValueAtTime(0, now);
  g.gain.linearRampToValueAtTime(0.13, now + 0.15);
  g.gain.setValueAtTime(0.13, now + seconds * 0.7);
  g.gain.linearRampToValueAtTime(0, now + seconds + 0.1);
  f.connect(g).connect(ac.destination);
  for (const [type, k] of [["sawtooth", 1], ["square", 0.5]]) {
    const o = ac.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(58 * k, now);
    o.frequency.linearRampToValueAtTime(132 * k, now + seconds * 0.45);
    o.frequency.linearRampToValueAtTime(54 * k, now + seconds);
    o.connect(f);
    o.start(now);
    o.stop(now + seconds + 0.12);
  }
}

// ───────────── dessins faits en code ─────────────
const canvas = (w, h, draw) => {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d"), w, h);
  return c;
};
const STAR = new Path2D("M12 2l3 6.600 7.200.800-5.400 4.900 1.500 7.100L12 17.800 5.700 21.400l1.500-7.100L1.800 9.400 9 8.600z");
const starSvg = (on, i = 0) => `<svg viewBox="0 0 24 24"><path class="st${on ? " on" : ""}" style="animation-delay:${0.25 + i * 0.32}s" d="m12 2 3 6.600 7.200.800-5.400 4.900 1.500 7.100L12 17.800 5.700 21.400l1.500-7.100L1.800 9.400 9 8.600z"/></svg>`;
const stars3 = (n) => `<div class="row3" role="img" aria-label="${n}/3">${[0, 1, 2].map((i) => starSvg(i < n, i)).join("")}</div>`;

const SW = 200;
const SH = 300;
/** Une étape = un panneau de signalisation : rond pour les panneaux, carré bleu pour les règles, losange pour le défi. */
function signCanvas(kind, state, n, stars) {
  return canvas(SW, SH, (g) => {
    const cx = SW / 2;
    const cy = 132;
    const off = state === "locked";
    g.lineJoin = "round";
    // poteau et socle
    g.fillStyle = "#1d2733";
    g.fillRect(cx - 10, cy + 60, 20, 98);
    g.fillStyle = off ? "#9aa4ae" : "#b9c3cc";
    g.fillRect(cx - 6, cy + 60, 12, 96);
    g.beginPath();
    g.ellipse(cx, SH - 13, 30, 10, 0, 0, 7);
    g.fillStyle = "#1d2733";
    g.fill();
    const face = (r) => {
      g.beginPath();
      if (kind === "rule") g.roundRect(cx - r * 0.93, cy - r * 0.93, r * 1.86, r * 1.86, r * 0.24);
      else if (kind === "defi") {
        g.save();
        g.translate(cx, cy);
        g.rotate(Math.PI / 4);
        g.roundRect(-r * 0.86, -r * 0.86, r * 1.72, r * 1.72, r * 0.16);
        g.restore();
      } else g.arc(cx, cy, r, 0, 7);
    };
    const paint = (r, c) => { face(r); g.fillStyle = c; g.fill(); };
    paint(82, "#1d2733");
    if (off) {
      paint(77, "#f1efe9");
      paint(70, kind === "rule" ? "#8b9aa8" : kind === "defi" ? "#b9b09a" : "#a9a39b");
      if (kind !== "rule") paint(kind === "defi" ? 60 : 53, "#e9e6df");
    } else if (state === "done") {
      paint(77, "#ffffff");
      paint(70, "#178a4c");
    } else {
      paint(77, "#ffffff");
      paint(71, kind === "rule" ? "#1c62b7" : kind === "defi" ? "#f7b91c" : "#d92b2b");
      if (kind === "sign") paint(52, "#ffffff");
    }
    g.textAlign = "center";
    g.textBaseline = "middle";
    if (state === "done") {
      g.strokeStyle = "#fff";
      g.lineWidth = 17;
      g.lineCap = "round";
      g.beginPath();
      g.moveTo(cx - 32, cy + 3);
      g.lineTo(cx - 9, cy + 27);
      g.lineTo(cx + 34, cy - 23);
      g.stroke();
    } else {
      g.font = `900 ${n > 9 ? 66 : 76}px Nunito, system-ui, sans-serif`;
      g.fillStyle = off ? (kind === "rule" ? "#f1efe9" : "#77716a") : kind === "rule" ? "#fff" : "#1d2733";
      g.fillText(n, cx, cy + 5);
    }
    if (state === "done")
      for (let i = 0; i < 3; i++) {
        const mid = i === 1;
        const k = mid ? 2.5 : 2.1;
        g.save();
        g.translate(cx + (i - 1) * 56 - 12 * k, (mid ? 28 : 44) - 12 * k);
        g.scale(k, k);
        g.lineWidth = 2.6;
        g.strokeStyle = "#1d2733";
        g.stroke(STAR);
        g.fillStyle = i < stars ? "#ffc928" : "#7f8b96";
        g.fill(STAR);
        g.restore();
      }
  });
}
/** Grand panneau bleu de direction. */
function boardCanvas(title, small, color = "#14508f") {
  return canvas(512, 300, (g, w) => {
    g.fillStyle = "#1d2733";
    g.fillRect(96, 180, 24, 116);
    g.fillRect(392, 180, 24, 116);
    g.fillStyle = "#b9c3cc";
    g.fillRect(101, 180, 14, 112);
    g.fillRect(397, 180, 14, 112);
    const box = (m, r, c) => { g.beginPath(); g.roundRect(m, m, w - 2 * m, 200 - 2 * m, r); g.fillStyle = c; g.fill(); };
    box(3, 26, "#1d2733");
    box(9, 21, "#ffffff");
    box(18, 14, color);
    g.fillStyle = "#fff";
    g.textAlign = "center";
    g.textBaseline = "middle";
    if (S.lang === "ar") g.direction = "rtl";
    const face = S.lang === "ar" ? "Cairo, sans-serif" : "Nunito, sans-serif";
    const words = title.split(" ");
    let size = 62;
    let lines;
    for (; size > 28; size -= 3) {
      g.font = `900 ${size}px ${face}`;
      lines = [""];
      for (const word of words) {
        const next = `${lines.at(-1)} ${word}`.trim();
        if (g.measureText(next).width > 440 && lines.at(-1)) lines.push(word);
        else lines[lines.length - 1] = next;
      }
      if (lines.length <= (small ? 1 : 2) && lines.every((l) => g.measureText(l).width <= 440)) break;
    }
    const y = small ? 118 : 104;
    lines.forEach((l, i) => g.fillText(l, w / 2, y + (i - (lines.length - 1) / 2) * size * 1.08));
    if (small) {
      g.font = `800 32px ${face}`;
      g.fillText(small, w / 2, 56);
    }
  });
}
const shadowCanvas = () => canvas(128, 128, (g) => {
  const r = g.createRadialGradient(64, 64, 20, 64, 64, 62);
  r.addColorStop(0, "rgba(60,38,14,.42)");
  r.addColorStop(0.7, "rgba(60,38,14,.26)");
  r.addColorStop(1, "rgba(60,38,14,0)");
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
});
const glowCanvas = (a, b) => canvas(128, 128, (g) => {
  const r = g.createRadialGradient(64, 64, 2, 64, 64, 63);
  r.addColorStop(0, a);
  r.addColorStop(0.35, b);
  r.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
});
const beamCanvas = () => canvas(128, 256, (g) => {
  const r = g.createRadialGradient(64, 250, 4, 64, 250, 240);
  r.addColorStop(0, "rgba(255,226,150,.75)");
  r.addColorStop(1, "rgba(255,226,150,0)");
  g.fillStyle = r;
  g.filter = "blur(7px)";
  g.beginPath();
  g.moveTo(48, 256);
  g.lineTo(80, 256);
  g.lineTo(108, 24);
  g.quadraticCurveTo(64, 0, 20, 24);
  g.fill();
});
/** Passage piéton et ligne d'arrêt, vus de dessus. */
const crossCanvas = () => canvas(512, 256, (g) => {
  g.fillStyle = "#f7f5ef";
  for (let x = 14; x < 500; x += 54) g.fillRect(x, 8, 30, 160);
  g.fillRect(262, 212, 240, 26);
});
const bayCanvas = () => canvas(256, 256, (g) => {
  g.beginPath();
  g.ellipse(128, 128, 112, 112, 0, 0, 7);
  g.fillStyle = "rgba(255,212,71,.34)";
  g.fill();
  g.lineWidth = 14;
  g.strokeStyle = "rgba(255,222,110,.95)";
  g.stroke();
});
/** Touffes d'herbe et cailloux répétés sur tout le sol. */
const groundCanvas = () => canvas(512, 512, (g) => {
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 26; i++) {
    const x = 24 + rnd() * 464;
    const y = 24 + rnd() * 464;
    if (rnd() < 0.55) {
      g.strokeStyle = rnd() < 0.5 ? "rgba(118,146,62,.9)" : "rgba(150,166,78,.9)";
      g.lineWidth = 4;
      g.lineCap = "round";
      for (const k of [-1, -0.3, 0.4, 1]) {
        g.beginPath();
        g.moveTo(x + k * 4, y);
        g.lineTo(x + k * 11, y - 15 + Math.abs(k) * 5);
        g.stroke();
      }
    } else {
      g.fillStyle = "rgba(176,134,84,.75)";
      g.beginPath();
      g.ellipse(x, y, 4 + rnd() * 5, 3 + rnd() * 3, 0, 0, 7);
      g.fill();
    }
  }
});

// ───────────── le monde ─────────────
const GAP = 156;
const sAt = (i) => 170 + i * GAP;
let D; // étapes et questions
let globe;
let N = 0;
let signs = [];
let lightsAt = {};
const img = {};
const tx = {};
const taxi = { s: 0, x: 0, y: 0, w: 60, h: 71, foot: 0.03, roll: 0, mode: "face", squash: 1, ui: true, busy: false };
let bay, beam, taxiShadow;

const DECO = ["maison-blanche", "maison-tuiles", "maison-ocre", "riad", "etal", "cafe", "palmier", "oranger", "cypres", "figuier", "buisson", "lampadaire", "pots", "agave",
  "phare", "mosquee", "kasbah", "fontaine", "auto-ecole", "station", "taxi-dos", "taxi-face", "feu-rouge", "feu-vert"];
/** Largeur dans le monde, part du dessin devant le point d'ancrage. */
const SIZE = {
  "maison-blanche": [132, 0.24], "maison-tuiles": [128, 0.2], "maison-ocre": [122, 0.19], riad: [146, 0.2], etal: [136, 0.19], cafe: [142, 0.2],
  palmier: [84, 0.04], oranger: [82, 0.05], cypres: [36, 0.04], figuier: [100, 0.05], buisson: [44, 0.16], pots: [44, 0.12], agave: [44, 0.14], lampadaire: [25, 0.03],
  phare: [168, 0.17], mosquee: [196, 0.16], kasbah: [204, 0.14], fontaine: [122, 0.3], "auto-ecole": [148, 0.22], station: [168, 0.24],
};
const LANDMARK = { 1: "auto-ecole", 2: "etal", 5: "fontaine", 7: "phare", 11: "cafe", 14: "mosquee", 19: "station", 25: "kasbah", 28: "riad", 32: "phare", 36: "etal", 42: "cafe" };
const statusOf = (i) => (S.stars[i] ? "done" : i === S.stars.length ? "current" : "locked");

function buildWorld() {
  const st = [];
  const fl = [];
  signs = [];
  lightsAt = {};
  let seed = 11;
  const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const put = (name, s, off, extra = {}) => {
    const [w0, foot] = SIZE[name];
    const w = w0 * (extra.k ?? 1);
    const h = (w * tx[name].h) / tx[name].w;
    const o = { x: roadX(s) + off, s, w, h, foot, tex: tx[name], ...extra };
    st.push(o);
    fl.push({ x: o.x + w * 0.05, s: s + 2, w: w * 1.12, l: w * 0.62, tex: tx.shadow });
    return o;
  };
  const houses = ["maison-blanche", "maison-tuiles", "maison-ocre", "maison-blanche", "riad", "maison-tuiles"];
  const trees = ["palmier", "oranger", "cypres", "figuier", "palmier"];
  const small = ["buisson", "pots", "agave", "buisson"];

  const isUnit = (i) => i < N && (i === 0 || D.steps[i - 1].u !== D.steps[i].u);
  const special = (i) => isUnit(i) || LANDMARK[i];
  // bord de route : un panneau d'étape à droite, puis à gauche ; les maisons remplissent l'autre côté
  D.steps.forEach((step, i) => {
    const s = sAt(i);
    const side = i % 2 ? -1 : 1;
    const o = { x: roadX(s) + side * (ROAD_HALF + 37), s, w: 74, h: 111, foot: 0.045, ui: true, i, kind: step.k, tex: globe.texture(signCanvas(step.k, statusOf(i), i + 1, S.stars[i])) };
    signs.push(o);
    st.push(o);
    fl.push({ x: o.x, s, w: 58, l: 40, tex: tx.shadow });

    // derrière le panneau : une maison ; en face : un repère ou un arbre
    // (sauf si un repère ou un panneau de quartier prend la place juste après)
    if (!special(i + 1)) put(pick(houses), s + 84, side * (ROAD_HALF + 92 + rnd() * 14), { k: 0.94 + rnd() * 0.12 });
    else put(pick(small), s + 62, side * (ROAD_HALF + 58 + rnd() * 20));
    const mark = LANDMARK[i];
    if (isUnit(i)) {
      const b = { x: roadX(s - 8) - side * (ROAD_HALF + 76), s: s - 8, w: 128, h: 75, foot: 0.03, ui: true, tex: globe.texture(boardCanvas(L(D.units[step.u]))) };
      st.push(b);
      fl.push({ x: b.x, s: b.s, w: 150, l: 34, tex: tx.shadow });
      put(pick(trees), s + 74, -side * (ROAD_HALF + 74 + rnd() * 50));
    } else if (mark) {
      put(mark, s - 14, -side * (ROAD_HALF + 20 + SIZE[mark][0] / 2));
    } else {
      put(pick(trees), s + 8, -side * (ROAD_HALF + 58 + rnd() * 30), { k: 0.9 + rnd() * 0.3 });
      put(pick(small), s - 44, -side * (ROAD_HALF + 36 + rnd() * 10), { k: 0.8 + rnd() * 0.3 });
    }
    put(pick(small), s + 46, side * (ROAD_HALF + 28), { k: 0.75 + rnd() * 0.25 });

    // lampadaires, en face du panneau pour ne jamais le cacher
    if (!isUnit(i) && step.k !== "defi") {
      const ls = s + 14;
      const lo = put("lampadaire", ls, -side * (ROAD_HALF + 13));
      st.push({ x: lo.x, s: ls - 1, w: 92, h: 92, foot: 0.5 - (lo.h * 0.8) / 92, tex: tx.halo, add: true, night: true });
      fl.push({ x: lo.x + side * 26, s: ls - 6, w: 190, l: 150, tex: tx.pool, add: true, night: true });
    }

    // défi : passage piéton et feu
    if (step.k === "defi") {
      const c = s + 50;
      fl.push({ x: roadX(c), s: c, w: ROAD_HALF * 1.62, l: 56, angle: Math.atan(roadSlope(c)), tex: tx.cross });
      const open = !!S.stars[i];
      const f = { x: roadX(c) - side * (ROAD_HALF + 14), s: c - 22, w: open ? 34 : 44, h: 64, foot: -0.2, tex: open ? tx["feu-vert"] : tx["feu-rouge"], ui: true };
      const pole = { x: f.x, s: c - 21.500, w: 6, h: 22, foot: 0, tex: tx.pole };
      lightsAt[i] = f;
      st.push(pole, f);
    }

    // arrière-plans, visibles sur les écrans larges
    for (const sd of [-1, 1])
      for (let x = 330 + rnd() * 60; x < 1150; x += 150 + rnd() * 90) {
        const name = rnd() < 0.62 ? pick(houses) : pick(trees);
        put(name, s + rnd() * 120, sd * x, { k: 1 + rnd() * 0.25 });
      }
  });
  // avant le départ et après la dernière étape
  for (let k = 1; k < 4; k++) for (const sd of [-1, 1]) put(pick(trees), sAt(0) - k * 95, sd * (ROAD_HALF + 60 + rnd() * 50));
  const hi = { x: roadX(60) - (ROAD_HALF + 74), s: 62, w: 128, h: 75, foot: 0.03, ui: true, tex: globe.texture(boardCanvas(t().city, null, "#0b7a4b")) };
  const e = sAt(N) + 60;
  const bye = { x: roadX(e) + ROAD_HALF + 76, s: e, w: 128, h: 75, foot: 0.03, ui: true, tex: globe.texture(boardCanvas(t().next, S.lang === "ar" ? "المدينة المقبلة" : "Prochaine ville")) };
  st.push(hi, bye);
  fl.push({ x: hi.x, s: 62, w: 150, l: 34, tex: tx.shadow }, { x: bye.x, s: e, w: 150, l: 34, tex: tx.shadow });
  put("kasbah", e + 90, -(ROAD_HALF + 120));
  for (let k = 0; k < 8; k++) for (const sd of [-1, 1]) put(pick(trees), e + 190 + k * 100, sd * (ROAD_HALF + 60 + rnd() * 90));

  bay = { x: 0, s: 0, w: 92, l: 92, tex: tx.bay };
  taxiShadow = { x: 0, s: 0, w: 74, l: 50, tex: tx.shadow };
  beam = { x: 0, s: 0, w: 120, l: 190, tex: tx.beam, add: true, night: true };
  fl.push(bay, taxiShadow, beam);
  st.push(taxi);
  globe.setObjects(st, fl);
}

// ───────────── le taxi ─────────────
const stopAt = (i) => (i < N ? sAt(i) - 6 : sAt(N) + 40);
function placeTaxi(now) {
  const slope = roadSlope(taxi.s);
  taxi.x = roadX(taxi.s) + ROAD_HALF * 0.38;
  taxi.roll = taxi.mode === "dos" ? -slope * 0.34 : 0;
  taxi.tex = tx[`taxi-${taxi.mode}`];
  const hop = taxi.jump ? Math.max(0, Math.sin(((now - taxi.jump) / 420) * Math.PI)) * 16 : 0;
  if (taxi.jump && now - taxi.jump > 420) taxi.jump = 0;
  taxi.y = hop + (taxi.busy ? Math.abs(Math.sin(now / 55)) * 1.6 : 0);
  const breathe = taxi.busy || calm ? 0 : Math.sin(now / 420) * 0.012;
  taxi.h = 71 * (1 + breathe);
  taxi.w = 71 * (tx[`taxi-${taxi.mode}`].w / tx[`taxi-${taxi.mode}`].h) * (1 - breathe) * taxi.squash;
  taxiShadow.x = taxi.x;
  taxiShadow.s = taxi.s;
  beam.s = taxi.s + 118;
  beam.x = roadX(beam.s) + ROAD_HALF * 0.38;
  beam.angle = Math.atan(roadSlope(taxi.s + 60));
  beam.alpha = taxi.mode === "dos" ? taxi.squash : 0;
  bay.s = sAt(Math.min(S.stars.length, N - 1)) - 6;
  bay.x = roadX(bay.s) + ROAD_HALF * 0.38;
  bay.alpha = S.stars.length < N && !taxi.busy ? 0.65 + 0.35 * Math.sin(now / 330) : 0;
  bay.w = bay.l = 88 + 6 * Math.sin(now / 330);
}
/** Le taxi se retourne : de face quand il attend, de dos quand il roule. */
async function turn(mode) {
  if (taxi.mode === mode) return;
  if (!calm) await tween(130, (k) => (taxi.squash = 1 - k * 0.92));
  taxi.mode = mode;
  if (!calm) await tween(150, (k) => (taxi.squash = 0.08 + k * 0.92));
  taxi.squash = 1;
}
const tweens = new Set();
function tween(ms, fn) {
  return new Promise((done) => tweens.add({ ms, fn, done, t0: performance.now() }));
}
function runTweens(now) {
  for (const w of tweens) {
    const k = Math.min(1, Math.max(0, (now - w.t0) / w.ms));
    w.fn(k);
    if (k >= 1) {
      tweens.delete(w);
      w.done();
    }
  }
}
const camOnTaxi = () => taxi.s + 96;
async function drive(to) {
  taxi.busy = true;
  globe.follow(camOnTaxi);
  const from = taxi.s;
  if (calm) taxi.s = to;
  else {
    await turn("dos");
    const ms = 1150 + Math.min(2200, Math.abs(to - from) * 3.2);
    engine(ms / 1000);
    await tween(ms, (k) => {
      taxi.s = lerp(from, to, inOut(k));
      globe.sort();
    });
  }
  globe.sort();
  taxi.busy = false;
  await turn("face");
}

// ───────────── lumière ─────────────
const LIGHT = {
  day: { tint: [1, 1, 1], ui: [1, 1, 1], haze: [0.8, 0.9, 0.93], night: 0 },
  evening: { tint: [1, 0.83, 0.7], ui: [1, 0.95, 0.9], haze: [0.98, 0.72, 0.5], night: 0.45 },
  night: { tint: [0.4, 0.47, 0.76], ui: [0.86, 0.89, 1], haze: [0.15, 0.22, 0.45], night: 1 },
};
function lightName() {
  if (LIGHT[S.light]) return S.light;
  const h = params.has("hour") ? +params.get("hour") : new Date().getHours() + new Date().getMinutes() / 60;
  return h < 6.5 || h >= 19.5 ? "night" : h < 8 || h >= 17.5 ? "evening" : "day";
}
function applyLight(instant) {
  const name = lightName();
  $("stage").dataset.light = name;
  const to = LIGHT[name];
  const from = structuredClone(globe.light);
  const set = (k) => {
    for (const c of ["tint", "ui", "haze"]) globe.light[c] = to[c].map((v, i) => lerp(from[c][i], v, k));
    globe.light.night = lerp(from.night, to.night, k);
  };
  if (instant || calm) set(1);
  else tween(1400, set);
}

// ───────────── écran de jeu ─────────────
let modal = 0; // un panneau est ouvert : la carte se repose
let guide = null; // "tap" pendant la première prise en main
const horizon = (W, H) => (H / W > 1.3 ? 0.235 : 0.27);
let unitShown = -1;
let ctaMode = "";
let lastPaint = 0;

function frame(api, now) {
  runTweens(now);
  placeTaxi(now);
  const cur = S.stars.length;
  for (const o of signs) {
    if (o.pop) {
      const k = Math.min(1, (now - o.pop) / 620);
      o.scale = 1 + Math.sin(k * Math.PI) * 0.5 * (1 - k * 0.4);
      if (k >= 1) o.pop = 0;
    } else if (o.i === cur) {
      o.scale = 1.16 + (calm ? 0 : Math.sin(now / 260) * 0.035);
      o.y = calm ? 0 : Math.max(0, Math.sin(now / 260)) * 5;
    } else {
      o.scale = 1;
      o.y = 0;
    }
  }
  if (guide === "tap") {
    const o = signs[cur];
    const p = api.project(o.x, o.s, 62);
    $("hand").style.transform = `translate(${p.x - 10}px, ${p.y - 4}px)`;
  }
  if (now - lastPaint < 120) return;
  lastPaint = now;
  // quartier affiché en haut : celui que l'on regarde
  const seen = D.steps[Math.max(0, Math.min(N - 1, Math.round((api.focus - 60 - sAt(0)) / GAP)))].u;
  if (seen !== unitShown) {
    unitShown = seen;
    $("unit").textContent = L(D.units[seen]);
  }
  const away = !api.following && Math.abs(api.focus - camOnTaxi()) > 230;
  const mode = guide === "tap" ? "none" : taxi.busy ? "off" : away ? "back" : cur < N ? "play" : "end";
  if (mode !== ctaMode) {
    ctaMode = mode;
    $("cta").classList.toggle("off", mode === "off");
    $("cta").hidden = mode === "none";
    $("cta").classList.toggle("plain", mode === "back" || mode === "end");
    $("cta").disabled = mode === "off";
    if (mode !== "off" && mode !== "none") $("ctaText").textContent = mode === "back" ? t().back : mode === "end" ? t().endBtn : t().play(cur + 1);
  }
}

function paintTexts() {
  document.documentElement.lang = S.lang;
  document.documentElement.dir = S.lang === "ar" ? "rtl" : "ltr";
  $("city").textContent = t().city;
  $("menuBtn").setAttribute("aria-label", t().menu);
  $("count").textContent = S.stars.reduce((a, b) => a + b, 0);
  unitShown = -1;
  ctaMode = "";
}
let bannerTimer;
function banner(text, ms = 2300) {
  $("banner").textContent = text;
  $("banner").classList.add("on");
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => $("banner").classList.remove("on"), ms);
}
const show = (id, html) => {
  const el = $(id);
  el.innerHTML = html;
  el.hidden = false;
  modal++;
  el.focus({ preventScroll: true });
  return el;
};
const hide = (id) => {
  if ($(id).hidden) return;
  $(id).hidden = true;
  $(id).className = "over";
  modal--;
};
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/** Scène d'histoire : une image plein écran, une phrase à la fois. */
function story(id) {
  const [who, lines] = t()[id];
  return new Promise((done) => {
    let i = 0;
    const el = show("story", `<div class="pic" style="background-image:url(assets/story/${id}.webp)"></div>
      <button class="skip" type="button">${t().skip}</button>
      <div class="say"><div class="txt"><span class="who${id === "zerbane" ? " bad" : ""}">${who}</span><p aria-live="polite"></p></div>
      <button class="btn" type="button">${t().go}</button></div>`);
    el.classList.add(id);
    const line = () => (el.querySelector("p").textContent = lines[i]);
    const end = () => {
      hide("story");
      S.seen[id] = 1;
      save();
      done();
    };
    line();
    if (id === "zerbane") sound("horn", 0.5);
    el.querySelector(".btn").onclick = () => {
      sound("tap");
      if (++i < lines.length) line();
      else end();
    };
    el.querySelector(".skip").onclick = end;
  });
}

function openStep(i) {
  const step = D.steps[i];
  if (statusOf(i) === "locked") {
    sound("wrong", 0.35);
    signs[i].pop = performance.now();
    return banner(t().locked(S.stars.length + 1));
  }
  sound("tap");
  if (guide === "tap") {
    endGuide();
    return play(i, true);
  }
  const el = show("sheet", `<div class="card"><p>${esc(L(D.units[step.u]))}</p><h2>${t().step(i + 1)} : ${t().kind[step.k]}</h2>
    ${S.stars[i] ? stars3(S.stars[i]) : ""}<p>${t().three}</p>
    <button class="btn" type="button">${S.stars[i] ? t().again : t().start}</button></div>`);
  el.onclick = (e) => e.target === el && hide("sheet");
  el.querySelector(".btn").onclick = async () => {
    hide("sheet");
    sound("tap");
    if (step.k === "defi" && !S.seen.zerbane) await story("zerbane");
    play(i);
  };
}

const CROSS = `<svg viewBox="0 0 24 24"><path d="M5 5l14 14M19 5 5 19"/></svg>`;
async function play(i, first = false) {
  const step = D.steps[i];
  let errors = 0;
  const el = show("lesson", "");
  let quit;
  const left = new Promise((r) => (quit = () => r("quit")));
  for (let k = 0; k < step.q.length; k++) {
    const q = step.q[k];
    const help = first && k === 0;
    el.innerHTML = `<div class="bar"><button class="x" type="button" aria-label="${t().close}">${CROSS}</button>
      <div class="road" style="--p:${(k / step.q.length) * 84}%"><img src="assets/deco/taxi-biais.webp" alt="" ${S.lang === "fr" ? 'style="transform:scaleX(-1)"' : ""}></div></div>
      <div class="ask">${help ? `<p class="tip">${t().first}</p>` : ""}<h2>${esc(L(q.q))}</h2>${q.img ? `<div class="img"><img src="${q.img}" alt=""></div>` : ""}
      <div class="ans">${q.o.map((o, j) => `<button type="button" data-j="${j}" class="${help && j === q.a ? "hint" : ""}">${esc(L(o))}</button>`).join("")}</div></div><div></div>`;
    el.querySelector(".x").onclick = quit;
    const buttons = [...el.querySelectorAll(".ans button")];
    const chosen = await Promise.race([left, new Promise((r) => buttons.forEach((b) => (b.onclick = () => r(+b.dataset.j))))]);
    if (chosen === "quit") return hide("lesson");
    const ok = chosen === q.a;
    if (!ok) errors++;
    sound(ok ? "correct" : "wrong");
    buttons.forEach((b, j) => {
      b.disabled = true;
      b.classList.remove("hint");
      b.classList.toggle("ok", j === q.a);
      b.classList.toggle("no", j === chosen && !ok);
    });
    el.querySelector(".road").style.setProperty("--p", `${((k + 1) / step.q.length) * 84}%`);
    const fb = el.lastElementChild;
    fb.className = `fb pop${ok ? "" : " bad"}`;
    fb.innerHTML = `<strong role="status">${ok ? t().good : t().bad}</strong>${q.e ? `<p>${esc(L(q.e))}</p>` : ok ? "" : `<p>${esc(t().right(L(q.o[q.a])))}</p>`}
      <button class="btn${ok ? " green" : ""}" type="button">${t().go}</button>`;
    const next = fb.querySelector(".btn");
    next.focus({ preventScroll: true });
    if ((await Promise.race([left, new Promise((r) => (next.onclick = () => r("next")))])) === "quit") return hide("lesson");
  }
  const won = errors === 0 ? 3 : errors === 1 ? 2 : 1;
  await victory(el, step, won);
  finish(i, won);
}

async function victory(el, step, won) {
  sound("complete");
  const defi = step.k === "defi";
  el.className = "over win";
  el.innerHTML = `<div class="hero">${stars3(won)}<h2>${t().win[won - 1]}</h2><p>${defi ? t().defiWin : t().winSub[won - 1]}</p>
    <img class="pop" src="assets/ui/${defi ? "zerbane" : "driss-bravo"}.webp" alt=""></div><div class="end"><button class="btn" type="button">${t().go}</button></div>`;
  if (!calm)
    for (let k = 0; k < 46; k++) {
      const c = document.createElement("i");
      c.className = "conf";
      c.style.cssText = `left:${Math.random() * 100}%;background:${["#d92b2b", "#f7b91c", "#178a4c", "#1c62b7", "#fff"][k % 5]};animation-duration:${1.7 + Math.random() * 1.8}s;animation-delay:${Math.random() * 0.7}s`;
      c.onanimationend = () => c.remove();
      el.append(c);
    }
  const b = el.querySelector(".btn");
  b.focus({ preventScroll: true });
  await new Promise((r) => (b.onclick = r));
  sound("tap");
  hide("lesson");
}

/** De retour sur la carte : le panneau passe au vert, puis le taxi roule jusqu'au suivant. */
async function finish(i, won) {
  const isNew = i === S.stars.length;
  S.stars[i] = Math.max(S.stars[i] || 0, won);
  save();
  $("count").textContent = S.stars.reduce((a, b) => a + b, 0);
  const o = signs[i];
  globe.redraw(o.tex, signCanvas(o.kind, "done", i + 1, S.stars[i]));
  o.pop = performance.now();
  o.y = 0;
  if (!isNew) return;
  taxi.busy = true;
  sound("correct", 0.5);
  if (lightsAt[i]) Object.assign(lightsAt[i], { tex: tx["feu-vert"], w: 34 });
  await wait(calm ? 0 : 520);
  const n = i + 1;
  if (n < N && D.steps[n].u !== D.steps[i].u) banner(L(D.units[D.steps[n].u]), 3200);
  await drive(stopAt(n));
  if (n < N) {
    globe.redraw(signs[n].tex, signCanvas(signs[n].kind, "current", n + 1, 0));
    signs[n].pop = performance.now();
    sound("tap", 0.5);
    if (n === 1) banner(t().drag, 3600);
  } else {
    sound("summit");
    banner(t().end, 6000);
  }
}

// ───────────── première visite ─────────────
async function welcome() {
  await story("driss");
  // on montre toute la ville : la boule tourne, puis revient au taxi
  if (!calm) {
    let pos = Math.min(sAt(N - 1), taxi.s + 2300);
    const from = pos;
    globe.follow(() => pos, true);
    taxi.busy = true;
    await wait(350);
    await tween(3600, (k) => (pos = lerp(from, camOnTaxi(), inOut(k))));
    taxi.busy = false;
  }
  globe.follow(camOnTaxi);
  if (S.stars.length) return;
  guide = "tap";
  $("hand").hidden = false;
  $("coach").hidden = false;
  $("coachText").textContent = t().tap;
}
function endGuide() {
  guide = null;
  $("hand").hidden = true;
  $("coach").hidden = true;
}

function openMenu() {
  sound("tap");
  const btn = (group, value, label, on) => `<button type="button" data-${group}="${value}" aria-pressed="${on}">${label}</button>`;
  const el = show("sheet", `<div class="card"><h2>${t().menu}</h2><div class="opt">
    <h3>${t().lang}</h3><div>${btn("lang", "fr", "Français", S.lang === "fr")}${btn("lang", "ar", "العربية", S.lang === "ar")}</div>
    <h3>${t().light}</h3><div>${Object.entries(t().lights).map(([k, v]) => btn("light", k, v, S.light === k)).join("")}</div>
    <h3>${t().sound}</h3><div>${btn("sound", 1, t().on, S.sound)}${btn("sound", "", t().off, !S.sound)}</div>
    <div style="margin-top:8px"><button type="button" data-do="intro">${t().intro}</button><button type="button" data-do="reset">${t().reset}</button></div></div>
    <button class="btn" data-do="close" type="button">${t().close}</button></div>`);
  el.onclick = (e) => {
    const b = e.target.closest("button");
    if (e.target === el || b?.dataset.do === "close") return hide("sheet");
    if (!b) return;
    if (b.dataset.lang) {
      S.lang = b.dataset.lang;
      paintTexts();
      buildWorld();
      if (guide) $("coachText").textContent = t().tap;
    }
    if (b.dataset.light) {
      S.light = b.dataset.light;
      applyLight();
    }
    if (b.dataset.sound !== undefined) S.sound = !!b.dataset.sound;
    save();
    hide("sheet");
    if (b.dataset.do === "intro") {
      endGuide();
      return welcome();
    }
    if (b.dataset.do === "reset") {
      S.stars = [];
      S.seen = {};
      save();
      endGuide();
      taxi.s = stopAt(0);
      paintTexts();
      buildWorld();
      return welcome();
    }
    openMenu();
  };
}

function bind() {
  const stage = $("globe");
  let press = null;
  stage.addEventListener("pointerdown", (e) => (press = [e.clientX, e.clientY]));
  stage.addEventListener("click", (e) => {
    if (!press || Math.hypot(e.clientX - press[0], e.clientY - press[1]) > 9 || taxi.busy) return;
    // le taxi klaxonne quand on le touche
    const c = globe.project(taxi.x, taxi.s, 32);
    let best = null;
    let dist = 46;
    for (const o of signs) {
      const p = globe.project(o.x, o.s, 62);
      if (p.a > 1.05) continue;
      const d = Math.hypot(p.x - e.clientX, p.y - e.clientY);
      if (d < dist) {
        dist = d;
        best = o;
      }
    }
    if (Math.hypot(c.x - e.clientX, c.y - e.clientY) < Math.min(34, dist)) {
      taxi.jump = performance.now();
      return sound("horn", 0.5);
    }
    if (best && (guide !== "tap" || best.i === S.stars.length)) openStep(best.i);
  });
  $("cta").onclick = () => {
    if (ctaMode === "play") return openStep(S.stars.length);
    sound("tap");
    if (ctaMode === "back") globe.follow(camOnTaxi);
    else globe.lookAt(sAt(0));
  };
  $("menuBtn").onclick = openMenu;
  addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !$("sheet").hidden) hide("sheet");
    if (modal) return;
    if (e.key === "ArrowUp") globe.nudge(120);
    if (e.key === "ArrowDown") globe.nudge(-120);
  });
}

/** Sans WebGL : la même progression, en liste simple. */
function plainList() {
  const box = document.createElement("div");
  box.className = "list";
  D.steps.forEach((step, i) => {
    const b = document.createElement("button");
    b.className = "btn plain";
    b.textContent = `${t().step(i + 1)} : ${L(D.units[step.u])}`;
    b.onclick = () => play(i);
    box.append(b);
  });
  $("stage").append(box);
}

async function boot() {
  performance.mark("debut");
  let done = 0;
  const total = DECO.length + 1;
  const tick = () => ($("bootBar").style.width = `${(++done / total) * 100}%`);
  const load = (name) => new Promise((res, rej) => {
    const im = new Image();
    im.onload = () => { img[name] = im; tick(); res(); };
    im.onerror = () => rej(new Error(name));
    im.src = `assets/deco/${name}.webp`;
  });
  [D] = await Promise.all([fetch("steps.json").then((r) => r.json()).then((d) => (tick(), d)), ...DECO.map(load)]);
  await Promise.race([document.fonts.load("900 40px Nunito").then(() => document.fonts.load("900 40px Cairo", "طنجة")), wait(1500)]).catch(() => {});
  N = D.steps.length;
  S.stars.length = Math.min(S.stars.length, N);
  paintTexts();
  document.documentElement.style.setProperty("--hz", horizon(innerWidth, innerHeight) * 100);
  addEventListener("resize", () => document.documentElement.style.setProperty("--hz", horizon(innerWidth, innerHeight) * 100));

  globe = createGlobe($("globe"), {
    ends: [-560, sAt(N) + 1900],
    range: [sAt(0) - 20, sAt(N) + 190],
    horizon,
    place: { sand: [0.953, 0.851, 0.655], sand2: [0.984, 0.914, 0.761], grass: [0.71, 0.76, 0.42] },
    paused: () => document.hidden || !$("lesson").hidden || !$("story").hidden,
    busy: () => taxi.busy || tweens.size > 0,
    onFrame: frame,
  });
  if (!globe) {
    $("boot").classList.add("gone");
    return plainList();
  }
  for (const n of DECO) tx[n] = globe.texture(img[n]);
  Object.assign(tx, {
    shadow: globe.texture(shadowCanvas()), halo: globe.texture(glowCanvas("rgba(255,236,170,.95)", "rgba(255,190,90,.35)")),
    pool: globe.texture(glowCanvas("rgba(255,196,96,.5)", "rgba(255,170,70,.24)")), beam: globe.texture(beamCanvas()), cross: globe.texture(crossCanvas()), bay: globe.texture(bayCanvas()),
    pole: globe.texture(canvas(8, 8, (g) => { g.fillStyle = "#2a3440"; g.fillRect(0, 0, 8, 8); })),
  });
  globe.setGround(groundCanvas());
  taxi.s = stopAt(S.stars.length);
  taxi.tex = tx["taxi-face"];
  buildWorld();
  bind();
  applyLight(true);
  globe.follow(camOnTaxi, true);
  globe.start();
  setInterval(() => S.light === "auto" && $("stage").dataset.light !== lightName() && applyLight(), 60000);
  window.__carte = { globe, S, taxi, signs: () => signs, sAt, tx }; // pour les essais
  performance.mark("pret");
  await wait(120);
  $("boot").classList.add("gone");
  if (!S.seen.driss) welcome();
}
boot();
