/** Affichage : rendu du terrain et de la voiture, regard du conducteur, rétroviseurs. */
import * as THREE from "three";
import { Cabin, EYE, LAYER_FRONT, type MirrorId } from "./cabin";
import type { Car } from "./car";
import type { Plan } from "./plan";
import { HAZE, KERB_H } from "./place";
import { World, dispose } from "./world";

export type Look = "front" | "left" | "right" | "back" | "quarter";
export type Camera = "driver" | "map" | "behind" | "top";
/** Regard au repos : un peu à droite du volant, pour voir la console et le côté du trottoir. */
const BASE = { yaw: -0.17, pitch: -0.2 };
/** « quarter » : par-dessus l'épaule droite, vers la vitre arrière et la petite vitre du montant (repère du créneau). */
const LOOKS: Record<Look, { yaw: number; pitch: number }> = { quarter: { yaw: -2.36, pitch: -0.1 }, front: BASE, left: { yaw: 1.4, pitch: -0.3 }, right: { yaw: -1.12, pitch: -0.16 }, back: { yaw: -2.72, pitch: -0.1 } };
export interface Rect { x: number; y: number; w: number; h: number }

export class View {
  readonly world: World;
  readonly cabin: Cabin;
  camera: Camera = "driver";
  /** Rétroviseurs agrandis : leur place à l'écran, en pixels CSS depuis le haut à gauche. */
  insets: Partial<Record<MirrorId, Rect>> = {};
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private body = new THREE.Group();
  private eye = new THREE.PerspectiveCamera(58, 2, 0.04, 260);
  private out = new THREE.PerspectiveCamera(50, 2, 0.2, 260);
  private flat = new THREE.OrthographicCamera(0, 1, 1, 0, -1, 1);
  private flatScene = new THREE.Scene();
  private quads: Record<MirrorId, THREE.Mesh>;
  private sun = new THREE.DirectionalLight("#fff2da", 2.7);
  private env: THREE.WebGLRenderTarget;
  private yaw = BASE.yaw;
  private pitch = BASE.pitch;
  private aim = { ...BASE };
  /** Attention portée sur la petite vitre : le champ se resserre un peu. */
  private focus = 1;
  private focusTo = 1;
  private fov = 58;
  private heave = 0;
  private lean = 0;
  private nod = 0;
  private time = 0;
  private frame = 0;
  private w = 1;
  private h = 1;
  private ratio: number;
  private slow = 0;
  private area: Plan["bounds"];

  constructor(canvas: HTMLCanvasElement, plan: Plan) {
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" }));
    this.ratio = Math.min(window.devicePixelRatio || 1, 1.75);
    r.toneMapping = THREE.NeutralToneMapping;
    r.toneMappingExposure = 1.02;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    this.scene.fog = new THREE.Fog(HAZE, 70, 230);

    // Reflets de la peinture et du métal : un ciel et un sol simplifiés, calculés une fois.
    const e = new THREE.Scene(), sky = new THREE.Mesh(new THREE.SphereGeometry(10, 16, 12), new THREE.MeshBasicMaterial({ color: "#a9cbe3", side: THREE.BackSide })), soil = new THREE.Mesh(new THREE.CircleGeometry(10, 24), new THREE.MeshBasicMaterial({ color: "#6f6a62" })), lamp = new THREE.Mesh(new THREE.SphereGeometry(1.6, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(7, 6.4, 5.4) }));
    soil.rotation.x = -Math.PI / 2;
    soil.position.y = -1;
    lamp.position.set(-4, 6.5, 3);
    e.add(sky, soil, lamp);
    const pm = new THREE.PMREMGenerator(r);
    this.env = pm.fromScene(e, 0.02);
    pm.dispose();
    dispose(e);
    this.scene.environment = this.env.texture;
    this.scene.environmentIntensity = 0.75;

    this.area = plan.bounds;
    this.world = new World(plan);
    this.cabin = new Cabin(r.extensions.has("EXT_color_buffer_float") || r.extensions.has("EXT_color_buffer_half_float"));
    this.body.add(this.cabin.group);
    this.cabin.group.add(this.eye);
    this.eye.rotation.order = "YXZ";
    this.eye.layers.enable(LAYER_FRONT);
    this.out.layers.enable(LAYER_FRONT);
    this.scene.add(this.world.group, this.body, new THREE.HemisphereLight("#dbeaf4", "#8a8174", 1.5));

