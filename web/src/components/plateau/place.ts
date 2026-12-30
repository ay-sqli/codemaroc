/**
 * Le vrai lieu de l'examen : l'esplanade de l'avenue Ben Badis, à El Jadida (« حلبة تعليم سياقة السيارات »).
 * Positions relevées en mètres sur la vue satellite, aspect d'après la vidéo du lieu ; tout est redessiné par le code.
 *
 * Repère du lieu = repère du plan de l'examen : x s'éloigne de l'avenue (nord-est), y la longe (nord-ouest),
 * l'origine est au coin de la petite rue (8 m de large, entre deux terrains vagues) où se fait le créneau.
 * Le schéma du candidat (plan.ts) n'est pas touché : ici, seulement ce qui l'entoure.
 */
import * as THREE from "three";
import { canvasTexture, inside, rng } from "./draw";
import type { Plan, Pt } from "./plan";

export const KERB_H = 0.14;
/** Le terrain d'entraînement est posé plus bas sur la même esplanade, vers « La piste ». */
const SHIFT = { examen: 0, entrainement: -55 };
/** Soleil de l'après-midi, comme sur la vidéo : décalage de l'ombre par mètre de hauteur (plan). */
const SUN = [13 / 24, 10 / 24];

/* ---------- images ---------- */
const gravel = () =>
  canvasTexture(1024, 1024, (c) => {
    const r = rng(7), S = 1024;
    c.fillStyle = "#aea296";
    c.fillRect(0, 0, S, S);
    for (let i = 0; i < 34; i++) {
      const x = r() * S, y = r() * S, s = 90 + r() * 200, dark = r() > 0.5;
      for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) {
        const g = c.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, s);
        g.addColorStop(0, dark ? "rgba(132,120,108,.045)" : "rgba(216,204,190,.07)");
        g.addColorStop(1, "rgba(174,162,150,0)");
        c.fillStyle = g;
        c.fillRect(0, 0, S, S);
      }
    }
    for (let i = 0; i < 26000; i++) {
      const v = r();
      c.fillStyle = v > 0.55 ? `rgba(226,219,205,${0.15 + r() * 0.35})` : `rgba(84,77,68,${0.1 + r() * 0.28})`;
      const s = 0.8 + r() * 2;
      c.fillRect(r() * S, r() * S, s, s);
    }
    // Cailloux : une ombre, une pierre, un reflet.
    for (let i = 0; i < 7600; i++) {
      const x = r() * S, y = r() * S, s = 0.9 + r() ** 4 * 3.4, a = r() * 3, v = 126 + r() * 74;
      c.fillStyle = "rgba(66,58,51,.34)";
      c.beginPath();
      c.ellipse(x + s * 0.45, y - s * 0.4, s, s * 0.75, a, 0, 7);
      c.fill();
      c.fillStyle = `rgb(${v},${v - 9},${v - 18})`;
      c.beginPath();
      c.ellipse(x, y, s, s * 0.72, a, 0, 7);
      c.fill();
    }
  }, true);
/** Goudron usé de la petite rue : grains, poussière et reprises. */
const tarmac = () =>
  canvasTexture(512, 512, (c) => {
    const r = rng(17);
    c.fillStyle = "#77757a";
    c.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 15000; i++) {
      const v = r(), s = 0.8 + r() * 1.6;
      c.fillStyle = v > 0.6 ? `rgba(176,168,158,${r() * 0.3})` : `rgba(44,43,46,${r() * 0.34})`;
      c.fillRect(r() * 512, r() * 512, s, s);
    }
  }, true);
const soil = () =>
  canvasTexture(512, 512, (c) => {
    const r = rng(5);
    c.fillStyle = "#b3a28f";
    c.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 15000; i++) {
      const v = r();
      c.fillStyle = v > 0.5 ? `rgba(212,197,176,${r() * 0.4})` : `rgba(106,90,74,${r() * 0.32})`;
      const s = 1 + r() * 2.4;
      c.fillRect(r() * 512, r() * 512, s, s);
    }
  }, true);
const straw = () =>
  canvasTexture(512, 512, (c) => {
    const r = rng(9), tones = ["#8f7f69", "#a8967c", "#7a6b58", "#bba88a", "#75705a", "#8d8268"];
    c.fillStyle = "#918170";
    c.fillRect(0, 0, 512, 512);
    c.lineWidth = 1.3;
    for (let i = 0; i < 12000; i++) {
      const x = r() * 512, y = r() * 512, a = r() * 6.3, l = 4 + r() * 11;
      c.strokeStyle = tones[Math.floor(r() * tones.length)];
      c.globalAlpha = 0.35 + r() * 0.5;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
      c.stroke();
    }
    c.globalAlpha = 1;
  }, true);
/** Feuillage découpé : une image pleine pour la couleur, une autre pour le contour (sans liseré sombre au loin). */
const cutout = (base: string, draw: (c: CanvasRenderingContext2D, tone: (i: number) => string, r: () => number) => void, tones: string[]) => {
  const one = (mask: boolean) =>
    canvasTexture(256, 256, (c) => {
      c.fillStyle = mask ? "#000" : base;
      c.fillRect(0, 0, 256, 256);
      draw(c, (i) => (mask ? "#fff" : tones[i % tones.length]), rng(6));
    });
  const m = new THREE.MeshLambertMaterial({ map: one(false), alphaMap: one(true), alphaTest: 0.35 });
  m.alphaToCoverage = true;
  return m;
};
/** Touffe d'herbe sèche. */
const tuft = () =>
  cutout("#a3937a", (c, tone, r) => {
    c.lineCap = "round";
    for (let i = 0; i < 120; i++) {
      const x = 50 + r() * 156, lean = (x - 128) * 0.7 + (r() - 0.5) * 60, h = 70 + r() * 175;
      c.strokeStyle = tone(i);
      c.lineWidth = 3 + r() * 3.5;
      c.beginPath();
      c.moveTo(x, 262);
      c.quadraticCurveTo(x + lean * 0.2, 256 - h * 0.6, x + lean, 256 - h);
      c.stroke();
    }
  }, ["#a8977b", "#bdab8b", "#8f8069", "#94906d", "#b19e80"]);
/** Palme en éventail du palmier de l'avenue : le pied est en bas. */
const fan = () =>
  cutout("#5c7c3f", (c, tone, r) => {
    c.strokeStyle = tone(1);
    c.lineWidth = 9;
    c.beginPath();
    c.moveTo(128, 256);
    c.lineTo(128, 140);
    c.stroke();
    for (let i = 0; i < 21; i++) {
      const a = Math.PI * (1.2 - (i / 20) * 1.4), l = 108 + r() * 18, q = 0.12;
      c.fillStyle = tone(i);
      c.beginPath();
      c.moveTo(128, 146);
      c.lineTo(128 + Math.cos(a - q) * l * 0.66, 146 - Math.sin(a - q) * l * 0.66);
      c.lineTo(128 + Math.cos(a) * l, 146 - Math.sin(a) * l);
      c.lineTo(128 + Math.cos(a + q) * l * 0.66, 146 - Math.sin(a + q) * l * 0.66);
      c.fill();
    }
  }, ["#55773a", "#6b8f48", "#48682f", "#7b9b52", "#5f8240"]);

/** Feuille visible des deux côtés avec la même lumière : l'envers garde la normale de l'endroit. */
function twoSided(g: THREE.BufferGeometry) {
  const i = Array.from(g.index!.array);
  g.setIndex([...i, ...[...i].reverse()]);
  return g;
}

