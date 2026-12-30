/**
 * Terrain 3D du plateau : lignes peintes, trottoirs, barres métalliques debout, trait du garage. Le lieu autour est dans place.ts.
 * Plan (x, y) → scène three.js (x, hauteur, −y). Tout est dessiné par le code : aucune image à télécharger.
 */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { canvasTexture, inside, rng } from "./draw";
import { grounds, KERB_H, Place, sheet, wastes } from "./place";
import type { Bar, Plan, Pt, Sample, T2 } from "./plan";

const BAR_H = 1.6;

const paving = () =>
  canvasTexture(256, 256, (c) => {
    const r = rng(3);
    c.fillStyle = "#a89a88";
    c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      const v = r() * 22 - 11;
      c.fillStyle = `rgb(${196 + v},${182 + v},${162 + v})`;
      c.fillRect(i * 64 + 2, j * 64 + 2, 60, 60);
    }
    for (let i = 0; i < 2600; i++) {
      c.fillStyle = `rgba(70,60,50,${r() * 0.16})`;
      c.fillRect(r() * 256, r() * 256, 1.5, 1.5);
    }
  }, true);

/** Ruban posé au sol le long d'une ligne. */
function ribbon(pts: Pt[], width: number, h: number) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  let s = 0;
  pts.forEach((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l;
    if (i) s += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]);
    for (const [m, u] of [[width / 2, 0], [-width / 2, 1]] as const) {
      pos.push(p[0] + nx * m, h, -(p[1] + ny * m));
      uv.push(u, s);
    }
    if (i) idx.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i, 2 * i - 1, 2 * i + 1);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
/** Contour d'un polygone : ses sommets dans le sens direct, et pour chacun le décalage d'un mètre vers l'intérieur. */
function inset(poly: Pt[]): [Pt[], Pt[]] {
  const area = poly.reduce((n, p, i) => n + p[0] * poly[(i + 1) % poly.length][1] - poly[(i + 1) % poly.length][0] * p[1], 0);
  const P = area > 0 ? poly : [...poly].reverse(), n = P.length;
  const inward = P.map((p, i) => {
    const a = P[(i + n - 1) % n], b = P[(i + 1) % n];
    const e = (u: Pt, v: Pt): Pt => { const l = Math.hypot(v[0] - u[0], v[1] - u[1]) || 1; return [-(v[1] - u[1]) / l, (v[0] - u[0]) / l]; };
    const n1 = e(a, p), n2 = e(p, b), d = 1 + n1[0] * n2[0] + n1[1] * n2[1];
    return [(n1[0] + n2[0]) / d, (n1[1] + n2[1]) / d] as Pt;
  });
  return [P, inward];
}
/** Bordure d'un trottoir : face verticale et dessus, en pierres d'un mètre peintes une sur deux là où `show` le demande. */
function curbstones(poly: Pt[], show: (x: number, y: number) => "peint" | "gris" | null) {
  const pos: number[] = [], col: number[] = [], nor: number[] = [], [P, inward] = inset(poly), n = P.length;
  const T = 0.16, white = new THREE.Color("#f3f1ea"), stone = new THREE.Color("#8d8f92");
  const quad = (a: number[], b: number[], c: number[], d: number[], N: number[], k: THREE.Color) => {
    for (const v of [a, b, c, a, c, d]) { pos.push(...v); nor.push(...N); col.push(k.r, k.g, k.b); }
  };
  let s = 0;
  for (let i = 0; i < n; i++) {
    const a = P[i], b = P[(i + 1) % n], ia = inward[i], ib = inward[(i + 1) % n];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]), out = [(b[1] - a[1]) / len, 0, (b[0] - a[0]) / len];
    let t = 0;
    while (t < len - 1e-6) {
      const step = Math.min(len - t, 1 - ((s + t) % 1) || 1), m = (t + step / 2) / len;
      const kind = show(a[0] + (b[0] - a[0]) * m + out[0] * 0.25, a[1] + (b[1] - a[1]) * m - out[2] * 0.25);
      if (!kind) { t += step; continue; }
      const k = kind === "gris" || Math.floor(s + t + 1e-6) % 2 ? stone : white;
      const at = (u: number, m: number, h: number) => {
        const f = u / len, x = a[0] + (b[0] - a[0]) * f + (ia[0] + (ib[0] - ia[0]) * f) * m, y = a[1] + (b[1] - a[1]) * f + (ia[1] + (ib[1] - ia[1]) * f) * m;
        return [x, h, -y];
      };
      const gap = step > 0.5 ? 0.012 : 0, u0 = t, u1 = t + step - gap;
      quad(at(u0, 0, 0), at(u1, 0, 0), at(u1, 0.02, KERB_H), at(u0, 0.02, KERB_H), out, k);
      quad(at(u0, 0.02, KERB_H), at(u1, 0.02, KERB_H), at(u1, T, KERB_H + 0.004), at(u0, T, KERB_H + 0.004), [0, 1, 0], k);
      t += step;
    }
    s += len;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  return g;
}

