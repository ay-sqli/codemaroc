/** Dessins faits en code pour la carte : panneaux d'étape, panneaux de ville, ombres, lumières, sol. */

import type { Lang } from "@/lib/i18n";

/** Forme du panneau : rond pour les panneaux à reconnaître, carré bleu pour les règles, losange jaune pour le défi. */
export type SignKind = "sign" | "rule" | "challenge" | "summit";
export type SignState = "locked" | "current" | "done" | "review";

const INK = "#1d2733";

function make(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!);
  return c;
}

/** Police de l'app (next/font lui donne un nom généré : on le lit dans la feuille de styles). */
export function fontOf(lang: Lang) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(lang === "ar" ? "--font-arabic" : "--font-nunito").trim();
  return `${v || "system-ui"}, system-ui, sans-serif`;
}
export async function loadFonts(lang: Lang) {
  await Promise.race([
    Promise.all([document.fonts.load(`900 40px ${fontOf("fr")}`), document.fonts.load(`800 40px ${fontOf(lang)}`, lang === "ar" ? "طنجة" : "Tanger")]),
    new Promise((r) => setTimeout(r, 1500)),
  ]).catch(() => {});
}

export const STAR_PATH = "M12 2l3 6.6 7.2.8-5.4 4.9 1.5 7.1L12 17.8 5.7 21.4l1.5-7.1L1.8 9.4 9 8.6z";
const TROPHY = [
  "M10 14.66v1.626a2 2 0 0 1-.976 1.696A5 5 0 0 0 7 21.978",
  "M14 14.66v1.626a2 2 0 0 0 .976 1.696A5 5 0 0 1 17 21.978",
  "M18 9h1.5a1 1 0 0 0 0-5H18",
  "M4 22h16",
  "M6 9a6 6 0 0 0 12 0V3a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1z",
  "M6 9H4.5a1 1 0 0 1 0-5H6",
];
const REDO = ["M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8", "M3 3v5h5"];

function strokeIcon(g: CanvasRenderingContext2D, paths: string[], cx: number, cy: number, size: number, color: string, width: number) {
  g.save();
  g.translate(cx - size / 2, cy - size / 2);
  g.scale(size / 24, size / 24);
  g.strokeStyle = color;
  g.lineWidth = width;
  g.lineCap = "round";
  g.lineJoin = "round";
  for (const p of paths) g.stroke(new Path2D(p));
  g.restore();
}

/** Une étape = un panneau de signalisation sur son poteau. `n` = numéro de l'étape dans l'unité. */
export function drawSign(kind: SignKind, state: SignState, n: number, stars: number) {
  return make(200, 300, (g) => {
    const cx = 100;
    const cy = 132;
    const off = state === "locked";
    const passed = state === "done" || state === "review";
    g.lineJoin = "round";
    // poteau et socle
    g.fillStyle = INK;
    g.fillRect(cx - 10, cy + 60, 20, 98);
    g.fillStyle = off ? "#9aa4ae" : "#b9c3cc";
    g.fillRect(cx - 6, cy + 60, 12, 96);
    g.beginPath();
    g.ellipse(cx, 287, 30, 10, 0, 0, 7);
    g.fillStyle = INK;
    g.fill();
    const face = (r: number) => {
      g.beginPath();
      if (kind === "rule") g.roundRect(cx - r * 0.93, cy - r * 0.93, r * 1.86, r * 1.86, r * 0.24);
      else if (kind === "challenge") {
        g.save();
        g.translate(cx, cy);
        g.rotate(Math.PI / 4);
        g.roundRect(-r * 0.86, -r * 0.86, r * 1.72, r * 1.72, r * 0.16);
        g.restore();
      } else g.arc(cx, cy, r, 0, 7);
    };
    const paint = (r: number, c: string) => {
      face(r);
      g.fillStyle = c;
      g.fill();
    };
    paint(82, INK);
    if (off) {
      paint(77, "#f1efe9");
      paint(70, kind === "rule" ? "#8b9aa8" : kind === "challenge" ? "#b9b09a" : "#a9a39b");
      if (kind !== "rule") paint(kind === "challenge" ? 60 : 53, "#e9e6df");
    } else if (passed) {
      paint(77, "#ffffff");
      paint(70, state === "review" ? "#d9731a" : "#178a4c");
    } else {
      paint(77, "#ffffff");
      paint(71, kind === "rule" ? "#1c62b7" : kind === "challenge" ? "#f7b91c" : "#d92b2b");
      if (kind === "sign") paint(52, "#ffffff");
    }
    if (state === "review") strokeIcon(g, REDO, cx, cy + 3, 74, "#ffffff", 3.6);
    else if (state === "done") {
      g.strokeStyle = "#fff";
      g.lineWidth = 17;
      g.lineCap = "round";
      g.beginPath();
      g.moveTo(cx - 32, cy + 3);
      g.lineTo(cx - 9, cy + 27);
      g.lineTo(cx + 34, cy - 23);
      g.stroke();
    } else if (kind === "challenge") strokeIcon(g, TROPHY, cx, cy + 1, 68, off ? "#77716a" : INK, 2.6);
    else {
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.font = `900 ${n > 9 ? 66 : 76}px ${fontOf("fr")}`;
      g.fillStyle = off ? (kind === "rule" ? "#f1efe9" : "#77716a") : kind === "rule" ? "#fff" : INK;
      g.fillText(String(n), cx, cy + 5);
    }
    if (passed) {
      const star = new Path2D(STAR_PATH);
      for (let i = 0; i < 3; i++) {
        const mid = i === 1;
        const k = mid ? 2.5 : 2.1;
        g.save();
        g.translate(cx + (i - 1) * 56 - 12 * k, (mid ? 28 : 44) - 12 * k);
        g.scale(k, k);
        g.lineWidth = 2.6;
        g.strokeStyle = INK;
        g.stroke(star);
        g.fillStyle = i < stars ? "#ffc928" : "#7f8b96";
        g.fill(star);
        g.restore();
      }
    }
  });
}

