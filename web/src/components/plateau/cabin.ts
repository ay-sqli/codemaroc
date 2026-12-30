/**
 * La 308 rouge en 3D : carrosserie, habitacle, volant, levier, pédales, combiné numérique et rétroviseurs.
 * Repère de la voiture : x vers l'avant depuis l'essieu arrière, y hauteur, z vers la droite (le conducteur est à z < 0).
 * Disposition reprise de la notice : petit volant bas, combiné au-dessus, écran central tourné vers le conducteur,
 * START/STOP et frein de stationnement électrique sur la console, levier à six rapports avec bague.
 */
import * as THREE from "three";
import { CAR, type Car, type Gear } from "./car";
import { canvasTexture } from "./draw";
import { bake } from "./world";

type V3 = [number, number, number];
/** Objets vus du poste de conduite mais pas dans les rétroviseurs. */
export const LAYER_FRONT = 1;
export const EYE: V3 = [CAR.eyeX, CAR.eyeY, -CAR.driverSide];
/** Pare-brise, au milieu : bas et haut (x, hauteur). */
const GLASS_LOW = [2.14, 0.93], GLASS_TOP = [1.33, 1.4];
export type MirrorId = "left" | "center" | "right";

/** Position du pommeau dans la grille : colonne (−1 = marche arrière) et rangée (1 = avant). */
export const GATE: Record<Gear, [number, number]> = { [-1]: [-1, 1], 0: [1, 0], 1: [0, 1], 2: [0, -1], 3: [1, 1], 4: [1, -1], 5: [2, 1], 6: [2, -1] };

function box(w: number, h: number, d: number, mat: THREE.Material, at: V3, rot: V3 = [0, 0, 0]) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(...at);
  m.rotation.set(...rot);
  return m;
}
/** Boîte aux bords arrondis, dans le plan largeur × hauteur. */
function pad(w: number, h: number, d: number, r: number, mat: THREE.Material) {
  const s = new THREE.Shape(), x = w / 2 - r, y = h / 2 - r;
  s.absarc(x, y, r, 0, Math.PI / 2);
  s.absarc(-x, y, r, Math.PI / 2, Math.PI);
  s.absarc(-x, -y, r, Math.PI, Math.PI * 1.5);
  s.absarc(x, -y, r, Math.PI * 1.5, Math.PI * 2);
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2, curveSegments: 8 });
  g.translate(0, 0, -d / 2);
  return new THREE.Mesh(g, mat);
}
/**
 * Flèche jaune collée sur le pare-brise. Chaque point est pris sur le rayon qui va de l'œil à la ligne peinte sous l'axe
 * de la voiture : quand la voiture est centrée et droite, la flèche tombe exactement sur la ligne. `d` : mètres devant l'œil.
 */
function sticker(edge: number, away: number, mat: THREE.Material) {
  const [ex, ey, ez] = EYE, nx = GLASS_TOP[1] - GLASS_LOW[1], ny = GLASS_LOW[0] - GLASS_TOP[0];
  const at = (d: number, w: number): V3 => {
    const s = ((GLASS_LOW[0] - ex) * nx + (GLASS_LOW[1] - ey) * ny) / (d * nx - ey * ny);
    // `away` éloigne le contour de l'œil sans le déplacer à l'écran.
    return [ex + d * s * away, ey - ey * s * away, ez + (w - ez * s) * away];
  };
  const [low, neck, tip] = [8 - edge * 60, 11.4 - edge * 190, 17 + edge * 1300], half = 0.0062 + edge, wing = 0.0185 + edge * 2.1;
  const p = [at(low, -half), at(low, half), at(neck, half), at(neck, -half), at(neck, wing), at(tip, 0), at(neck, -wing)];
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([0, 1, 2, 0, 2, 3, 6, 4, 5].flatMap((i) => p[i]), 3));
  g.computeVertexNormals();
  return new THREE.Mesh(g, mat);
}
/** Barre entre deux points, section w (le long de z) × t. */
function strut(a: V3, b: V3, w: number, t: number, mat: THREE.Material) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), m = new THREE.Mesh(new THREE.BoxGeometry(t, d.length(), w), mat);
  m.position.copy(A).add(B).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  return m;
}
/** Surface tendue entre des sections : chacune est une liste de points, toutes de même longueur. */
function skin(sections: V3[][], mat: THREE.Material, flip = false) {
  const n = sections[0].length, pos = sections.flat(2), idx: number[] = [];
  for (let i = 1; i < sections.length; i++) for (let j = 1; j < n; j++) {
    const a = (i - 1) * n + j - 1, b = a + 1, c = a + n, d = c + 1;
    idx.push(...(flip ? [a, b, c, b, d, c] : [a, c, b, b, c, d]));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return new THREE.Mesh(g, mat);
}
/** Profil (x, hauteur) extrudé sur la largeur de la voiture. */
function profile(pts: [number, number][], z0: number, z1: number, mat: THREE.Material) {
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), { depth: z1 - z0, bevelEnabled: false });
  g.translate(0, 0, z0);
  return new THREE.Mesh(g, mat);
}
/** Groupe tourné vers le conducteur : x à sa droite, y vers le haut, z vers lui. `tilt` : inclinaison en arrière. */
function facing(at: V3, tilt: number, yaw = 0) {
  const g = new THREE.Group(), c = Math.cos(tilt), s = Math.sin(tilt);
  g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(s, c, 0), new THREE.Vector3(-c, s, 0)));
  g.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw));
  g.position.set(...at);
  return g;
}