/** Une seule image pour les façades et les panneaux des camions-écoles : 8 façades de 10 × 10 m, une bande de pictogrammes, du blanc. */
const CELLS = 8, WHITE: [number, number, number, number] = [0.94, 0.06, 0.96, 0.08];
const atlas = () =>
  canvasTexture(1024, 1024, (c) => {
    const r = rng(31), M = 25.6;
    c.fillStyle = "#fff";
    c.fillRect(0, 0, 1024, 1024);
    const walls = ["#efe8da", "#f6f3ec", "#e6d8c0", "#f1ece2", "#d9b596", "#ebe2d2", "#f4efe6", "#e2cfb4"];
    const shops = ["#7a2f22", "#2d5a4a", "#c9a24a", "#35506e", "#8c3b2c", "#4d4a46", "#b56a36", "#2f6a72"];
    for (let i = 0; i < CELLS; i++) {
      const X = (i % 4) * 256, Y = Math.floor(i / 4) * 256;
      c.save();
      c.translate(X, Y);
      c.beginPath();
      c.rect(0, 0, 256, 256);
      c.clip();
      c.fillStyle = walls[i];
      c.fillRect(0, 0, 256, 256);
      const glass = (x: number, y: number, w: number, h: number) => {
        c.fillStyle = "rgba(255,255,255,.75)";
        c.fillRect(x - 3, y - 3, w + 6, h + 6);
        const g = c.createLinearGradient(0, y, 0, y + h);
        g.addColorStop(0, "#26323a");
        g.addColorStop(1, "#51636c");
        c.fillStyle = g;
        c.fillRect(x, y, w, h);
        c.fillStyle = "rgba(235,235,230,.8)";
        c.fillRect(x + w / 2 - 1, y, 2, h);
        if (r() > 0.6) { c.fillStyle = "rgba(226,220,206,.95)"; c.fillRect(x, y, w, h * (0.3 + r() * 0.5)); }
        c.fillStyle = "rgba(60,50,40,.35)";
        c.fillRect(x - 3, y + h + 3, w + 6, 3);
      };
      // Deux étages : fenêtres, ou loggia sombre avec garde-corps.
      for (let f = 0; f < 2; f++) {
        const y = 256 - (3.4 + 3.2 * (f + 1)) * M + 14;
        for (let k = 0; k < 3; k++) {
          const x = 18 + k * 80;
          if ((i + k + f) % 3 === 1) {
            c.fillStyle = "#4a443d";
            c.fillRect(x - 6, y - 2, 72, 66);
            glass(x + 6, y + 10, 46, 52);
            c.fillStyle = i % 2 ? "rgba(245,242,235,.95)" : "rgba(60,64,68,.9)";
            for (let b = 0; b < 12; b++) c.fillRect(x - 6 + b * 6.4, y + 38, 2, 26);
            c.fillRect(x - 8, y + 36, 76, 4);
          } else glass(x + 6, y + 8, 38, 40);
        }
        c.fillStyle = "rgba(90,74,58,.28)";
        c.fillRect(0, y + 66, 256, 4);
      }
      // Rez-de-chaussée : commerces ou portes de garage.
      const y = 256 - 3.4 * M;
      for (let k = 0; k < 2; k++) {
        const x = 8 + k * 124, shop = (i + k) % 3 !== 2;
        c.fillStyle = shop ? "#2f3437" : ["#8d6b4a", "#9aa0a3", "#6e5138"][(i + k) % 3];
        c.fillRect(x, y + 26, 114, 61);
        if (shop) {
          c.fillStyle = "rgba(180,196,200,.35)";
          c.fillRect(x + 6, y + 32, 46, 48);
          c.fillStyle = shops[(i * 2 + k) % 8];
          c.fillRect(x - 2, y + 6, 118, 19);
          c.fillStyle = "rgba(255,255,255,.75)";
          for (let q = 0; q < 6; q++) c.fillRect(x + 22 + q * 12, y + 12, 8, 7);
        } else for (let q = 0; q < 7; q++) { c.fillStyle = "rgba(0,0,0,.16)"; c.fillRect(x, y + 32 + q * 8, 114, 1.5); }
      }
      // Coulures et salissures légères.
      for (let k = 0; k < 9; k++) {
        c.fillStyle = `rgba(110,90,66,${0.03 + r() * 0.06})`;
        c.fillRect(r() * 256, r() * 160, 3 + r() * 12, 40 + r() * 90);
      }
      c.restore();
    }
    // Bande des camions-écoles : pictogrammes de panneaux sur fond blanc.
    c.fillStyle = "#f7f7f4";
    c.fillRect(0, 512, 1024, 96);
    for (let i = 0; i < 9; i++) {
      const x = 64 + i * 112, y = 560;
      if (i % 3 === 0) {
        c.fillStyle = "#c8102e";
        c.beginPath(); c.moveTo(x, y - 36); c.lineTo(x + 40, y + 32); c.lineTo(x - 40, y + 32); c.fill();
        c.fillStyle = "#fff";
        c.beginPath(); c.moveTo(x, y - 18); c.lineTo(x + 25, y + 24); c.lineTo(x - 25, y + 24); c.fill();
        c.fillStyle = "#1a1a1a";
        c.fillRect(x - 3, y - 4, 6, 18);
        c.fillRect(x - 3, y + 17, 6, 5);
      } else if (i % 3 === 1) {
        c.strokeStyle = "#c8102e"; c.lineWidth = 9;
        c.beginPath(); c.arc(x, y, 31, 0, 7); c.stroke();
        c.fillStyle = "#1a1a1a"; c.fillRect(x - 15, y - 5, 30, 10);
      } else {
        c.fillStyle = "#1c4f9c";
        c.beginPath(); c.arc(x, y, 36, 0, 7); c.fill();
        c.fillStyle = "#fff"; c.fillRect(x - 4, y - 14, 8, 36);
        c.beginPath(); c.moveTo(x, y - 26); c.lineTo(x + 15, y - 7); c.lineTo(x - 15, y - 7); c.fill();
      }
    }
  });
/** Cadre d'une façade dans l'image : largeur entière, de `from` à `h` mètres au-dessus du sol. */
const cell = (i: number, h: number, from = 0): [number, number, number, number] => {
  const u = (i % 4) * 0.25, v = 1 - (Math.floor((i % CELLS) / 4) + 1) * 0.25;
  return [u + 0.002, v + Math.max(0.002, (from / 10) * 0.25), u + 0.248, v + Math.min(0.248, (h / 10) * 0.25)];
};
const SIGNS: [number, number, number, number] = [0.004, 1 - 607 / 1024, 0.996, 1 - 513 / 1024];