/** Grand panneau de direction : nom d'une ville (vert) ou d'une unité (bleu). */
export function drawBoard(title: string, small: string | null, color: string, lang: Lang) {
  return make(512, 300, (g) => {
    const w = 512;
    g.fillStyle = INK;
    g.fillRect(96, 180, 24, 116);
    g.fillRect(392, 180, 24, 116);
    g.fillStyle = "#b9c3cc";
    g.fillRect(101, 180, 14, 112);
    g.fillRect(397, 180, 14, 112);
    const box = (m: number, r: number, c: string) => {
      g.beginPath();
      g.roundRect(m, m, w - 2 * m, 200 - 2 * m, r);
      g.fillStyle = c;
      g.fill();
    };
    box(3, 26, INK);
    box(9, 21, "#ffffff");
    box(18, 14, color);
    g.fillStyle = "#fff";
    g.textAlign = "center";
    g.textBaseline = "middle";
    if (lang === "ar") g.direction = "rtl";
    const font = fontOf(lang);
    const words = title.split(" ");
    let size = 62;
    let lines = [title];
    for (; size > 26; size -= 3) {
      g.font = `900 ${size}px ${font}`;
      lines = [""];
      for (const word of words) {
        const last = lines[lines.length - 1];
        const next = `${last} ${word}`.trim();
        if (g.measureText(next).width > 440 && last) lines.push(word);
        else lines[lines.length - 1] = next;
      }
      if (lines.length <= (small ? 1 : 2) && lines.every((l) => g.measureText(l).width <= 440)) break;
    }
    const y = small ? 118 : 104;
    lines.forEach((l, i) => g.fillText(l, w / 2, y + (i - (lines.length - 1) / 2) * size * 1.08));
    if (small) {
      g.font = `800 32px ${font}`;
      g.fillText(small, w / 2, 56);
    }
  });
}

const radial = (stops: [number, string][], r0: number, r1: number) =>
  make(128, 128, (g) => {
    const r = g.createRadialGradient(64, 64, r0, 64, 64, r1);
    for (const [k, c] of stops) r.addColorStop(k, c);
    g.fillStyle = r;
    g.fillRect(0, 0, 128, 128);
  });
export const drawShadow = () => radial([[0, "rgba(60,38,14,.42)"], [0.7, "rgba(60,38,14,.26)"], [1, "rgba(60,38,14,0)"]], 20, 62);
export const drawHalo = () => radial([[0, "rgba(255,236,170,.95)"], [0.35, "rgba(255,190,90,.35)"], [1, "rgba(0,0,0,0)"]], 2, 63);
export const drawPool = () => radial([[0, "rgba(255,196,96,.5)"], [0.35, "rgba(255,170,70,.24)"], [1, "rgba(0,0,0,0)"]], 2, 63);

/** Phares du taxi sur la route, la nuit. */
export const drawBeam = () =>
  make(128, 256, (g) => {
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
export const drawCrossing = () =>
  make(512, 256, (g) => {
    g.fillStyle = "#f7f5ef";
    for (let x = 14; x < 500; x += 54) g.fillRect(x, 8, 30, 160);
    g.fillRect(262, 212, 240, 26);
  });

/** Cercle lumineux sous le taxi à l'étape en cours. */
export const drawBay = () =>
  make(256, 256, (g) => {
    g.beginPath();
    g.ellipse(128, 128, 112, 112, 0, 0, 7);
    g.fillStyle = "rgba(255,212,71,.34)";
    g.fill();
    g.lineWidth = 14;
    g.strokeStyle = "rgba(255,222,110,.95)";
    g.stroke();
  });

export const drawPole = () =>
  make(8, 8, (g) => {
    g.fillStyle = "#2a3440";
    g.fillRect(0, 0, 8, 8);
  });

/** Touffes d'herbe et cailloux répétés sur tout le sol. */
export const drawGround = () =>
  make(512, 512, (g) => {
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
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