/** Étiquettes au-dessus des places, avec le numéro de l'étape. `on` : étapes où l'on s'en approche ; `c` : point d'attache sur la vue du plan, pour ne rien cacher. */
function tagList(plan: Plan): { x: number; y: number; h: number; text: T2; on: string[]; c: Pt }[] {
  const n = (id: string) => plan.steps.findIndex((s) => s.id === id) + 1, mid = (b: { x0: number; x1: number; y0: number; y1: number }) => ({ x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2, h: 2.7 });
  const say = (id: string, [fr, ar]: T2): T2 => [`${n(id)}. ${fr}`, `${n(id)}. ${ar}`];
  return [
    plan.id === "examen" ? { ...plan.pole, h: 2.1, text: say("barre", ["Barre", "العمود"]), on: ["barre"], c: [1.2, 0.5] } : { ...plan.pole, h: 2.1, text: say("poteau", ["Poteau", "العمود"]), on: ["avancer2", "poteau", "demitour"], c: [0.5, -0.95] },
    ...(plan.park ? [{ ...mid(plan.park), text: say("creneau", ["Créneau", "التوقف"]), on: ["barre", "creneau"], c: [1.2, 0.5] as Pt }] : []),
    { ...mid(plan.garage), text: say("garage", ["Garage", "المرآب"]), on: ["tour", "trait", "garage"], c: [0.5, plan.park ? -0.95 : -0.35] },
  ];
}

interface Pole { bar: Bar; root: THREE.Group; angle: number; speed: number; down: boolean }

export class World {
  readonly group = new THREE.Group();
  private place: Place;
  private poles: Pole[] = [];
  private guide = new THREE.Group();
  private chevrons: THREE.Texture;
  private target: THREE.LineLoop;
  readonly tags = new THREE.Group();
  /** Barres en gros points rouges, pour la vue du plan. */
  readonly dots = new THREE.Group();