    const s = this.sun;
    s.castShadow = true;
    s.shadow.mapSize.set(1024, 1024);
    Object.assign(s.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 60 });
    s.shadow.bias = -0.0006;
    s.shadow.normalBias = 0.03;
    s.layers.enable(LAYER_FRONT);
    this.scene.add(s, s.target);

    const quad = (id: MirrorId) => {
      const g = new THREE.PlaneGeometry(1, 1), uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i));
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: this.cabin.mirrors[id].target.texture, depthTest: false }));
      this.flatScene.add(m);
      return m;
    };
    this.quads = { left: quad("left"), center: quad("center"), right: quad("right") };
  }

  /** Étiquettes des places, absentes des rétroviseurs. */
  label(plan: Plan, lang: 0 | 1) {
    this.world.label(plan, lang);
    this.world.tags.traverse((o) => o.layers.set(LAYER_FRONT));
  }
  resize(w: number, h: number) {
    if (w < 2 || h < 2) return;
    this.w = w;
    this.h = h;
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(w, h, false);
    for (const c of [this.eye, this.out]) c.aspect = w / h;
    // Écran très allongé : on garde le champ de vision horizontal sous 104°.
    this.fov = Math.min(60, (2 * Math.atan(Math.tan((104 * Math.PI) / 360) / (w / h)) * 180) / Math.PI);
    this.eye.fov = this.fov * this.focus;
    this.eye.updateProjectionMatrix();
    this.out.updateProjectionMatrix();
    this.flat.right = w;
    this.flat.top = h;
    this.flat.updateProjectionMatrix();
  }

  /** Tourne la tête vers un côté. */
  look(to: Look) {
    this.aim = { ...LOOKS[to] };
    this.focusTo = to === "quarter" ? 0.66 : 1;
  }
  /** Fait glisser le regard (pixels). */
  drag(dx: number, dy: number) {
    const k = (this.eye.fov * Math.PI) / 180 / this.h;
    this.aim.yaw = Math.min(2.8, Math.max(-2.85, this.aim.yaw + dx * k));
    this.aim.pitch = Math.min(0.5, Math.max(-1.15, this.aim.pitch + dy * k));
    this.yaw = this.aim.yaw;
    this.pitch = this.aim.pitch;
  }
  get lookingFront() { return Math.abs(this.aim.yaw - BASE.yaw) < 0.3 && Math.abs(this.aim.pitch - BASE.pitch) < 0.3; }

  /** Centre et rayon du volant à l'écran (pixels CSS), ou null s'il n'est pas visible. */
  wheelCircle(): { x: number; y: number; r: number } | null {
    if (this.camera !== "driver") return null;
    const c = new THREE.Vector3(), e = new THREE.Vector3(0, 0.17, 0);
    this.cabin.hub.getWorldPosition(c);
    this.cabin.hub.localToWorld(e);
    c.project(this.eye);
    e.project(this.eye);
    if (c.z > 1) return null;
    const X = (v: THREE.Vector3) => ((v.x + 1) / 2) * this.w, Y = (v: THREE.Vector3) => ((1 - v.y) / 2) * this.h;
    return { x: X(c), y: Y(c), r: Math.hypot(X(e) - X(c), Y(e) - Y(c)) };
  }

  render(dt: number, car: Car, state: { onKerb: boolean[]; ringUp: boolean; knob: [number, number] | null }) {
    const { body, cabin } = this;
    this.time += dt;
    this.world.update(dt);

    /* caisse : assiette au freinage, roulis sur un trottoir, secousse du calage, vibration du ralenti */
    const [fl, fr, rl, rr] = state.onKerb.map((v) => (v ? KERB_H : 0)), k = Math.min(1, dt * 9);
    this.heave += ((fl + fr + rl + rr) / 4 - this.heave) * k;
    this.lean += ((fl + rl - fr - rr) / 2 / car.dim.track - this.lean) * k;
    this.nod += (Math.max(-0.02, Math.min(0.02, car.acc * 0.0045)) + (fl + fr - rl - rr) / 2 / car.dim.wheelbase - this.nod) * k;
    const jolt = car.shake * Math.sin(this.time * 46) * 0.011, hum = car.running ? Math.sin(this.time * 71) * 0.00035 * (car.rpm < 700 ? 6 : 1) : 0;
    body.position.set(car.x, this.heave + hum, -car.y);
    body.rotation.set(0, car.a, 0);
    cabin.group.rotation.set(-this.lean, 0, this.nod + jolt);
    cabin.update(dt, car, { time: this.time, ringUp: state.ringUp, knob: state.knob });

    /* soleil et ombres centrés sur la voiture */
    this.sun.target.position.set(car.x, 0, -car.y);
    this.sun.position.set(car.x - 13, 24, -car.y + 10);

    /* tête : elle se penche vers la vitre quand le regard tourne */
    const t = Math.min(1, dt * 9);
    this.yaw += (this.aim.yaw - this.yaw) * t;
    this.pitch += (this.aim.pitch - this.pitch) * t;
    if (Math.abs(this.focusTo - this.focus) > 0.001) {
      this.focus += (this.focusTo - this.focus) * t;
      this.eye.fov = this.fov * this.focus;
      this.eye.updateProjectionMatrix();
    }
    const y = this.yaw, side = Math.max(0, Math.sin(y)) * 0.13, back = Math.max(0, -Math.cos(y));
    this.eye.position.set(EYE[0] + side * 0.4 - back * 0.1, EYE[1] + side * 0.35 + back * 0.03, EYE[2] - side + back * 0.2);
    this.eye.rotation.set(this.pitch, -Math.PI / 2 + y, 0);
    if (this.camera === "top") {
      this.out.up.set(Math.cos(car.a), 0, -Math.sin(car.a));
      this.out.position.set(car.x + Math.cos(car.a) * 1.4, 15, -(car.y + Math.sin(car.a) * 1.4));
      this.out.lookAt(this.out.position.x, 0, this.out.position.z);
    } else if (this.camera === "map") {
      // Tout le terrain, dans le sens du dessin du candidat : le trottoir en bas, la rue du créneau puis le garage vers la droite.
      const { x0, x1, y0, y1 } = this.area, tan = Math.tan((this.out.fov * Math.PI) / 360), span = Math.max((x1 - x0) / 0.78, (y1 - y0) / this.out.aspect, 46), x = x0 + span * 0.38;
      this.out.up.set(-1, 0, 0);
      this.out.position.set(x, span / 2 / tan, -(y0 + y1) / 2);
      this.out.lookAt(x, 0, -(y0 + y1) / 2);
    } else if (this.camera === "behind") {
      this.out.up.set(0, 1, 0);
      this.out.position.set(car.x - Math.cos(car.a) * 5.2, 3.5, -(car.y - Math.sin(car.a) * 5.2));
      this.out.lookAt(car.x + Math.cos(car.a) * 2.5, 0.6, -(car.y + Math.sin(car.a) * 2.5));
    }

    this.world.flat(this.camera === "map");
    const r = this.renderer, ids: MirrorId[] = ["right", "left", "center"];
    this.scene.updateMatrixWorld();
    // Un rétroviseur par image : chacun est rafraîchi une fois sur trois.
    if (this.camera === "driver") {
      const m = cabin.mirrors[ids[this.frame % 3]];
      r.shadowMap.autoUpdate = false;
      r.setRenderTarget(m.target);
      r.render(this.scene, m.camera);
      r.setRenderTarget(null);
    }
    r.shadowMap.autoUpdate = true;
    this.frame++;
    r.render(this.scene, this.camera === "driver" ? this.eye : this.out);
    const shown = ids.filter((id) => this.insets[id]);
    for (const id of ids) this.quads[id].visible = !!this.insets[id];
    if (shown.length && this.camera === "driver") {
      for (const id of shown) {
        const q = this.insets[id]!, m = this.quads[id];
        m.position.set(q.x + q.w / 2, this.h - q.y - q.h / 2, 0);
        m.scale.set(q.w, q.h, 1);
      }
      r.autoClear = false;
      r.render(this.flatScene, this.flat);
      r.autoClear = true;
    }
    this.adapt(dt);
  }
  /** Téléphone lent : on baisse la finesse, puis les ombres, plutôt que de saccader. */
  private adapt(dt: number) {
    // 33 ms, c'est un écran bridé à 30 images par seconde (économie de batterie), pas un téléphone qui peine.
    this.slow = dt > 0.037 ? this.slow + dt : Math.max(0, this.slow - dt * 0.5);
    if (this.slow < 2.5) return;
    this.slow = 0;
    if (this.ratio > 1) this.ratio = Math.max(1, this.ratio - 0.35);
    else if (this.renderer.shadowMap.enabled && this.sun.castShadow) this.sun.castShadow = false;
    else if (this.ratio > 0.7) this.ratio = 0.7;
    this.resize(this.w, this.h);
  }
  /** État du rendu, pour les essais. */
  get info() { return { ratio: this.ratio, shadows: this.sun.castShadow, calls: this.renderer.info.render.calls, triangles: this.renderer.info.render.triangles }; }

  dispose() {
    dispose(this.scene);
    dispose(this.flatScene);
    for (const m of Object.values(this.cabin.mirrors)) m.target.dispose();
    this.env.dispose();
    this.renderer.dispose();
  }
}