export class Cabin {
  readonly group = new THREE.Group();
  /** Volant : tourne autour de son axe ; `hub` sert à placer la zone tactile. */
  readonly wheel = new THREE.Group();
  readonly hub: THREE.Group;
  readonly mirrors: Record<MirrorId, { camera: THREE.PerspectiveCamera; target: THREE.WebGLRenderTarget }>;
  private lever = new THREE.Group();
  private ring!: THREE.Mesh;
  private stalk = new THREE.Group();
  private pedals: Record<"clutch" | "brake" | "gas", THREE.Group>;
  private front: THREE.Group[] = [];
  private spin: THREE.Object3D[] = [];
  private roll = 0;
  private gx = 1;
  private gy = 0;
  private dial: CanvasRenderingContext2D;
  private dialTex: THREE.CanvasTexture;
  private dialAt = 0;
  private epbLamp: THREE.MeshBasicMaterial;
  private startLamp: THREE.MeshBasicMaterial;
  private flash: THREE.MeshBasicMaterial[] = [];
  private stopLamp: THREE.MeshBasicMaterial;

  constructor(hdr: boolean) {
    const { group } = this;
    const std = (color: string, roughness: number, metalness = 0, glow = "#000000") => new THREE.MeshStandardMaterial({ color, roughness, metalness, emissive: glow, side: THREE.DoubleSide });
    const red = std("#b3101c", 0.28, 0.25), black = std("#15171a", 0.55), rubber = std("#1a1b1d", 0.95), chrome = std("#d5d9dd", 0.25, 0.9);
    const soft = std("#2c2f34", 0.88, 0, "#0b0b0c"), softer = std("#3b3f45", 0.92, 0, "#0d0d0e"), roof = std("#c4c2bc", 0.95, 0, "#4a4945"), seat = std("#34373c", 0.95, 0, "#0d0d0e"), piano = std("#0c0d0f", 0.22, 0.3), glass = new THREE.MeshBasicMaterial({ color: "#9db4bd", transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide });
    const both = (f: (s: 1 | -1) => THREE.Object3D[]) => { group.add(...f(1), ...f(-1)); };
    const fore: THREE.Object3D[] = [];

    /* ── carrosserie ── */
    // x, demi-largeur maxi, demi-largeur et hauteur de la ceinture de caisse
    const st: [number, number, number, number][] = [[-0.785, 0.74, 0.7, 0.88], [-0.7, 0.86, 0.8, 0.99], [-0.35, 0.915, 0.85, 1.0], [0.3, 0.925, 0.865, 0.99], [1.2, 0.925, 0.865, 0.965], [2.1, 0.922, 0.86, 0.945], [2.7, 0.912, 0.84, 0.9], [3.15, 0.875, 0.8, 0.83], [3.42, 0.77, 0.7, 0.74], [3.565, 0.6, 0.56, 0.62]];
    both((s) => [skin(st.map(([x, w, bw, h]) => [[x, 0.2, s * (w - 0.09)], [x, 0.36, s * (w - 0.015)], [x, 0.6, s * w], [x, h - 0.14, s * (w - 0.012)], [x, h, s * bw]] as V3[]), red, s < 0)]);
    const hood = st.slice(5).map(([x, , bw, h], i) => [-1, -0.8, -0.45, 0, 0.45, 0.8, 1].map((k) => [x, h + [0.05, 0.05, 0.045, 0.03, 0.01][i] * (1 - k * k * 0.75) - (Math.abs(k) === 0.8 ? 0.006 : 0), k * bw] as V3));
    group.add(skin(hood, red));
    const cap = (x: number, w: number, h0: number, h1: number, mat: THREE.Material) => box(0.03, h1 - h0, w * 2, mat, [x, (h0 + h1) / 2, 0]);
    group.add(cap(3.55, 0.57, 0.22, 0.6, black), cap(-0.775, 0.7, 0.24, 0.88, red), box(0.02, 0.12, 0.52, std("#f5f5f0", 0.6), [-0.796, 0.56, 0]), box(0.02, 0.06, 1.3, piano, [-0.795, 0.8, 0]));
    both((s) => [
      box(0.05, 0.09, 0.34, std("#eef4f8", 0.15), [3.47, 0.63, s * 0.52], [0, s * 0.35, 0]),
      box(4.0, 0.13, 0.03, black, [1.4, 0.24, s * 0.86]),
      box(0.012, 0.005, 0.012, black, [0, 0, 0]),
      box(0.17, 0.022, 0.012, red, [1.62, 0.84, s * 0.93]),
      box(0.17, 0.022, 0.012, red, [0.62, 0.85, s * 0.93]),
      box(0.006, 0.62, 0.006, black, [0.94, 0.66, s * 0.926]),
    ]);
    // Roues : arche sombre, pneu, jante
    const arch = new THREE.CircleGeometry(0.375, 28), tyre = new THREE.CylinderGeometry(CAR.wheelR, CAR.wheelR, CAR.tyre, 28), rim = new THREE.CylinderGeometry(0.215, 0.215, CAR.tyre + 0.012, 20), spoke = new THREE.BoxGeometry(0.38, CAR.tyre + 0.02, 0.045);
    for (const x of [0, CAR.wheelbase]) for (const s of [1, -1]) {
      const a = new THREE.Mesh(arch, rubber);
      a.position.set(x, 0.33, s * 0.927);
      if (s < 0) a.rotation.y = Math.PI;
      const pivot = new THREE.Group(), w = new THREE.Group();
      const hubs = [new THREE.Mesh(tyre, rubber), new THREE.Mesh(rim, black), ...[0, 1, 2].map((k) => { const m = new THREE.Mesh(spoke, chrome); m.rotation.y = (k * Math.PI) / 3; return m; })];
      for (const m of hubs) w.add(m);
      w.rotation.x = Math.PI / 2;
      const roll = new THREE.Group();
      roll.add(w);
      pivot.add(roll);
      pivot.position.set(x, CAR.wheelR, s * (CAR.track / 2 + 0.05));
      this.spin.push(roll);
      if (x) this.front.push(pivot);
      group.add(a, pivot);
    }

    /* ── toit, montants, vitres ── */
    // Montant arrière percé de sa petite vitre fixe : on y voit entrer la barre juste avant de braquer au créneau.
    const quarter = (s: 1 | -1) => {
      const face = (a: V3, b: V3, c: V3, d: V3) => (u: number, v: number) => [0, 1, 2].map((i) => ((a[i] * (1 - v) + b[i] * v) * (1 - u) + (c[i] * (1 - v) + d[i] * v) * u) * (i === 2 ? s : 1)) as V3;
      const out = face([-0.02, 0.98, 0.858], [-0.18, 1.38, 0.61], [-0.7, 0.98, 0.79], [-0.36, 1.37, 0.59]), into = face([-0.02, 0.98, 0.83], [-0.18, 1.36, 0.585], [-0.66, 0.98, 0.76], [-0.36, 1.35, 0.565]);
      const [u0, u1, v0, v1] = [0.05, 0.72, 0.06, 0.87], ring = [[u0, v0], [u1, v0], [u1, v1], [u0, v1], [u0, v0]];
      const around = (p: typeof out, mat: THREE.Material) => [[0, u0, 0, 1], [u1, 1, 0, 1], [u0, u1, 0, v0], [u0, u1, v1, 1]].map(([a, b, c, d]) => skin([[p(a, c), p(a, d)], [p(b, c), p(b, d)]], mat));
      return [
        ...around(out, red), ...around(into, softer),
        skin(ring.map(([u, v]) => [out(u, v), into(u, v)]), rubber),
        ...ring.slice(1).map(([u, v], i) => strut(out(ring[i][0], ring[i][1]), out(u, v), 0.014, 0.016, black)),
        skin([[out(u0, v0), out(u0, v1)], [out(u1, v0), out(u1, v1)]], glass),
        strut(out(0, 0), out(0, 1), 0.024, 0.026, black),
      ];
    };
    const RF = 1.33, RB = -0.3; // bords avant et arrière du pavillon
    group.add(skin([RF, 0.9, 0.3, RB].map((x, i) => [-1, -0.6, 0, 0.6, 1].map((k) => [x, [1.425, 1.46, 1.455, 1.4][i] - k * k * 0.035, k * 0.6] as V3)), red, true));
    group.add(skin([RF, 0.9, 0.3, RB].map((x, i) => [-1, -0.6, 0, 0.6, 1].map((k) => [x, [1.395, 1.415, 1.41, 1.36][i] - k * k * 0.03, k * 0.6] as V3)), roof));
    both((s) => [
      strut([2.14, 0.93, s * 0.835], [RF, 1.4, s * 0.605], 0.04, 0.06, black),
      strut([2.09, 0.93, s * 0.812], [RF - 0.03, 1.385, s * 0.582], 0.026, 0.05, roof),
      strut([RF, 1.4, s * 0.605], [RB, 1.37, s * 0.6], 0.05, 0.05, black),
      strut([0.93, 0.95, s * 0.845], [0.8, 1.41, s * 0.61], 0.05, 0.11, black),
      ...quarter(s),
      // vitres latérales
      skin([[[2.0, 0.96, s * 0.85], [RF, 1.38, s * 0.605]], [[0.93, 0.97, s * 0.855], [0.8, 1.4, s * 0.605]]], glass),
      skin([[[0.9, 0.97, s * 0.855], [0.78, 1.4, s * 0.605]], [[-0.02, 0.98, s * 0.855], [-0.16, 1.38, s * 0.605]]], glass),
    ]);
    group.add(strut([RF, 1.405, -0.6], [RF, 1.405, 0.6], 0.05, 0.05, black), strut([RB - 0.05, 1.375, -0.58], [RB - 0.05, 1.375, 0.58], 0.05, 0.06, black), strut([-0.68, 0.98, -0.77], [-0.68, 0.98, 0.77], 0.09, 0.05, red));

    // flèche jaune du moniteur, à garder sur la ligne blanche
    const flat = (color: string) => new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, toneMapped: false });
    fore.push(sticker(0.0016, 1.01, flat("#2a2100")), sticker(0, 1, flat("#ffd60a")));

    /* ── habitacle ── */
    // portes : garniture, appui, accoudoir, poignée
    both((s) => [
      profile([[2.42, 0.24], [2.42, 0.9], [2.1, 0.935], [1.9, 0.955], [0.93, 0.965], [-0.3, 0.975], [-0.7, 0.975], [-0.7, 0.24]], s > 0 ? 0.77 : -0.845, s > 0 ? 0.845 : -0.77, soft),
      box(0.012, 0.6, 0.012, rubber, [0.92, 0.66, s * 0.768]),
      box(0.86, 0.62, 0.2, softer, [0, 0.5, s * 0.7]),
      box(0.72, 0.05, 0.09, softer, [1.45, 0.72, s * 0.735]),
      box(0.16, 0.025, 0.02, chrome, [1.72, 0.8, s * 0.762]),
      box(0.9, 0.012, 0.008, chrome, [1.5, 0.86, s * 0.766]),
      box(0.12, 0.02, 0.05, piano, [1.62, 0.75, s * 0.735]),
    ]);
    group.add(box(0.03, 0.72, 1.56, softer, [-0.71, 0.62, 0]), box(3.1, 0.04, 1.55, rubber, [0.85, 0.27, 0]), box(0.05, 0.6, 1.6, rubber, [2.36, 0.55, 0]));
    // planche de bord en pente, bandeau, casquette du combiné
    fore.push(
      profile([[2.38, 0.915], [2.12, 0.955], [1.98, 0.95], [1.88, 0.905], [1.86, 0.84], [1.9, 0.74], [2.02, 0.55], [2.38, 0.5]], -0.78, 0.78, soft),
      box(0.012, 0.028, 0.86, std("#6d7278", 0.45, 0.5), [1.868, 0.865, 0.33]),
      box(0.012, 0.05, 0.3, piano, [1.862, 0.815, 0.6]),
      box(0.3, 0.012, 1.3, rubber, [2.3, 0.945, 0]),
      // essuie-glaces
      strut([2.36, 0.965, -0.7], [2.3, 0.985, -0.1], 0.02, 0.012, rubber),
      strut([2.36, 0.965, -0.05], [2.3, 0.985, 0.52], 0.02, 0.012, rubber),
    );
    {
      const hood2 = facing([1.985, 0.985, -CAR.driverSide], 0.3), shell = pad(0.385, 0.128, 0.07, 0.03, black);
      shell.position.z = -0.04;
      hood2.add(shell);
      const tex = canvasTexture(640, 200, (c) => { c.fillStyle = "#07090c"; c.fillRect(0, 0, 640, 200); });
      this.dialTex = tex;
      this.dial = (tex.image as HTMLCanvasElement).getContext("2d")!;
      const face = new THREE.Mesh(new THREE.PlaneGeometry(0.352, 0.11), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
      face.position.z = 0.0002;
      hood2.add(face);
      const visor = pad(0.4, 0.014, 0.1, 0.006, black);
      visor.position.set(0, 0.066, -0.005);
      hood2.add(visor);
      fore.push(hood2);
    }
    {
      // écran central, tourné vers le conducteur, et ses touches
      const g = facing([1.845, 0.875, 0.03], 0.22, -0.16), frame = pad(0.27, 0.135, 0.016, 0.01, piano);
      const map = canvasTexture(512, 256, (c) => {
        const k = c.createLinearGradient(0, 0, 512, 256);
        k.addColorStop(0, "#0d2233");
        k.addColorStop(1, "#071018");
        c.fillStyle = k;
        c.fillRect(0, 0, 512, 256);
        c.fillStyle = "#eaf4fb";
        c.font = "600 74px system-ui, sans-serif";
        c.fillText("09:30", 34, 112);
        c.font = "500 26px system-ui, sans-serif";
        c.fillStyle = "#8fb2c6";
        c.fillText("21 °C", 36, 156);
        c.fillStyle = "#12b0d8";
        for (let i = 0; i < 3; i++) { c.beginPath(); c.roundRect(300, 40 + i * 62, 176, 46, 10); c.globalAlpha = 0.22 + i * 0.05; c.fill(); }
        c.globalAlpha = 1;
      });
      const face = new THREE.Mesh(new THREE.PlaneGeometry(0.25, 0.117), new THREE.MeshBasicMaterial({ map, toneMapped: false }));
      face.position.z = 0.0135;
      g.add(frame, face);
      fore.push(g, box(0.03, 0.022, 0.24, piano, [1.853, 0.785, 0.03], [0, 0, 0.3]));
    }
    // aérateurs
    for (const z of [-0.66, 0.32, 0.68]) fore.push(box(0.012, 0.035, 0.15, rubber, [1.872, 0.9, z]));
    // console centrale
    fore.push(profile([[1.98, 0.62], [1.86, 0.7], [1.72, 0.64], [1.3, 0.575], [0.95, 0.6], [0.7, 0.6], [0.7, 0.28], [1.98, 0.28]], -0.115, 0.115, soft), box(0.44, 0.008, 0.19, piano, [1.5, 0.612, 0], [0, 0, 0.155]));
    group.add(box(0.34, 0.07, 0.18, softer, [0.87, 0.64, 0]));
    // START/STOP et frein de stationnement
    this.startLamp = new THREE.MeshBasicMaterial({ color: "#ffffff" });
    this.epbLamp = new THREE.MeshBasicMaterial({ color: "#ff3b30" });
    {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.012, 24), chrome), l = new THREE.Mesh(new THREE.TorusGeometry(0.014, 0.0016, 8, 24), this.startLamp);
      b.position.set(1.735, 0.655, -0.075);
      l.position.set(1.734, 0.6625, -0.075);
      l.rotation.x = -Math.PI / 2;
      fore.push(b, l, box(0.045, 0.014, 0.03, chrome, [1.36, 0.598, -0.06], [0, 0, 0.155]), box(0.008, 0.002, 0.008, this.epbLamp, [1.385, 0.61, -0.06]));
    }
    // levier : soufflet, tige, bague, pommeau
    {
      const boot = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.07, 16, 1, true), softer), rod = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.008, 0.11, 10), chrome), knob = new THREE.Mesh(new THREE.SphereGeometry(0.026, 18, 14), piano), top = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.003, 20), chrome);
      this.ring = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.02, 0.016, 18), chrome);
      boot.position.y = 0.03;
      rod.position.y = 0.085;
      this.ring.position.y = 0.122;
      knob.position.y = 0.152;
      knob.scale.y = 1.12;
      top.position.y = 0.181;
      this.lever.add(boot, rod, this.ring, knob, top);
      this.lever.position.set(1.545, 0.622, 0);
      fore.push(this.lever);
    }
    // pédales
    const pedal = (z: number, w: number, h: number) => {
      const g = new THREE.Group(), plate = pad(w, h, 0.012, 0.012, chrome);
      plate.rotation.set(0, -Math.PI / 2, 0);
      plate.position.set(-0.02, -0.3, 0);
      g.add(strut([0, 0, 0], [0, -0.3, 0], 0.018, 0.02, black), plate);
      g.position.set(2.16, 0.52, z);
      fore.push(g);
      return g;
    };
    this.pedals = { clutch: pedal(-0.5, 0.07, 0.06), brake: pedal(-0.375, 0.075, 0.06), gas: pedal(-0.24, 0.045, 0.13) };
    // sièges
    const chair = (x: number, z: number, w: number, h: number, back = 0.13, rest = 0.13) => {
      const b = pad(w, h, back, 0.07, seat), r = pad(0.26, 0.17, 0.09, 0.05, seat), q = box(0.5, 0.15, w, seat, [x + 0.27, 0.42, z]);
      b.rotation.set(0, -Math.PI / 2, 0);
      b.position.set(x, 0.48 + h / 2, z);
      r.rotation.copy(b.rotation);
      r.position.set(x - 0.06, 0.48 + h + rest, z);
      return [b, r, q];
    };
    // Siège passager un peu avancé et appuis-tête arrière baissés : la vue vers les vitres arrière droites reste dégagée.
    group.add(...chair(1.03, 0.38, 0.48, 0.54), ...chair(-0.12, 0.42, 0.44, 0.46, 0.13, 0.075), ...chair(-0.12, -0.42, 0.44, 0.46, 0.13, 0.075), box(0.13, 0.44, 0.4, seat, [-0.12, 0.7, 0]), box(0.5, 0.15, 1.3, seat, [0.15, 0.42, 0]), box(0.5, 0.03, 1.4, softer, [-0.42, 0.94, 0]));
    group.add(box(0.5, 0.15, 0.48, seat, [1.15, 0.42, -0.37]), box(0.13, 0.42, 0.46, seat, [0.84, 0.68, -0.37]));

    /* ── volant ── */
    this.hub = facing([1.715, 0.835, -CAR.driverSide], 0.42);
    {
      const rx = 0.176, ry = 0.165, pts = Array.from({ length: 48 }, (_, i) => {
        const a = (i / 48) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), e = 0.86; // cercle aplati en haut et en bas
        return new THREE.Vector3(rx * Math.sign(c) * Math.abs(c) ** e, ry * Math.sign(s) * Math.abs(s) ** (s < 0 ? 0.72 : 0.84), 0);
      });
      const rimG = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 96, 0.0155, 12, true), w = this.wheel;
      w.add(new THREE.Mesh(rimG, std("#1b1d20", 0.62)));
      const hubPad = pad(0.15, 0.125, 0.03, 0.045, soft);
      hubPad.position.z = 0.004;
      const plate = pad(0.32, 0.055, 0.012, 0.02, piano), foot = pad(0.075, 0.1, 0.012, 0.02, std("#8d9298", 0.35, 0.8));
      plate.position.set(0, -0.012, -0.012);
      foot.position.set(0, -0.105, -0.012);
      w.add(hubPad, plate, foot);
      // repère du haut du volant, pour voir s'il est droit
      const stripe = box(0.014, 0.034, 0.034, std("#c8102e", 0.6), [0, ry, 0]);
      w.add(stripe);
      for (const s of [-1, 1]) for (const k of [-1, 1]) {
        const b = pad(0.034, 0.015, 0.008, 0.005, softer);
        b.position.set(s * 0.108, -0.012 + k * 0.012, 0.0);
        w.add(b);
      }
      const column = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.16, 16), black);
      column.rotation.x = Math.PI / 2;
      column.position.z = -0.1;
      // commodos : clignotants à gauche, essuie-glaces à droite
      const left = box(0.15, 0.016, 0.02, black, [-0.115, 0.04, 0]);
      this.stalk.add(left);
      this.stalk.position.z = -0.055;
      this.hub.add(w, column, this.stalk, box(0.15, 0.016, 0.02, black, [0.115, 0.04, -0.055]));
      fore.push(this.hub);
    }

    /* ── rétroviseurs ── */
    const type = hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;
    const make = (w: number, h: number, fov: number, at: V3, look: V3) => {
      const target = new THREE.WebGLRenderTarget(w, h, { type, samples: 2 }), camera = new THREE.PerspectiveCamera(fov, w / h, 0.05, 260);
      camera.position.set(...at);
      camera.up.set(0, 1, 0);
      // lookAt attend des coordonnées du monde : le groupe est encore à l'origine.
      camera.lookAt(...look);
      camera.userData.aim = look;
      group.add(camera);
      return { camera, target };
    };
    this.mirrors = {
      left: make(320, 216, 40, [1.93, 1.0, -0.985], [-4, -0.45, -2.1]),
      center: make(448, 128, 17, [1.42, 1.3, -0.03], [-6, 0.86, 0.12]),
      right: make(320, 216, 40, [1.93, 1.0, 0.985], [-4, -0.45, 2.1]),
    };
    const glassOf = (id: MirrorId, w: number, h: number) => {
      const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i)); // un miroir inverse gauche et droite
      return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: this.mirrors[id].target.texture }));
    };
    for (const s of [-1, 1] as const) {
      const g = facing([1.94, 1.0, s * 0.955], 0.03, s < 0 ? 0.42 : -0.5), shell = pad(0.19, 0.135, 0.07, 0.035, red), edge = pad(0.182, 0.127, 0.01, 0.032, black), m = glassOf(s < 0 ? "left" : "right", 0.164, 0.111);
      shell.position.z = -0.045;
      edge.position.z = -0.004;
      m.position.z = 0.0062;
      g.add(shell, edge, m);
      fore.push(g, strut([1.99, 0.93, s * 0.84], [1.99, 0.95, s * 0.93], 0.05, 0.05, black));
    }
    {
      const g = facing([1.5, 1.285, 0], -0.12, -0.42), shell = pad(0.245, 0.068, 0.022, 0.028, black), m = glassOf("center", 0.226, 0.054);
      shell.position.z = -0.014;
      m.position.z = 0.0022;
      g.add(shell, m);
      fore.push(g, strut([1.52, 1.3, 0], [1.56, 1.38, 0], 0.02, 0.02, black), box(0.22, 0.012, 0.42, roof, [1.36, 1.365, -0.32], [0, 0, 0.26]), box(0.22, 0.012, 0.42, roof, [1.36, 1.365, 0.32], [0, 0, 0.26]));
    }

    /* ── feux ── */
    this.stopLamp = new THREE.MeshBasicMaterial({ color: "#5c0a10" });
    both((s) => {
      const m = new THREE.MeshBasicMaterial({ color: "#7a4a12" });
      this.flash.push(m);
      return [box(0.02, 0.06, 0.2, this.stopLamp, [-0.79, 0.82, s * 0.56]), box(0.03, 0.04, 0.12, m, [3.4, 0.55, s * 0.68]), box(0.02, 0.05, 0.1, m, [-0.785, 0.74, s * 0.6])];
    });

    for (const o of fore) {
      o.traverse((k) => k.layers.set(LAYER_FRONT));
      group.add(o);
    }
    // Seule la carrosserie porte une ombre ; l'intérieur reste clair et lisible.
    group.traverse((o) => { if (o instanceof THREE.Mesh && o.material === red) o.castShadow = true; });
    bake(group, new Set<THREE.Object3D>([this.wheel, this.lever, this.ring, this.stalk, ...Object.values(this.pedals), ...this.front, ...this.spin]));
  }

  /** Rétroviseurs extérieurs baissés vers les roues arrière (marche arrière, créneau). */
  tilt(down: boolean) {
    for (const id of ["left", "right"] as const) {
      const c = this.mirrors[id].camera, [x, y, z] = c.userData.aim as V3;
      const m = new THREE.Matrix4().lookAt(c.position, new THREE.Vector3(x, down ? y - 2.6 : y, z), new THREE.Vector3(0, 1, 0));
      c.quaternion.setFromRotationMatrix(m);
    }
  }

  update(dt: number, car: Car, view: { time: number; ringUp: boolean; knob: [number, number] | null }) {
    this.wheel.rotation.z = car.wheel;
    for (const p of this.front) p.rotation.y = car.steer;
    this.roll -= (car.v * dt) / CAR.wheelR;
    for (const s of this.spin) s.rotation.z = this.roll;
    // levier : suit le doigt, sinon le rapport engagé
    const [tx, ty] = view.knob ?? GATE[car.gear], k = Math.min(1, dt * 18);
    this.gx += (tx - this.gx) * k;
    this.gy += (ty - this.gy) * k;
    this.lever.rotation.set((this.gx - 1) * 0.16, 0, -this.gy * 0.24);
    this.ring.position.y = view.ringUp ? 0.131 : 0.122;
    this.pedals.clutch.rotation.z = car.clutch * 0.42;
    this.pedals.brake.rotation.z = car.brake * 0.26;
    this.pedals.gas.rotation.z = car.gas * 0.24;
    this.stalk.rotation.z = car.blinker === "left" ? 0.14 : car.blinker === "right" ? -0.14 : 0;
    const on = view.time % 0.72 < 0.36, L = car.blinker === "left" || car.blinker === "hazard", R = car.blinker === "right" || car.blinker === "hazard";
    this.flash[0].color.set(R && on ? "#ffa51f" : "#7a4a12");
    this.flash[1].color.set(L && on ? "#ffa51f" : "#7a4a12");
    this.stopLamp.color.set(car.brake > 0.05 ? "#ff2a2a" : "#5c0a10");
    this.epbLamp.color.set(car.epb ? "#ff3b30" : "#33363a");
    this.startLamp.color.set(car.running ? "#7fe3a1" : "#ffffff");
    this.dialAt += dt;
    if (this.dialAt > 0.07) {
      this.dialAt = 0;
      this.drawDial(car, on, L, R);
    }
  }

  /** Combiné numérique : vitesse à gauche, compte-tours à droite, rapport et témoins au centre. */
  private drawDial(car: Car, on: boolean, L: boolean, R: boolean) {
    const c = this.dial, live = car.running || car.cranking > 0 || car.stalled;
    c.fillStyle = "#07090c";
    c.fillRect(0, 0, 640, 200);
    c.textAlign = "center";
    const gauge = (x: number, f: number, value: string, unit: string, color: string) => {
      c.lineWidth = 12;
      c.strokeStyle = "#1c2730";
      c.beginPath();
      c.arc(x, 112, 78, Math.PI * 0.8, Math.PI * 2.2);
      c.stroke();
      c.strokeStyle = color;
      c.beginPath();
      c.arc(x, 112, 78, Math.PI * 0.8, Math.PI * (0.8 + 1.4 * Math.min(1, Math.max(0.004, f))));
      c.stroke();
      c.fillStyle = "#f4f8fb";
      c.font = "700 58px system-ui, sans-serif";
      c.fillText(value, x, 128);
      c.font = "500 20px system-ui, sans-serif";
      c.fillStyle = "#8ba1ae";
      c.fillText(unit, x, 160);
    };
    gauge(128, car.kmh / 60, String(Math.round(car.kmh)), "km/h", "#18b4e0");
    const rpm = Math.round(car.rpm / 50) * 50;
    gauge(512, car.rpm / 5000, String(rpm), "tr/min", rpm > 4200 ? "#ff4a3d" : rpm && rpm < 650 ? "#ffb21a" : "#18b4e0");
    c.fillStyle = "#f4f8fb";
    c.font = "800 84px system-ui, sans-serif";
    c.fillText(car.gear === -1 ? "R" : car.gear === 0 ? "N" : String(car.gear), 320, 132);
    const arrow = (x: number, s: number, lit: boolean) => {
      c.fillStyle = lit ? "#2fe07a" : "#16221c";
      c.beginPath();
      c.moveTo(x + s * 22, 30);
      c.lineTo(x, 12);
      c.lineTo(x, 48);
      c.fill();
    };
    arrow(262, -1, L && on);
    arrow(378, 1, R && on);
    if (car.epb) {
      c.strokeStyle = c.fillStyle = "#ff4a3d";
      c.lineWidth = 4;
      c.beginPath();
      c.arc(320, 30, 15, 0, 7);
      c.stroke();
      c.font = "800 21px system-ui, sans-serif";
      c.fillText("P", 320, 38);
    }
    c.font = "700 22px system-ui, sans-serif";
    if (!car.running) {
      c.fillStyle = car.stalled ? "#ffb21a" : "#8ba1ae";
      c.fillText(car.cranking > 0 ? "START" : car.stalled ? "STOP" : live ? "" : "OFF", 320, 178);
    }
    this.dialTex.needsUpdate = true;
  }
}