  constructor(plan: Plan) {
    const { group } = this;
    const lam = (color: string, map?: THREE.Texture) => new THREE.MeshLambertMaterial({ color, map: map ?? null });

    /* le vrai lieu : esplanade, avenue, terrains vagues, maisons, ciel */
    this.place = new Place(plan);
    group.add(this.place.group);

    /* lignes peintes */
    const paint = new THREE.MeshLambertMaterial({ color: "#f4f2ea", polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    for (const l of plan.lines) {
      const m = new THREE.Mesh(ribbon(l, 0.12, 0.004), paint);
      m.receiveShadow = true;
      group.add(m);
    }

    if (plan.align) {
      const m = new THREE.Mesh(ribbon(plan.align, 0.13, 0.005), new THREE.MeshLambertMaterial({ color: "#f6c90e", polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
      m.receiveShadow = true;
      group.add(m);
    }

    /* trottoirs */
    const pave = lam("#ffffff", paving()), stones = new THREE.MeshLambertMaterial({ vertexColors: true }), views = grounds(plan), rough = wastes(plan);
    const top = (g: THREE.BufferGeometry, m: THREE.Material, h: number) => {
      const o = new THREE.Mesh(g, m);
      o.position.y = h;
      o.receiveShadow = true;
      group.add(o);
    };
    const kerb = (poly: Pt[], show: Parameters<typeof curbstones>[1]) => {
      const edge = new THREE.Mesh(curbstones(poly, show), stones);
      edge.receiveShadow = edge.castShadow = true;
      group.add(edge);
    };
    for (const { poly, paved } of views) {
      top(sheet(poly, paved ? 1.6 : 7), paved ? pave : this.place.earth, KERB_H);
      // Trottoir de l'examen : une bande pavée le long de la bordure, la terre derrière.
      if (!paved) {
        const [P, I] = inset(poly), pts = P.map((p, i): Pt => [p[0] + I[i][0] * 1.3, p[1] + I[i][1] * 1.3]), pos: number[] = [], uv: number[] = [];
        P.forEach((p, i) => {
          const j = (i + 1) % P.length;
          if (p[0] > 40 && P[j][0] > 40) return;
          for (const [x, y] of [p, P[j], pts[j], p, pts[j], pts[i]]) { pos.push(x, 0, -y); uv.push(x / 1.6, y / 1.6); }
        });
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
        g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
        g.computeVertexNormals();
        top(g, pave, KERB_H + 0.003);
      }
      kerb(poly, (x, y) => (x > 43 || views.some((v) => v.poly !== poly && inside(v.poly, x, y)) ? null : Math.abs(y) > 34 ? "gris" : "peint"));
    }
    for (const poly of rough) {
      top(sheet(poly, 7), this.place.earth, KERB_H);
      kerb(poly, (x) => (x > 43 ? null : "gris"));
    }

    /* trait du garage : peint sur la bordure et le trottoir, du côté du conducteur */
    const red = new THREE.MeshLambertMaterial({ color: plan.mark.color, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    const over = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.012, 0.16), red);
    over.position.set(1.28, KERB_H + 0.006, -plan.mark.y);
    const face = new THREE.Mesh(new THREE.BoxGeometry(0.03, KERB_H, 0.16), red);
    face.position.set(-0.012, KERB_H / 2, -plan.mark.y);
    const floor = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.01, 0.16), red);
    floor.position.set(-0.24, 0.005, -plan.mark.y);
    group.add(over, face, floor);

    /* barres métalliques debout */
    const steel = new THREE.MeshStandardMaterial({ color: "#c3c8cd", metalness: 0.75, roughness: 0.34 }), band = new THREE.MeshStandardMaterial({ color: "#c8102e", metalness: 0.2, roughness: 0.5 });
    const rod = new THREE.CylinderGeometry(0.025, 0.025, BAR_H, 12), foot = new THREE.CylinderGeometry(0.13, 0.15, 0.025, 20), ring = new THREE.CylinderGeometry(0.0265, 0.0265, 0.16, 12), cap = new THREE.SphereGeometry(0.027, 12, 8);
    for (const bar of plan.bars) {
      const root = new THREE.Group();
      const put = (g: THREE.BufferGeometry, m: THREE.Material, h: number) => {
        const o = new THREE.Mesh(g, m);
        o.position.y = h;
        o.castShadow = true;
        root.add(o);
      };
      put(rod, steel, BAR_H / 2);
      put(foot, steel, 0.0125);
      put(ring, band, BAR_H - 0.16);
      put(ring, band, BAR_H - 0.56);
      put(cap, steel, BAR_H);
      root.position.set(bar.x, 0, -bar.y);
      group.add(root);
      this.poles.push({ bar, root, angle: 0, speed: 0, down: false });
    }

    /* aide : trajet conseillé et place à atteindre */
    this.chevrons = canvasTexture(64, 128, (c) => {
      c.clearRect(0, 0, 64, 128);
      c.fillStyle = "rgba(255,255,255,.28)";
      c.fillRect(0, 0, 64, 128);
      c.strokeStyle = "#fff";
      c.lineWidth = 12;
      c.beginPath();
      c.moveTo(6, 82);
      c.lineTo(32, 44);
      c.lineTo(58, 82);
      c.stroke();
    }, true);
    const box = new THREE.BufferGeometry().setFromPoints([[-0.785, -0.925], [3.575, -0.925], [3.575, 0.925], [-0.785, 0.925]].map(([u, v]) => new THREE.Vector3(u, 0.02, -v)));
    this.target = new THREE.LineLoop(box, new THREE.LineBasicMaterial({ color: "#19d3a2" }));
    this.guide.visible = false;
    bake(group, new Set(this.poles.map((p) => p.root)));
    this.tags.visible = false;
    const dot = new THREE.CircleGeometry(0.42, 20).rotateX(-Math.PI / 2), ink = new THREE.MeshBasicMaterial({ color: "#d3121f", toneMapped: false });
    for (const b of plan.bars) {
      const m = new THREE.Mesh(dot, ink);
      m.position.set(b.x, BAR_H + 0.05, -b.y);
      this.dots.add(m);
    }
    this.dots.visible = false;
    group.add(this.guide, this.tags, this.dots);
  }

  /** Pose les étiquettes « 4. Créneau », « 7. Garage »… : même taille à l'écran, de près comme de loin. */
  label(plan: Plan, lang: 0 | 1) {
    for (const { x, y, h, text, on, c: at } of tagList(plan)) {
      const font = "800 44px system-ui, sans-serif", probe = document.createElement("canvas").getContext("2d")!;
      probe.font = font;
      const w = Math.ceil(probe.measureText(text[lang]).width) + 52, H = 76;
      const map = canvasTexture(w, H, (c) => {
        c.fillStyle = "#fff";
        c.beginPath();
        c.roundRect(2, 2, w - 4, H - 4, 22);
        c.fill();
        c.fillStyle = "#10151a";
        c.font = font;
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.direction = lang ? "rtl" : "ltr";
        c.fillText(text[lang], w / 2, H / 2 + 3);
      });
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, sizeAttenuation: false, transparent: true, depthWrite: false, fog: false, toneMapped: false }));
      s.position.set(x, h, -y);
      s.scale.set((0.066 * w) / H, 0.066, 1);
      s.userData = { on, at };
      this.tags.add(s);
    }
    this.tags.visible = true;
  }
  /** Vue du plan : barres en points, étiquettes écartées pour ne rien cacher. */
  flat(on: boolean) {
    this.dots.visible = on;
    for (const s of this.tags.children as THREE.Sprite[]) s.center.set(...((on ? s.userData.at : [0.5, -0.35]) as Pt));
  }
  /** Colore en vert les places de l'étape en cours. */
  aimAt(step: string) {
    for (const s of this.tags.children as THREE.Sprite[]) s.material.color.set((s.userData.on as string[]).includes(step) ? "#19d3a2" : "#ffffff");
  }