/* ---------- assemblage ---------- */
type V3 = [u: number, v: number, h: number];
/** Empile des faces colorées dans un seul objet : tout le décor fixe tient en un ordre de dessin. */
class Build {
  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];
  private uv: number[] = [];
  private o = { x: 0, y: 0, c: 1, s: 0 };
  private k = new THREE.Color();
  /** Place le repère local : u devant, v à gauche. */
  at(x: number, y: number, a = 0) { this.o = { x, y, c: Math.cos(a), s: Math.sin(a) }; return this; }
  /** Face à quatre coins, tournée vers `out`. L'image va du coin 0 (bas gauche) au coin 2 (haut droite). */
  quad(p: [V3, V3, V3, V3], out: V3, color: string, uv = WHITE) {
    const { x, y, c, s } = this.o;
    const w = p.map(([u, v, h]) => new THREE.Vector3(x + u * c - v * s, h, -(y + u * s + v * c)));
    const o = new THREE.Vector3(out[0] * c - out[1] * s, out[2], -(out[0] * s + out[1] * c));
    const n = new THREE.Vector3().subVectors(w[1], w[0]).cross(new THREE.Vector3().subVectors(w[2], w[0]));
    if (n.lengthSq() < 1e-12) n.subVectors(w[2], w[0]).cross(new THREE.Vector3().subVectors(w[3], w[0]));
    const flip = n.dot(o) < 0, t = [[uv[0], uv[1]], [uv[2], uv[1]], [uv[2], uv[3]], [uv[0], uv[3]]];
    n.normalize().multiplyScalar(flip ? -1 : 1);
    this.k.set(color);
    for (const i of flip ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) {
      this.pos.push(w[i].x, w[i].y, w[i].z);
      this.nor.push(n.x, n.y, n.z);
      this.col.push(this.k.r, this.k.g, this.k.b);
      this.uv.push(t[i][0], t[i][1]);
    }
    return this;
  }
  /** Boîte sans dessous ; `t` resserre le dessus : arrière, avant, côtés. */
  box(u0: number, u1: number, v0: number, v1: number, h0: number, h1: number, color: string, t: [number, number, number] = [0, 0, 0]) {
    const a = u0 + t[0], b = u1 - t[1], c = v0 + t[2], d = v1 - t[2];
    this.quad([[u1, v0, h0], [u1, v1, h0], [b, d, h1], [b, c, h1]], [1, 0, 0], color);
    this.quad([[u0, v0, h0], [u0, v1, h0], [a, d, h1], [a, c, h1]], [-1, 0, 0], color);
    this.quad([[u0, v1, h0], [u1, v1, h0], [b, d, h1], [a, d, h1]], [0, 1, 0], color);
    this.quad([[u0, v0, h0], [u1, v0, h0], [b, c, h1], [a, c, h1]], [0, -1, 0], color);
    return this.quad([[a, c, h1], [b, c, h1], [b, d, h1], [a, d, h1]], [0, 0, 1], color);
  }
  flat(x0: number, x1: number, y0: number, y1: number, h: number, color: string) { return this.quad([[x0, y0, h], [x1, y0, h], [x1, y1, h], [x0, y1, h]], [0, 0, 1], color); }
  /** Roue : bande de roulement et flanc extérieur. */
  wheel(u: number, v: number, r: number, side: 1 | -1, n = 10, w = 0.28, far = false) {
    const p = (i: number, k: number): [number, number] => [u + Math.cos((i / n) * 2 * Math.PI) * r * k, r + Math.sin((i / n) * 2 * Math.PI) * r * k], e = v + side * w * 0.5;
    for (let i = 0; i < n; i++) {
      const [a, b] = p(i, 1), [c, d] = p(i + 1, 1), m = ((i + 0.5) / n) * 2 * Math.PI, [q, s] = p(i, 0.52), [x, y] = p(i + 1, 0.52);
      if (!far) this.quad([[a, v - side * w * 0.5, b], [c, v - side * w * 0.5, d], [c, e, d], [a, e, b]], [Math.cos(m), 0, Math.sin(m)], "#1c1c1e");
      this.quad([[q, e, s], [x, e, y], [c, e, d], [a, e, b]], [0, side, 0], "#232326");
      this.quad([[u, e, r], [u, e, r], [x, e, y], [q, e, s]], [0, side, 0], "#9a9da0");
    }
    return this;
  }
  /** Mât vertical ou incliné, à six pans. */
  pole(a: V3, b: V3, r: number, color: string) {
    const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), e = Math.abs(d.z) > Math.abs(d.x) + Math.abs(d.y) ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
    const p = new THREE.Vector3().crossVectors(d, e).normalize(), q = new THREE.Vector3().crossVectors(d, p).normalize();
    const at = (i: number, end: V3): V3 => { const t = (i / 6) * 2 * Math.PI, c = Math.cos(t) * r, s = Math.sin(t) * r; return [end[0] + p.x * c + q.x * s, end[1] + p.y * c + q.y * s, end[2] + p.z * c + q.z * s]; };
    for (let i = 0; i < 6; i++) {
      const t = ((i + 0.5) / 6) * 2 * Math.PI, o: V3 = [p.x * Math.cos(t) + q.x * Math.sin(t), p.y * Math.cos(t) + q.y * Math.sin(t), p.z * Math.cos(t) + q.z * Math.sin(t)];
      this.quad([at(i, a), at(i + 1, a), at(i + 1, b), at(i, b)], o, color);
    }
    return this;
  }
  /** Volume tourné à huit pans, aplati de `k` : [rayon, hauteur] du bas vers le haut. */
  turn(rings: [number, number][], color: string, k = 1) {
    const p = (i: number, [r, h]: [number, number]): V3 => [Math.cos((i / 8) * 2 * Math.PI) * r * k, Math.sin((i / 8) * 2 * Math.PI) * r, h];
    for (let j = 1; j < rings.length; j++) for (let i = 0; i < 8; i++) {
      const m = ((i + 0.5) / 8) * 2 * Math.PI, a = rings[j - 1], b = rings[j], slope = (a[0] - b[0]) / Math.max(0.01, Math.abs(b[1] - a[1]));
      this.quad([p(i, a), p(i + 1, a), p(i + 1, b), p(i, b)], [Math.cos(m), Math.sin(m), slope], color);
    }
    return this;
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    return g;
  }
}
/** Camion-école : tracteur blanc et semi-remorque plateau à ridelles, comme sur la vidéo. Centré, 12,8 m. */
function truck(b: Build, bed: string, trim: string) {
  const W = 1.22;
  b.box(-6.4, 4.6, -0.5, 0.5, 0.72, 1.02, "#2b2c2f");
  b.box(-6.4, 3.3, -W, W, 1.02, 1.24, bed);
  for (const u of [-4.5, 1.5, 5.2]) b.box(u - (u < 0 ? 1 : 0.42), u + (u < 0 ? 1 : 0.42), -0.95, 0.95, 0.2, 0.74, "#17181a");
  for (const s of [1, -1] as const) {
    b.box(-6.4, 3.3, s > 0 ? W - 0.06 : -W, s > 0 ? W : -W + 0.06, 1.24, 1.84, bed);
    b.quad(s > 0 ? [[3.1, W + 0.012, 1.28], [-5.6, W + 0.012, 1.28], [-5.6, W + 0.012, 1.8], [3.1, W + 0.012, 1.8]] : [[-5.6, -W - 0.012, 1.28], [3.1, -W - 0.012, 1.28], [3.1, -W - 0.012, 1.8], [-5.6, -W - 0.012, 1.8]], [0, s, 0], "#ffffff", SIGNS);
    for (const u of [-5.1, -3.9, 1.5, 5.25]) b.wheel(u, s * 1.05, 0.5, s, 12, 0.32);
    b.box(-2.8, 0.4, s > 0 ? W - 0.08 : -W, s > 0 ? W : -W + 0.08, 0.5, 0.58, "#b9bcc0");
    // cabine : vitre latérale, bas de caisse, rétroviseur
    b.quad([[5.0, s * 1.243, 1.85], [6.02, s * 1.243, 1.85], [5.84, s * 1.243, 2.62], [5.0, s * 1.243, 2.62]], [0, s, 0], "#1d262c");
    b.quad([[4.3, s * 1.243, 0.98], [6.3, s * 1.243, 0.98], [6.3, s * 1.243, 1.2], [4.3, s * 1.243, 1.2]], [0, s, 0], trim);
    b.box(6.2, 6.42, s > 0 ? 1.3 : -1.52, s > 0 ? 1.52 : -1.3, 1.85, 2.5, "#26282b");
  }
  b.box(-6.42, -6.36, -W, W, 1.24, 1.84, bed);
  b.box(3.24, 3.32, -W, W, 1.24, 2.25, bed);
  b.box(4.2, 6.4, -1.24, 1.24, 0.55, 1.75, "#f3f4f4");
  b.box(4.2, 6.4, -1.24, 1.24, 1.75, 2.95, "#f3f4f4", [0, 0.26, 0.05]);
  b.box(4.2, 5.9, -1.12, 1.12, 2.95, 3.7, "#f8f8f8", [0.1, 1.05, 0.16]);
  b.quad([[6.41, -1.1, 1.8], [6.41, 1.1, 1.8], [6.22, 1.04, 2.72], [6.22, -1.04, 2.72]], [1, 0, 0.2], "#1b2329");
  b.box(6.4, 6.44, -0.86, 0.86, 0.95, 1.5, "#26282b");
  b.box(6.4, 6.5, -1.24, 1.24, 0.42, 0.88, "#dfe1e2");
  b.box(6.44, 6.46, -0.5, 0.5, 1.56, 1.68, "#1a3d7a");
  for (const s of [-1, 1]) b.box(6.4, 6.52, s * 0.98 - 0.2, s * 0.98 + 0.2, 0.6, 0.82, "#fdfbe8");
}
/** Autocar ou minibus de transport garé en épi. */
function bus(b: Build, L: number, color: string, stripe: string) {
  const l = L / 2, H = L > 7 ? 3.05 : 2.6;
  b.box(-l, l, -1.2, 1.2, 0.42, 1.45, color).box(-l * 0.75, l * 0.8, -0.9, 0.9, 0.16, 0.42, "#17181a");
  b.box(-l + 0.03, l - 0.03, -1.18, 1.18, 1.45, H - 0.45, "#232d33", [0, 0.12, 0.04]);
  b.box(-l, l - 0.15, -1.15, 1.15, H - 0.45, H, color, [0.05, 0.12, 0.1]);
  for (const s of [1, -1] as const) {
    b.quad([[-l, s * 1.205, 0.95], [l, s * 1.205, 0.95], [l, s * 1.205, 1.14], [-l, s * 1.205, 1.14]], [0, s, 0], stripe);
    for (const u of [-l * 0.55, l * 0.62]) b.wheel(u, s * 1.04, 0.46, s, 10);
    for (let k = 1; k < 5; k++) b.box(-l + (k * L) / 5 - 0.05, -l + (k * L) / 5 + 0.05, s > 0 ? 1.15 : -1.2, s > 0 ? 1.2 : -1.15, 1.45, H - 0.42, color);
  }
  for (const s of [-1, 1]) b.box(l, l + 0.02, s * 0.9 - 0.18, s * 0.9 + 0.18, 0.62, 0.82, "#fdfbe8");
}
/** Voiture ordinaire, blanche : chaque exemplaire reçoit sa couleur. */
function sedan() {
  const b = new Build();
  b.box(-2.05, 2.05, -0.86, 0.86, 0.28, 0.86, "#ffffff", [0.06, 0.12, 0.05]);
  b.box(-1.75, 0.95, -0.78, 0.78, 0.86, 1.4, "#1f272c", [0.5, 0.62, 0.12]);
  b.box(-1.28, 0.36, -0.67, 0.67, 1.4, 1.45, "#ffffff");
  for (const s of [1, -1] as const) for (const u of [-1.28, 1.28]) b.wheel(u, s * 0.78, 0.31, s, 8, 0.2, true);
  for (const s of [-1, 1]) {
    b.box(1.98, 2.03, s * 0.6 - 0.16, s * 0.6 + 0.16, 0.56, 0.7, "#fbfbf2");
    b.box(-2.04, -2.0, s * 0.62 - 0.14, s * 0.62 + 0.14, 0.6, 0.74, "#c01818");
  }
  return b.geometry();
}
/** Maison à toit plat : façades de l'image sur les côtés visibles, murs unis ailleurs, acrotère et édicule. */
function house(b: Build, x0: number, x1: number, y0: number, y1: number, h: number, faces: string, r: () => number, wall = "#e9e1d2", shops = false) {
  b.at(0, 0);
  b.box(x0, x1, y0, y1, 0, h, wall);
  const strip = (len: number, at: (t: number, h: number) => V3, out: V3) => {
    const n = Math.max(1, Math.round(len / 10)), H = Math.min(h, 9.9);
    for (let i = 0; i < n; i++) {
      const k = Math.floor(r() * CELLS);
      // Avec commerces, la façade entière ; sinon les étages d'habitation seulement, répétés jusqu'en haut.
      for (const [a, z, q, w] of shops ? [[0, H, 0, H]] : h > 7.5 ? [[0, 3.2, 3.4, 6.6], [3.2, H, 3.4, 9.9]] : [[0, h, 3.4, 9.9]])
        b.quad([at(i / n, a), at((i + 1) / n, a), at((i + 1) / n, z), at(i / n, z)], out, "#ffffff", cell(k, w, q));
    }
  };
  const e = 0.03, mix = (a: number, c: number, t: number) => a + (c - a) * t;
  if (faces.includes("E")) strip(y1 - y0, (t, q) => [x1 + e, mix(y0, y1, t), q], [1, 0, 0]);
  if (faces.includes("W")) strip(y1 - y0, (t, q) => [x0 - e, mix(y1, y0, t), q], [-1, 0, 0]);
  if (faces.includes("N")) strip(x1 - x0, (t, q) => [mix(x1, x0, t), y1 + e, q], [0, 1, 0]);
  if (faces.includes("S")) strip(x1 - x0, (t, q) => [mix(x0, x1, t), y0 - e, q], [0, -1, 0]);
  if (r() > 0.35) { const u = mix(x0 + 2, x1 - 5, r()), v = mix(y0 + 1, y1 - 4, r()); b.box(u, u + 3, v, v + 3, h, h + 2.3, r() > 0.6 ? "#c98a62" : wall); }
}