  /** Affiche le trajet conseillé d'une étape, ou le cache. */
  setGuide(path: Sample[] | null) {
    for (const o of [...this.guide.children]) {
      this.guide.remove(o);
      if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); }
    }
    this.guide.visible = !!path;
    if (!path) return;
    let from = 0;
    for (let i = 1; i <= path.length; i++) {
      if (i < path.length && path[i].dir === path[from].dir) continue;
      const pts = path.slice(from, i).filter((_, k, all) => k % 4 === 0 || k === all.length - 1).map((p) => [p.x, p.y] as Pt);
      if (pts.length > 1) {
        const back = path[from].dir < 0;
        const m = new THREE.Mesh(ribbon(pts, 0.3, back ? 0.012 : 0.009), new THREE.MeshBasicMaterial({ map: this.chevrons, color: back ? "#ffb21a" : "#19d3a2", transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }));
        this.guide.add(m);
      }
      from = i;
    }
    const end = path[path.length - 1];
    this.target.position.set(end.x, 0, -end.y);
    this.target.rotation.y = end.a;
    this.guide.add(this.target);
  }
  get guideOn() { return this.guide.visible; }

  /** Renverse une barre dans le sens du choc. */
  hit(id: string, vx: number, vy: number) {
    const p = this.poles.find((q) => q.bar.id === id);
    if (!p || p.down) return;
    const s = Math.hypot(vx, vy) || 1;
    p.down = true;
    p.speed = 0.8 + Math.min(4, s * 1.4);
    // Axe de rotation horizontal, perpendiculaire au choc (vx, vy) du plan.
    p.root.userData.axis = new THREE.Vector3(-vy / s, 0, -vx / s).normalize();
  }
  /** Remet les barres debout. */
  reset() {
    for (const p of this.poles) {
      p.down = false;
      p.angle = p.speed = 0;
      p.root.quaternion.identity();
    }
  }
  update(dt: number) {
    this.place.update(dt);
    this.chevrons.offset.y -= dt * 0.6;
    for (const p of this.poles) {
      if (!p.down || (p.angle >= Math.PI / 2 && Math.abs(p.speed) < 0.4)) continue;
      p.speed += 9 * Math.sin(Math.max(0.12, p.angle)) * dt;
      p.angle += p.speed * dt;
      if (p.angle > Math.PI / 2) { p.angle = Math.PI / 2; p.speed *= -0.22; }
      p.root.quaternion.setFromAxisAngle(p.root.userData.axis as THREE.Vector3, p.angle);
    }
  }
}
/**
 * Soude les objets fixes qui partagent une matière : beaucoup moins d'ordres de dessin pour le téléphone.
 * Les groupes de `live` (volant, levier, roues…) bougent : chacun est soudé à part.
 */
export function bake(root: THREE.Object3D, live: Set<THREE.Object3D>) {
  root.updateWorldMatrix(true, true);
  const back = root.matrixWorld.clone().invert(), bins = new Map<string, THREE.Mesh[]>();
  const walk = (o: THREE.Object3D) => {
    if (o !== root && live.has(o)) return bake(o, live);
    if (o instanceof THREE.Mesh && !(o instanceof THREE.InstancedMesh) && !Array.isArray(o.material)) {
      const k = `${(o.material as THREE.Material).uuid}|${o.layers.mask}|${o.castShadow}|${o.receiveShadow}`;
      bins.set(k, [...(bins.get(k) ?? []), o]);
    }
    for (const c of [...o.children]) walk(c);
  };
  walk(root);
  for (const list of bins.values()) {
    if (list.length < 2) continue;
    const mat = list[0].material as THREE.MeshLambertMaterial, keep = ["position", "normal", ...(mat.map ? ["uv"] : []), ...(mat.vertexColors ? ["color"] : [])];
    const geos = list.map((m) => {
      const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      for (const a of Object.keys(g.attributes)) if (!keep.includes(a)) g.deleteAttribute(a);
      return g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(back, m.matrixWorld));
    });
    const one = new THREE.Mesh(mergeGeometries(geos), mat);
    one.layers.mask = list[0].layers.mask;
    one.castShadow = list[0].castShadow;
    one.receiveShadow = list[0].receiveShadow;
    for (const m of list) {
      m.geometry.dispose();
      // Un objet qui en porte d'autres reste en place, vide.
      if (m.children.length) m.geometry = new THREE.BufferGeometry();
      else m.removeFromParent();
    }
    root.add(one);
  }
}
/** Libère la mémoire graphique d'un objet et de ses enfants. */
export function dispose(root: THREE.Object3D) {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    m.geometry?.dispose();
    for (const k of m.material ? [m.material].flat() : []) {
      (k as THREE.MeshLambertMaterial).map?.dispose();
      k.dispose();
    }
  });
}