/* ---------- le lieu ---------- */
const PALMS = [40, 31.7, 23.7, 16.7, 8, -0.3, -7.5, -15.6, -23.7, -31, -39.5, -48, -55.5, -63, -71, -79, -87, -95, -103, -111];
/** Petite rue du créneau : goudron entre les deux trottoirs, qui déborde un peu sur l'esplanade pour qu'on voie l'entrée de loin. */
const STREET: Pt[] = [[44, -0.5], [1.2, -0.5], [0.2, -1.5], [-1.2, -2.1], [-2.6, -1.7], [-3.3, 0.4], [-3.1, 2.6], [-3.5, 4.8], [-3.2, 7.4], [-2.5, 9.6], [-1.1, 10.1], [0.2, 9.5], [1.2, 8.5], [44, 8.5]];
/** Terrains vagues de part et d'autre de la petite rue : [contour, prolonge un trottoir du plan]. */
const GRASS: Pt[][] = [
  [[3.4, -2.4], [9, -1.6], [42, -1.8], [42.2, -86], [27, -82], [18, -76], [7, -69], [3.6, -60], [5, -47], [2.8, -40], [3.8, -30], [3.2, -21], [4.1, -14], [3, -8]],
  [[5.5, 10.2], [20, 9.6], [37, 9.8], [35, 15], [38, 23], [28, 33], [20, 38], [9, 40], [4.2, 37], [3.6, 30.5], [6, 23], [3.8, 16]],
  [[52, -2], [52, -35], [110, -35], [110, -2]],
  [[52, -92], [110, -92], [110, -130], [52, -130]],
  [[6, 78], [40, 74], [40, 108], [4, 108], [-14, 98], [-10, 84]],
];
const TRACKS: [width: number, ...Pt[]][] = [
  [1.7, [9, -8], [14, -16], [25, -31.7], [31.7, -50], [36, -60], [42, -70]],
  [1.6, [42.5, -52], [31.7, -60], [21.7, -73], [16, -84]],
  [0.7, [17.5, -2], [13, -12], [8.3, -20], [3.3, -33]],
  [0.7, [15, -18.3], [28, -25], [42.5, -31]],
  [0.7, [38, -2], [30, -20], [23, -35], [16.7, -50]],
  [0.8, [2.8, -52.5], [16.7, -51], [42.5, -46.7]],
  [0.7, [3.6, 27.5], [14, 31], [27, 33.6]],
  [0.7, [14, 9.8], [21.7, 18], [36.5, 27]],
  [0.7, [28, 9.6], [31, 16], [38, 22]],
];

export class Place {
  readonly group = new THREE.Group();
  /** Terre des terrains vagues, qui couvre aussi les trottoirs du plan de l'examen derrière leur bande pavée. */
  readonly earth: THREE.MeshLambertMaterial;
  private cars!: THREE.InstancedMesh;
  private moving: { i: number; x: number; y: number; v: number }[] = [];

  constructor(plan: Plan) {
    const { group } = this, exam = plan.id === "examen", S = SHIFT[plan.id], r = rng(11);
    const add = (g: THREE.BufferGeometry, m: THREE.Material, o: { h?: number; shade?: boolean; order?: number } = {}) => {
      const k = new THREE.Mesh(g, m);
      k.position.y = o.h ?? 0;
      k.receiveShadow = !!o.shade;
      k.renderOrder = o.order ?? 0;
      group.add(k);
      return k;
    };
    group.position.z = S;
    this.earth = new THREE.MeshLambertMaterial({ map: soil() });
    /** Le schéma du candidat reste libre : aucun véhicule du décor à moins de 3 m de son terrain. */
    const b = plan.bounds, clear = (x: number, y: number, m = 3) => x > b.x0 - m && x < Math.max(b.x1, 1) + m && y - S > b.y0 - m && y - S < b.y1 + m;

    /* sol : poussière au loin, gravier clair de l'esplanade, goudron de la petite rue */
    const far = new THREE.PlaneGeometry(420, 420);
    far.rotateX(-Math.PI / 2);
    scaleUV(far, 7);
    add(far, this.earth, { h: -0.07 });
    const stone = new THREE.MeshLambertMaterial({ map: gravel(), vertexColors: true });
    {
      const [x0, x1, y0, y1] = [-31.5, 6, -128, 118];
      const w = x1 - x0, d = y1 - y0, g = new THREE.PlaneGeometry(w, d, Math.round(w / 3.2), Math.round(d / 3.2)), p = g.attributes.position, col: number[] = [];
      g.rotateX(-Math.PI / 2);
      g.translate((x0 + x1) / 2, 0, -(y0 + y1) / 2);
      for (let i = 0; i < p.count; i++) {
        // Traces de passage le long de l'avenue, poussière plus claire vers les terrains vagues.
        const x = p.getX(i), y = -p.getZ(i), t = Math.max(0, Math.min(1, (x + 6) / 10));
        const v = 0.93 + 0.07 * Math.sin(x * 0.55 + 1.3 * Math.sin(y * 0.045)) + (r() - 0.5) * 0.07;
        col.push(v * (1 + 0.05 * t), v * (1 + 0.01 * t), v * (1 - 0.05 * t));
      }
      g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
      scaleUV(g, 5);
      add(g, stone, { shade: true });
    }

    add(sheet(STREET, 3.5), new THREE.MeshLambertMaterial({ map: tarmac(), polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), { h: 0.002, shade: true });

    /* terrains vagues : terre au niveau du trottoir, herbe sèche, sentiers */
    const lift = KERB_H, dry = new THREE.MeshLambertMaterial({ map: straw(), polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
    const trail = new THREE.MeshLambertMaterial({ color: "#f3e6d4", map: this.earth.map, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    for (const [i, poly] of GRASS.entries()) {
      const pts: Pt[] = [];
      poly.forEach((p, k) => {
        const q = poly[(k + 1) % poly.length], n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / 2.2));
        for (let j = 0; j < n; j++) { const e = i > 1 ? 0 : 0.45; pts.push([p[0] + ((q[0] - p[0]) * j) / n + (r() - 0.5) * 2 * e, p[1] + ((q[1] - p[1]) * j) / n + (r() - 0.5) * e]); }
      });
      add(sheet(pts, 4), dry, { h: i < 2 ? lift + 0.008 : -0.03, shade: i < 2 });
    }
    for (const [w, ...pts] of TRACKS) add(trackGeometry(smooth(pts), w, r), trail, { h: lift + 0.014, shade: true });

    /* tout le bâti, en un seul objet */
    const B = new Build(), skin = new THREE.MeshLambertMaterial({ map: atlas(), vertexColors: true });
    // avenue Ben Badis : trottoir planté, chaussée, terre-plein, chaussée, trottoir des commerces
    const road = "#6c6b6d", kerb = "#d5cbb9", sand = "#c4b196", pave = "#c8bcab", line = "#e9e6dd", L0 = -190, L1 = 190;
    B.at(0, 0);
    B.box(-35.9, -31.6, L0, L1, 0, 0.13, kerb).flat(-35.6, -31.9, L0, L1, 0.137, sand);
    B.flat(-42.5, -35.9, L0, L1, 0, road).flat(-54, -47.3, L0, L1, 0, road);
    B.box(-47.3, -42.5, L0, L1, 0, 0.15, kerb).flat(-47, -42.8, L0, L1, 0.157, "#b8a488");
    for (let y = L0; y < L1; y += 9) B.flat(-39.28, -39.14, y, y + 3, 0.012, line).flat(-50.72, -50.58, y, y + 3, 0.012, line);
    for (const [y0, y1] of [[L0, -82.5], [-71.5, 30.6], [38.2, L1]]) B.box(-60.2, -54, y0, y1, 0, 0.14, kerb).flat(-60.2, -54.3, y0, y1, 0.147, pave);
    for (const y of [-77, 34.4]) B.flat(-150, -54, y - 3.6, y + 3.6, -0.01, road);
    for (let i = 0; i < 9; i++) B.flat(-42.2, -36.2, 1.2 + i * 0.95, 1.7 + i * 0.95, 0.014, line);
    // rue du fond et ses croisements
    B.flat(44, 51, -190, 190, -0.02, "#7b7978").flat(51, 190, -0.5, 6.5, -0.02, "#7b7978").flat(51, 190, -42, -36.5, -0.02, "#7b7978").flat(51, 190, -90, -84, -0.02, "#7b7978");
    // commerces et maisons en face, de l'autre côté de l'avenue
    const row: [number, number, number][] = [[27.5, 13.3, 4.6], [13.2, 3.2, 9.6], [3, -7, 8.8], [-7.2, -20, 9.8], [-20.2, -31.8, 7], [-32, -43.4, 9.9], [-55, -71, 9.9], [-83, -100, 9.6], [-101, -113, 8.6], [-114, -127, 9.8], [57, 69, 7], [69.2, 81, 9.7], [81.2, 95, 8.8], [96, 110, 9.8], [111, 124, 7.4]];
    for (const [a, c, h] of row) house(B, -74 - r() * 3, -60.2 - (h < 5 ? 0 : r() * 1.4), Math.min(a, c), Math.max(a, c), h, a === 27.5 || a === -55 ? "ENS" : "E", r, r() > 0.75 ? "#dcb595" : r() > 0.5 ? "#f3eee4" : "#e9dfcd", true);
    // stores des cafés, balcons
    B.at(0, 0);
    for (const [y0, y1, c] of [[14, 27, "#a8482f"], [-54.5, -44.5, "#d9d2c2"], [-70, -56, "#8c3b2c"], [4, 12.6, "#3f6a58"], [-19, -9, "#c08a3e"]] as [number, number, string][]) if (c !== "#d9d2c2") B.quad([[-57.4, y0, 2.5], [-57.4, y1, 2.5], [-60.4, y1, 3.2], [-60.4, y0, 3.2]], [0.3, 0, 1], c).box(-57.42, -57.36, y0, y1, 2.25, 2.5, c);
    B.box(-60.4, -60.15, -55, -44, 0, 1.9, "#d6c3a6");
    for (const [y, h] of [[8, 3.4], [8, 6.6], [-2, 3.4], [-13, 6.6], [-26, 3.4], [-37.5, 6.6], [-63, 3.4], [-63, 6.6], [75, 6.6]]) B.box(-60.4, -59.2, y - 2.6, y + 2.6, h - 0.12, h + 0.02, "#f1ece1").box(-59.26, -59.2, y - 2.6, y + 2.6, h, h + 0.95, r() > 0.5 ? "#f1ece1" : "#8f959a");
    // deuxième rang, quartiers du fond et bout de l'avenue
    for (let y = -150; y < 150; y += 13) house(B, -104, -92 - r() * 4, y, y + 12, 7 + Math.floor(r() * 3) * 2.6, "E", r);
    for (const [x0, x1, y0, y1, h, f] of [
      [62, 85, 13, 32, 9.8, "WS"], [64, 80, 36, 50, 7, "WS"], [88, 104, 10, 30, 9.8, "WS"], [56, 72, -57, -45, 6.8, "WN"], [73, 90, -57, -45, 7, "WN"], [91, 108, -57, -45, 6.8, "N"], [56, 73, -82, -66, 6.8, "WN"], [74, 92, -82, -66, 7, "N"],
      [112, 126, -36, -14, 7, "W"], [114, 128, -10, 12, 9.6, "W"], [112, 128, 36, 60, 9.6, "W"], [60, 78, 62, 78, 9.8, "WS"], [84, 100, 64, 82, 9.8, "S"], [54, 70, 100, 116, 9.8, "WS"], [30, 48, 120, 134, 9.8, "S"], [8, 27, 122, 136, 7, "S"], [-14, 5, 121, 135, 9.8, "S"], [-31, -17, 124, 137, 9.6, "S"],
      [-28, -10, -160, -146, 9.8, "N"], [-8, 12, -158, -144, 7, "N"], [14, 34, -160, -146, 9.8, "N"], [54, 72, -146, -132, 7, "WN"], [74, 94, -148, -134, 9.8, "N"],
    ] as [number, number, number, number, number, string][]) house(B, x0, x1, y0, y1, h, f, r, r() > 0.7 ? "#dcb595" : "#eee7da");
    B.box(52.2, 57.2, -19.3, -14.2, 0, 2.7, "#cdbb9f").box(52, 57.4, -19.5, -14, 2.7, 2.85, "#a89d8d");
    B.box(55, 110, -44.2, -43.9, 0, 1.5, "#e4d8c4").box(55, 55.3, -83, -43.9, 0, 1.5, "#e4d8c4");
    // lampadaires : doubles sur le terre-plein, simples devant les commerces
    for (let y = -112; y <= 120; y += 29) {
      B.at(-45, y).pole([0, 0, 0.1], [0, 0, 9.4], 0.075, "#8d9498");
      for (const s of [-1, 1]) B.pole([0, 0, 9.3], [s * 1.7, 0, 9.55], 0.045, "#8d9498").box(s * 1.75 - 0.42, s * 1.75 + 0.42, -0.14, 0.14, 9.5, 9.6, "#dfe3e4");
      B.at(-54.6, y + 14).pole([0, 0, 0.1], [0, 0, 7.6], 0.06, "#8d9498").pole([0, 0, 7.6], [0.9, 0, 8.4], 0.045, "#8d9498").pole([0.9, 0, 8.4], [2.1, 0, 8.55], 0.04, "#8d9498").box(1.9, 2.6, -0.12, 0.12, 8.46, 8.58, "#dfe3e4");
    }
    // camions-écoles le long du trottoir, autocars en épi, camions au fond
    const shade: THREE.BufferGeometry[] = [], up = Math.PI / 2;
    const park = (x: number, y: number, a: number, L: number, h: number, draw: () => void) => {
      if (clear(x, y, L / 2 + 0.5) && Math.abs(Math.cos(a)) > 0.5) return;
      if (clear(x, y, 2)) return;
      B.at(x, y, a);
      draw();
      shade.push(shadow(x, y, a, L, 2.5, h));
    };
    const RED = "#b3202c", BLUE = "#23508f";
    park(-28.7, 7, -up, 12.8, 2.1, () => truck(B, RED, "#8f1f2a"));
    park(-28.9, -14, up, 12.8, 2.1, () => truck(B, RED, "#1c3f78"));
    park(-28.6, 25, -up, 12.8, 2.1, () => truck(B, RED, "#1c3f78"));
    park(-29, -48, up, 12.8, 2.1, () => truck(B, BLUE, "#1c3f78"));
    park(-28.8, -32, up, 12.8, 2.1, () => truck(B, RED, "#8f1f2a"));
    const paint: [string, string][] = [["#f1f1ee", "#2c5f9e"], ["#e9e6dc", "#a5323a"], ["#f4f4f2", "#3d7f55"], ["#dfe2e2", "#2c5f9e"], ["#f1f1ee", "#c58f1e"], ["#e4b52c", "#3b3b3b"]];
    [-75, -79.5, -84, -87.5, -91, -97.5, -101, -104.5, -108].forEach((y, i) => { const [c, s] = paint[i === 8 ? 5 : i % 5]; park(-27.2, y, i % 2 ? 0 : 0.03, 8.6, 3, () => bus(B, 8.6, c, s)); });
    for (const [x, y, a] of [[7.5, -83, 0.35], [9.5, -90, 0.6], [-6.5, -61, 0.25]]) park(x, y, a, 7, 2.7, () => bus(B, 6.8, "#e6e3da", "#8a8f93"));
    // candidats et moniteurs près des camions
    for (const [i, [x, y, c, hat]] of ([[-26.1, 2.2, "#5c2333", "#d9cdb4"], [-25.6, 1.2, "#2e4038", "#8d8574"], [-26, -20.5, "#30425c", "#2b211b"], [-26.3, 16.6, "#8a8d90", "#c9a86a"], [-25.9, 17.7, "#2f2f35", "#2b211b"], [-26.2, -29.5, "#77684f", "#e8e2d4"]] as [number, number, string, string][]).entries()) {
      if (clear(x, y, 0.6)) continue;
      B.at(x, y, r() * 6).turn([[0.24, 0.06], [0.2, 0.7], [0.21, 1.15], [0.235, 1.38], [0.1, 1.5], [0.05, 1.52]], c, 0.62).turn([[0.06, 1.48], [0.1, 1.58], [0.1, 1.68], [0.03, 1.76]], "#b07f62");
      B.turn(i % 2 ? [[0.115, 1.66], [0.1, 1.76], [0.02, 1.8]] : [[0.21, 1.67], [0.12, 1.69], [0.1, 1.79], [0.02, 1.81]], hat);
      for (const s of [-1, 1]) B.pole([0, s * 0.23, 1.38], [0.06, s * 0.29, 0.82], 0.055, c).box(0.02, 0.1, s * 0.29 - 0.03, s * 0.29 + 0.03, 0.72, 0.82, "#b07f62").box(-0.06, 0.16, s * 0.1 - 0.05, s * 0.1 + 0.05, 0, 0.08, "#2a2320");
      shade.push(shadow(x, y, 0, 0.4, 0.5, 1.6));
    }
    add(B.geometry(), skin);

    /* voitures : garées le long de l'avenue, quelques-unes qui roulent */
    const tints = ["#f2f2f0", "#1d1f22", "#8c9094", "#c9ccce", "#7d1f22", "#22364f", "#e8e4d8", "#3c4043", "#a7281f", "#5a5f55"];
    const parked: [number, number, number][] = [];
    for (const y of [87, 71, 60, 54, 45, 29, 22.6, 15, 9.4, 3, -3.6, -14.6, -21, -27, -36, -43, -50.7, -57, -88, -94, -100, -106]) parked.push([-52.8, y + r(), r() > 0.12 ? -up : up]);
    for (const y of [-59, -64.6, -70.5, -77.6, -99, -105, -112, 43, 48.5]) parked.push([-37.1, y, up]);
    for (const [x, y, a] of [[-68, 36.4, 0], [-76, 32.4, Math.PI], [18, 4.4 + 1.9, 0], [-4, 39, 1.4], [-5.5, 57.5, 2.2], [14, 66, 2.9], [-13, -33.5, 2.6], [-17.8, -58, 1.5], [58, 3, 0], [64, -87, 0], [70, -88.4, 0], [47, 44, up]]) if (!clear(x, y, 4)) parked.push([x, y, a]);
    const go = [[-40.9, 60, 11.5], [-38, -70, 9.5], [-48.9, 10, -10.5], [-51.4, 90, -8.5], [-48.9, -95, -12]];
    this.cars = new THREE.InstancedMesh(sedan(), new THREE.MeshLambertMaterial({ vertexColors: true }), parked.length + go.length);
    const M = new THREE.Matrix4(), K = new THREE.Color();
    parked.forEach(([x, y, a], i) => {
      this.cars.setMatrixAt(i, M.makeRotationY(a).setPosition(x, 0, -y));
      this.cars.setColorAt(i, K.set(tints[Math.floor(r() * tints.length)]));
      if (x > -31) shade.push(shadow(x, y, a, 4.1, 1.7, 1.2));
    });
    go.forEach(([x, y, v], k) => {
      const i = parked.length + k;
      this.moving.push({ i, x, y, v });
      this.cars.setColorAt(i, K.set(tints[(k * 3) % tints.length]));
    });
    this.cars.frustumCulled = false;
    group.add(this.cars);
    this.update(0);

    /* palmiers en éventail, arbres ronds, herbes hautes */
    const palms: [number, number, number][] = [...PALMS.map((y, i): [number, number, number] => [-34.1 + (r() - 0.5) * 0.4, y, i % 4 === 1 ? 3.4 : 5 + r() * 2.2]), ...[79, 59.7, 19.7, 0, -20, -39, -79, -98].map((y): [number, number, number] => [-45.6, y + 2, 3 + r() * 2.4]), [27, 29.5, 4.4], [54, 26, 5], [54, 13, 5.4], [71, 12, 5]];
    const leaf = new THREE.PlaneGeometry(1.75, 1.9, 1, 2), lp = leaf.attributes.position;
    // La palme part du tronc vers +z, puis retombe.
    for (let i = 0; i < lp.count; i++) { const t = (lp.getY(i) + 0.95) / 1.9; lp.setXYZ(i, lp.getX(i), 0.34 * t - 0.62 * t * t, 0.1 + t * 1.75); }
    leaf.setAttribute("normal", new THREE.Float32BufferAttribute(Array.from({ length: lp.count }, () => [0, 0.86, 0.5]).flat(), 3));
    const N = 34, fronds = new THREE.InstancedMesh(twoSided(leaf), fan(), palms.length * N), E = new THREE.Euler(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), Z = new THREE.Vector3();
    const trunks = new Build();
    palms.forEach(([x, y, h], i) => {
      const g = x > 2 && x < 44 ? KERB_H : x < -30 ? 0.1 : 0;
      trunks.at(x, y).pole([0, 0, g], [0, 0, g + h], 0.17, "#8b7355").pole([0, 0, g + h - 1.1], [0, 0, g + h - 0.1], 0.36, "#8f7a52");
      for (let k = 0; k < N; k++) {
        const t = k / N, s = 0.95 + r() * 0.3;
        // De la couronne dressée aux palmes basses qui retombent.
        E.set(-0.95 + t * 1.95 + (r() - 0.5) * 0.2, k * 2.4 + r() * 0.3, 0, "YXZ");
        fronds.setMatrixAt(i * N + k, M.compose(P.set(x, g + h - 0.1, -y), Q.setFromEuler(E), Z.set(s, s, s)));
        fronds.setColorAt(i * N + k, K.set(t > 0.86 ? "#b79c62" : t > 0.5 ? "#c9d2a8" : "#ffffff"));
      }
      if (x > -36 && x < -30) shade.push(disc(x + (h + 0.5) * SUN[0], y + (h + 0.5) * SUN[1], 1.5));
    });
    const round: [number, number, number, number][] = [];
    const tree = (x: number, y: number, h: number, w: number, g = 0) => {
      trunks.at(x, y).pole([0, 0, g], [0, 0, g + h], 0.1, "#7a6550");
      round.push([x, y, g + h + w * 0.5, w], [x + (r() - 0.5) * w, y + (r() - 0.5) * w, g + h + w * (0.7 + r() * 0.3), w * 0.72]);
    };
    for (const y of [87, 77, 70, 62, 55, 47, 32, 23, 15, 7.5, -1, -12, -25, -34, -57, -88, -100]) tree(-57.4, y, 2 + r() * 0.6, 1.5 + r() * 0.5, 0.1);
    for (const [x, y] of [[54, 53], [49.2, -50.5], [49.2, -60], [49.2, -71], [54, -79], [56, -40.5], [65.5, -40], [75, -40], [84, -41], [49.2, -104], [53.5, -51], [62.5, -62], [72.5, -62], [53, -63], [42.4, 42], [53, 70], [53, 84]]) tree(x, y, 1.7 + r(), 1.7 + r() * 0.8);
    for (const [x, y, w] of [[3.2, 28, 1.5], [2.9, -17.4, 0.65], [3.6, -21, 0.5], [2.7, -24.6, 0.45], [58, -61.5, 1.5], [78, -61.5, 1.3], [88, -61, 1.6], [-33.6, 47, 0.8], [-33.8, 56, 0.9], [-45, 38, 0.8], [-45, -10, 0.7], [-45, -30, 0.8], [-45, -58, 0.8]]) round.push([x, y, KERB_H + w * 0.55, w]);
    const blob = new THREE.IcosahedronGeometry(1, 1), bp = blob.attributes.position;
    for (let i = 0; i < bp.count; i++) { const s = 0.86 + 0.24 * Math.abs(Math.sin(bp.getX(i) * 9 + bp.getY(i) * 7 + bp.getZ(i) * 5)); bp.setXYZ(i, bp.getX(i) * s, bp.getY(i) * s, bp.getZ(i) * s); }
    blob.computeVertexNormals();
    const crowns = new THREE.InstancedMesh(blob, new THREE.MeshLambertMaterial(), round.length);
    round.forEach(([x, y, h, w], i) => {
      crowns.setMatrixAt(i, M.compose(P.set(x, h, -y), Q.setFromEuler(E.set(0, r() * 6, 0)), Z.set(w, w * 0.82, w)));
      crowns.setColorAt(i, K.set(["#5d7c42", "#6b8a4c", "#527039", "#73874f"][Math.floor(r() * 4)]));
    });
    const blade = new THREE.PlaneGeometry(0.5, 0.36);
    blade.translate(0, 0.17, 0);
    blade.setAttribute("normal", new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
    const mid = exam ? [6, 2] : [8, -45], T = 1500, tufts = new THREE.InstancedMesh(twoSided(blade), tuft(), T);
    for (let i = 0, guard = 0; i < T && guard < 40000; guard++) {
      const t = r() * 6.283, d = 3 + r() ** 1.1 * 38, x = mid[0] + Math.cos(t) * d, y = mid[1] + Math.sin(t) * d;
      if (!GRASS.slice(0, 2).some((g) => inside(g, x, y))) continue;
      const s = 0.55 + r() ** 2 * 1.1;
      tufts.setMatrixAt(i, M.compose(P.set(x, KERB_H, -y), Q.setFromEuler(E.set(0, r() * 6, 0)), Z.set(s * 1.2, s, s)));
      tufts.setColorAt(i++, K.set(["#ffffff", "#efe6d6", "#e2dcc4", "#dccdb4"][Math.floor(r() * 4)]));
    }
    for (const m of [fronds, crowns, tufts]) { m.frustumCulled = false; group.add(m); }
    add(trunks.geometry(), new THREE.MeshLambertMaterial({ vertexColors: true }));

    /* ombres portées du décor, posées au sol : celles du moteur ne suivent que la voiture */
    const dark = new THREE.MeshBasicMaterial({ color: "#2a241d", transparent: true, opacity: 0.42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 });
    for (const g of shade) add(g, dark, { h: 0.012, order: 1 });

    /* ciel dégagé */
    const sky = new THREE.SphereGeometry(150, 24, 16), sp = sky.attributes.position, col: number[] = [];
    const low = new THREE.Color(HAZE), high = new THREE.Color("#0c74d6");
    for (let i = 0; i < sp.count; i++) {
      K.copy(low).lerp(high, Math.min(1, Math.max(0, sp.getY(i) / 78)) ** 0.6);
      col.push(K.r, K.g, K.b);
    }
    sky.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    const dome = add(sky, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }), { order: -1 });
    dome.position.z = -S;
  }

  /** Circulation sur l'avenue : chaque voiture repart de l'autre bout. */
  update(dt: number) {
    const M = new THREE.Matrix4();
    for (const c of this.moving) {
      c.y += c.v * dt;
      if (Math.abs(c.y) > 150) c.y = -Math.sign(c.v) * 150;
      this.cars.setMatrixAt(c.i, M.makeRotationY(c.v > 0 ? Math.PI / 2 : -Math.PI / 2).setPosition(c.x, 0, -c.y));
    }
    this.cars.instanceMatrix.needsUpdate = true;
  }
}
/** Brume de l'horizon : même teinte que le bas du ciel. */
export const HAZE = "#b3d5ec";

/** Trottoirs tels qu'on les voit : ceux de l'examen se prolongent en terrain vague jusqu'à la rue du fond. */
export function grounds(plan: Plan): { poly: Pt[]; paved: boolean }[] {
  if (plan.id !== "examen") return plan.kerbs.map((poly) => ({ poly, paved: true }));
  return plan.kerbs.map((k) => ({ poly: k.map(([x, y]): Pt => [x === 24 ? 43.6 : x, y === -30 ? -128 : y === 30 ? 41.5 : y]), paved: false }));
}
/** Terrains vagues autour du terrain d'entraînement, dans le repère du plan. */
export const wastes = (plan: Plan): Pt[][] => (plan.id === "examen" ? [] : [[[5, -128], [43.6, -128], [43.6, 0], [5, 0]], [[5, 8], [43.6, 8], [43.6, 41.5], [5, 41.5]]].map((k) => k.map(([x, y]): Pt => [x, y - SHIFT[plan.id]])));

/** Image posée à plat selon la position au sol, en carreaux de `m` mètres. */
function scaleUV(g: THREE.BufferGeometry, m: number) {
  const p = g.attributes.position, uv: number[] = [];
  for (let i = 0; i < p.count; i++) uv.push(p.getX(i) / m, -p.getZ(i) / m);
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
}
/** Polygone du plan posé à plat. */
export function sheet(poly: Pt[], tile: number) {
  const g = new THREE.ShapeGeometry(new THREE.Shape(poly.map(([x, y]) => new THREE.Vector2(x, y))));
  g.rotateX(-Math.PI / 2);
  scaleUV(g, tile);
  return g;
}
const smooth = (pts: Pt[]) => new THREE.SplineCurve(pts.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(pts.length * 5).map((p): Pt => [p.x, p.y]);
/** Sentier de terre battue, aux bords irréguliers. */
function trackGeometry(pts: Pt[], width: number, r: () => number) {
  const left: Pt[] = [], right: Pt[] = [];
  pts.forEach((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, w = (width / 2) * (0.8 + r() * 0.45);
    left.push([p[0] - ((b[1] - a[1]) / l) * w, p[1] + ((b[0] - a[0]) / l) * w]);
    right.push([p[0] + ((b[1] - a[1]) / l) * w, p[1] - ((b[0] - a[0]) / l) * w]);
  });
  return sheet([...left, ...right.reverse()], 5);
}
/** Ombre au sol d'une boîte : enveloppe de sa base et de sa base décalée par le soleil. */
function shadow(x: number, y: number, a: number, L: number, W: number, h: number) {
  const c = Math.cos(a), s = Math.sin(a), pts: Pt[] = [];
  for (const [u, v] of [[-L / 2, -W / 2], [L / 2, -W / 2], [L / 2, W / 2], [-L / 2, W / 2]]) {
    const p: Pt = [x + u * c - v * s, y + u * s + v * c];
    pts.push(p, [p[0] + h * SUN[0], p[1] + h * SUN[1]]);
  }
  pts.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  const half = (list: Pt[]) => {
    const o: Pt[] = [];
    for (const p of list) {
      while (o.length > 1 && (o[o.length - 1][0] - o[o.length - 2][0]) * (p[1] - o[o.length - 2][1]) <= (o[o.length - 1][1] - o[o.length - 2][1]) * (p[0] - o[o.length - 2][0])) o.pop();
      o.push(p);
    }
    return o.slice(0, -1);
  };
  return sheet([...half(pts), ...half([...pts].reverse())], 1);
}
const disc = (x: number, y: number, r: number) => sheet(Array.from({ length: 10 }, (_, i): Pt => [x + Math.cos((i / 10) * 6.283) * r, y + Math.sin((i / 10) * 6.283) * r * 0.85]), 1);
