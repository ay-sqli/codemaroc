/**
 * La carte qui tourne : une route posée sur un petit globe.
 *
 * Le monde est décrit à plat : `s` = distance le long du parcours, `x` = écart à gauche ou à droite,
 * `y` = hauteur. Une seule fonction (`bend`) l'enroule sur une boule : faire défiler le parcours revient
 * à faire tourner la boule sous une caméra qui, elle, ne bouge jamais. Les décors sont des images dressées
 * face à la caméra ; leur pied suit le sol, donc ils sortent de derrière l'horizon par le toit.
 *
 * WebGL2 sans bibliothèque : le fichier reste léger et marche hors ligne.
 */

export type RGB = [number, number, number];
/** Couleurs du sol d'un lieu ; `tufts` = part des touffes d'herbe et des cailloux (0 à 1). */
export interface Soil {
  sand: RGB;
  sand2: RGB;
  grass: RGB;
  tufts: number;
}
export interface Tex {
  t: WebGLTexture;
  w: number;
  h: number;
}
/** Image dressée face à la caméra. Sans texture, elle est ignorée (pas encore chargée). */
export interface Standing {
  x: number;
  s: number;
  w: number;
  h: number;
  tex: Tex | null;
  y?: number;
  foot?: number;
  roll?: number;
  scale?: number;
  alpha?: number;
  flip?: boolean;
  /** Élément du jeu (panneau, taxi) : pas de brume et une lumière plus claire la nuit. */
  ui?: boolean;
  add?: boolean;
  night?: boolean;
}
/** Image posée à plat sur le sol. */
export interface Flat {
  x: number;
  s: number;
  w: number;
  l: number;
  tex: Tex | null;
  angle?: number;
  alpha?: number;
  add?: boolean;
  night?: boolean;
}
export interface Light {
  tint: RGB;
  ui: RGB;
  haze: RGB;
  night: number;
}
type Source = HTMLImageElement | HTMLCanvasElement;
export interface GlobeOptions {
  /** Début et fin de la route. */
  ends: [number, number];
  /** Limites du défilement. */
  range: [number, number];
  /** Hauteur de l'horizon (0 = haut de l'écran, 1 = bas). */
  horizon: (w: number, h: number) => number;
  /** Sols de part et d'autre de la frontière la plus proche du point regardé. */
  soil: (focus: number) => { from: Soil; to: Soil; border: number };
  paused?: () => boolean;
  busy?: () => boolean;
  onFrame?: (api: Globe, now: number, dt: number) => void;
}
export interface Projected {
  x: number;
  y: number;
  ny: number;
  a: number;
  scale: number;
}

const R = 1050; // rayon dans le sens de la route
const RX = 1250; // rayon sur les côtés
const GROUND = { x: 1500, back: 620, ahead: 1500, cols: 48, rows: 84 };
const FOV = (25 * Math.PI) / 180;
export const ROAD_HALF = 66;
const NEAR = 200;
const FAR = 6000;

/** Tracé de la route (la même formule existe dans le shader : garder les deux identiques). */
export const roadX = (s: number) => 60 * Math.sin(s / 262) + 24 * Math.sin(s / 121 + 1.3);
export const roadSlope = (s: number) => (60 / 262) * Math.cos(s / 262) + (24 / 121) * Math.cos(s / 121 + 1.3);

const COMMON = `#version 300 es
precision highp float;
uniform float uFocus, uCamX, uDist, uShift;
uniform vec2 uPitch;   // sin, cos
uniform vec4 uProj;    // Fx, Fy, A, B
float roadX(float s){ return 60.0*sin(s/262.0) + 24.0*sin(s/121.0+1.3); }
float roadSlope(float s){ return 60.0/262.0*cos(s/262.0) + 24.0/121.0*cos(s/121.0+1.3); }
// monde à plat -> boule
vec3 bend(float x, float s, float y, out float a, out float b){
  a = (s - uFocus) / ${R.toFixed(1)};
  b = clamp((x - uCamX) / ${RX.toFixed(1)}, -1.35, 1.35);
  float h = (${RX.toFixed(1)} + y) * cos(b) - ${RX.toFixed(1)};
  float r = ${R.toFixed(1)} + h;
  return vec3((${RX.toFixed(1)} + y) * sin(b), r * cos(a) - ${R.toFixed(1)}, -r * sin(a));
}
// boule -> vue (x, y, profondeur)
vec3 toView(vec3 p){
  vec3 c = vec3(0.0, uDist * uPitch.x, uDist * uPitch.y);
  vec3 d = p - c;
  return vec3(d.x, d.y * uPitch.y - d.z * uPitch.x, -d.y * uPitch.x - d.z * uPitch.y);
}
// bias rapproche la profondeur sans déplacer l'image : le sol devant un décor ne lui mange pas le pied
vec4 toClip(vec3 v, float bias){
  float w = v.z, wb = max(1.0, w - bias);
  return vec4(v.x * uProj.x, v.y * uProj.y + uShift * w, (uProj.z * wb + uProj.w) / wb * w, w);
}`;

const GROUND_VS = `${COMMON}
in vec2 aPos;          // x, distance devant le point regardé
out vec2 vWorld; out float vA; out float vRoad;
void main(){
  float s = aPos.y + uFocus, a, b;
  float x = aPos.x + uCamX;
  vWorld = vec2(x, s); vRoad = x - roadX(s);
  gl_Position = toClip(toView(bend(x, s, 0.0, a, b)), 0.0);
  vA = a;
}`;

const NOISE = `
float hash(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }`;

const GROUND_FS = `#version 300 es
precision highp float;
uniform vec3 uTint, uHaze;
uniform vec3 uSand[2], uSand2[2], uGrass[2];
uniform vec2 uTufts;
uniform float uBorder;
uniform sampler2D uTex;
in vec2 vWorld; in float vA; in float vRoad;
out vec4 frag;
${NOISE}
void main(){
  // d'une ville à l'autre, le sol change de couleur le long d'une lisière irrégulière
  float lis = vWorld.y - uBorder + 150.0 * (noise(vWorld / 120.0 + 20.0) - 0.5);
  float k = smoothstep(-26.0, 26.0, lis);
  vec3 sand = mix(uSand[0], uSand[1], k), sand2 = mix(uSand2[0], uSand2[1], k), grass = mix(uGrass[0], uGrass[1], k);
  // grandes taches franches, comme une peinture en aplats
  float n = noise(vWorld / 210.0) * 0.65 + noise(vWorld / 74.0 + 9.0) * 0.35;
  float e = fwidth(n) + 0.004;
  vec3 c = mix(sand, sand2, smoothstep(0.52 - e, 0.52 + e, n));
  float g = noise(vWorld / 260.0 + 40.0) * 0.7 + noise(vWorld / 60.0 + 70.0) * 0.3;
  float eg = fwidth(g) + 0.004;
  c = mix(c, grass, smoothstep(0.60 - eg, 0.60 + eg, g));
  // accotement de terre claire le long de la route
  float d = abs(vRoad) - 84.0 - 9.0 * (noise(vec2(vWorld.y / 26.0, sign(vRoad) * 7.0)) - 0.5);
  float ed = fwidth(d) + 0.5;
  c = mix(sand2 * 0.93, c, smoothstep(-ed, ed, d));
  vec4 t = texture(uTex, vWorld / 340.0);
  c = mix(c, t.rgb, t.a * mix(uTufts.x, uTufts.y, k) * smoothstep(-4.0, 8.0, d));
  // brume chaude vers l'horizon et liseré de lumière au bord de la boule
  c *= uTint;
  float far = smoothstep(0.42, 0.98, vA);
  c = mix(c, uHaze, far * 0.55);
  frag = vec4(c, 1.0);
}`;

const ROAD_VS = `${COMMON}
in vec2 aPos;          // -1..1 en travers, distance devant
out float vU, vS, vA;
void main(){
  float s = aPos.y + uFocus, a, b, k = roadSlope(s);
  float half_ = ${ROAD_HALF.toFixed(1)} * sqrt(1.0 + k * k);
  gl_Position = toClip(toView(bend(roadX(s) + aPos.x * half_, s, 0.0, a, b)), 14.0 * (1.0 - smoothstep(0.55, 0.85, a)) + 2.0);
  vU = aPos.x; vS = s; vA = a;
}`;

const ROAD_FS = `#version 300 es
precision highp float;
uniform vec3 uTint, uHaze;
uniform vec2 uEnds;
in float vU, vS, vA;
out vec4 frag;
float band(float v, float a, float b){ float e = fwidth(v); return smoothstep(a - e, a + e, v) * (1.0 - smoothstep(b - e, b + e, v)); }
${NOISE}
void main(){
  if (vS < uEnds.x || vS > uEnds.y) discard;
  float u = abs(vU);
  vec3 c = vec3(0.247, 0.286, 0.341); // bitume
  c *= 0.97 + 0.06 * step(0.5, noise(vec2(vU * 9.0, vS / 16.0)));
  float m = mod(vS, 34.0) / 34.0, em = fwidth(vS / 34.0) + 0.001;
  float stripe = smoothstep(0.5 - em, 0.5 + em, m) * (1.0 - smoothstep(1.0 - em, 1.0, m));
  vec3 kerb = mix(vec3(0.98, 0.96, 0.93), vec3(0.851, 0.169, 0.169), stripe);   // bordure rouge et blanche
  c = mix(c, vec3(0.97), band(u, 0.735, 0.775));                              // ligne de rive
  float dash = band(mod(vS, 62.0), 4.0, 38.0);
  c = mix(c, vec3(0.98), band(vU, -0.026, 0.026) * dash);                     // axe discontinu
  c = mix(c, vec3(0.11, 0.13, 0.17), band(u, 0.835, 0.865));
  c = mix(c, kerb, band(u, 0.865, 0.965));
  c = mix(c, vec3(0.11, 0.13, 0.17), smoothstep(0.965 - fwidth(u), 0.965 + fwidth(u), u));
  c *= uTint;
  c = mix(c, uHaze, smoothstep(0.42, 0.98, vA) * 0.45);
  frag = vec4(c, 1.0);
}`;

const SPRITE_VS = `${COMMON}
in vec2 aPos;          // coin de l'image, 0..1
uniform vec3 uBase;    // x, s, hauteur
uniform vec4 uCard;    // largeur, hauteur, part du pied sous le point d'ancrage, inclinaison propre
out vec2 vUv; out float vA;
void main(){
  float a, b;
  vec3 v = toView(bend(uBase.x, uBase.y, uBase.z, a, b));
  vec2 o = vec2((aPos.x - 0.5) * uCard.x, (aPos.y - uCard.z) * uCard.y);
  float r = -b * 0.62 + uCard.w, c = cos(r), s = sin(r);   // sur les côtés, la maison penche avec la boule
  v.xy += vec2(o.x * c - o.y * s, o.x * s + o.y * c);
  gl_Position = toClip(v, 85.0 * (1.0 - smoothstep(0.45, 0.78, a)) + 3.0);
  vUv = vec2(aPos.x, 1.0 - aPos.y); vA = a;
}`;

const DECAL_VS = `${COMMON}
in vec2 aPos;          // -0.5..0.5, image posée au sol
uniform vec3 uBase;    // x, s, angle
uniform vec4 uCard;    // largeur, longueur
out vec2 vUv; out float vA;
void main(){
  float a, b, c = cos(uBase.z), s = sin(uBase.z);
  vec2 o = aPos * uCard.xy;
  gl_Position = toClip(toView(bend(uBase.x + o.x * c + o.y * s, uBase.y - o.x * s + o.y * c, 0.0, a, b)), 22.0 * (1.0 - smoothstep(0.5, 0.8, a)) + 3.0);
  vUv = vec2(aPos.x + 0.5, 0.5 - aPos.y); vA = a;
}`;

const IMAGE_FS = `#version 300 es
precision highp float;
uniform sampler2D uTex;
uniform vec3 uTint, uHaze;
uniform vec2 uFade;    // opacité, part de brume
in vec2 vUv; in float vA;
out vec4 frag;
void main(){
  vec4 t = texture(uTex, vUv);
  if (t.a < 0.01) discard;
  vec3 c = t.rgb * uTint;
  c = mix(c, uHaze * t.a, smoothstep(0.42, 1.0, vA) * uFade.y);
  frag = vec4(c, t.a) * uFade.x;
}`;

type Program = { p: WebGLProgram; u: Record<string, WebGLUniformLocation | null> };
type Mesh = { vao: WebGLVertexArrayObject; n: number };

function program(gl: WebGL2RenderingContext, vs: string, fs: string): Program {
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
    const sh = gl.createShader(type)!;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) ?? "shader");
    gl.attachShader(p, sh);
  }
  gl.bindAttribLocation(p, 0, "aPos");
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? "programme");
  const u: Program["u"] = {};
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) {
    const { name } = gl.getActiveUniform(p, i)!;
    u[name] = gl.getUniformLocation(p, name);
  }
  return { p, u };
}

function grid(gl: WebGL2RenderingContext, x0: number, x1: number, y0: number, y1: number, cols: number, rows: number): Mesh {
  const v: number[] = [];
  const idx: number[] = [];
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) v.push(x0 + ((x1 - x0) * i) / cols, y0 + ((y1 - y0) * j) / rows);
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const a = j * (cols + 1) + i;
      const b = a + cols + 1;
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
  return { vao, n: idx.length };
}

export type Globe = NonNullable<ReturnType<typeof createGlobe>>;

/** Prépare la boule dans `canvas`. Renvoie null si l'appareil ne sait pas faire de WebGL2. */
export function createGlobe(canvas: HTMLCanvasElement, opts: GlobeOptions) {
  const ctx = canvas.getContext("webgl2", { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: "low-power" });
  if (!ctx) return null;
  const gl: WebGL2RenderingContext = ctx;

  const P = {
    ground: program(gl, GROUND_VS, GROUND_FS),
    road: program(gl, ROAD_VS, ROAD_FS),
    sprite: program(gl, SPRITE_VS, IMAGE_FS),
    decal: program(gl, DECAL_VS, IMAGE_FS),
  };
  const M = {
    ground: grid(gl, -GROUND.x, GROUND.x, -GROUND.back, GROUND.ahead, GROUND.cols, GROUND.rows),
    road: grid(gl, -1, 1, -GROUND.back, GROUND.ahead, 4, 130),
    quad: grid(gl, 0, 1, 0, 1, 1, 1),
    flat: grid(gl, -0.5, 0.5, -0.5, 0.5, 4, 4),
  };

  const aniso = gl.getExtension("EXT_texture_filter_anisotropic");
  /** Image ou canvas -> texture (couleurs prémultipliées : pas de liseré sombre autour des découpes). */
  function texture(src: Source, repeat = false): Tex {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !repeat);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    const wrap = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    return { t, w: src instanceof HTMLImageElement ? src.naturalWidth : src.width, h: src instanceof HTMLImageElement ? src.naturalHeight : src.height };
  }
  function redraw(tex: Tex, src: Source) {
    gl.bindTexture(gl.TEXTURE_2D, tex.t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.generateMipmap(gl.TEXTURE_2D);
  }

  /** Décors dressés {x, s, y?, w, h, foot, tex, ...} et images au sol {x, s, w, l, angle, tex, flat: true}. */
  let standing: Standing[] = [];
  let flats: Flat[] = [];
  let groundTex: Tex | null = null;

  // ───────────── caméra ─────────────
  const cam = { pitch: 0.92, dist: 2300, shift: 0, Fx: 1, Fy: 1, W: 1, H: 1 };
  let focus = 0;
  let camX = 0;
  let sharp = 2; // netteté maximale, revue à la baisse si l'appareil ne suit pas
  function resize() {
    const W = canvas.clientWidth || 1;
    const H = canvas.clientHeight || 1;
    const dpr = Math.min(sharp, window.devicePixelRatio || 1);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
    const Fy = 1 / Math.tan(FOV / 2);
    Object.assign(cam, { W, H, Fy, Fx: (Fy * H) / W });
    // Téléphone : on cadre ~430 unités de large. Écran large : on recule pour voir la boule entière.
    const tall = H / W;
    const width = tall > 1.3 ? 430 : 430 + (1.3 - tall) * 620;
    cam.dist = (width / 2) * cam.Fx;
    const minDist = 1750;
    if (cam.dist < minDist) cam.dist = minDist;
    cam.pitch = tall > 1.3 ? 0.93 : 0.8;
    // L'horizon reste à la même hauteur d'écran quel que soit le format.
    cam.shift = 0;
    const top = 1 - 2 * opts.horizon(W, H);
    cam.shift = top - skyline();
  }
  /** Hauteur (repère -1..1) du bord visible de la boule, au milieu de l'écran. */
  function skyline() {
    let best = -9;
    for (let a = 0.1; a < 1.5; a += 0.01) best = Math.max(best, project(camX, focus + a * R).ny);
    return best;
  }

  function project(x: number, s: number, y = 0): Projected {
    const a = (s - focus) / R;
    const b = Math.max(-1.35, Math.min(1.35, (x - camX) / RX));
    const h = (RX + y) * Math.cos(b) - RX;
    const r = R + h;
    const px = (RX + y) * Math.sin(b);
    const py = r * Math.cos(a) - R;
    const pz = -r * Math.sin(a);
    const sp = Math.sin(cam.pitch);
    const cp = Math.cos(cam.pitch);
    const dy = py - cam.dist * sp;
    const dz = pz - cam.dist * cp;
    const vy = dy * cp - dz * sp;
    const w = -dy * sp - dz * cp;
    const nx = (px * cam.Fx) / w;
    const ny = (vy * cam.Fy) / w + cam.shift;
    return { x: ((nx + 1) / 2) * cam.W, y: ((1 - ny) / 2) * cam.H, ny, a, scale: (cam.Fx * cam.W) / 2 / w };
  }

  // ───────────── lumière ─────────────
  const light: Light = { tint: [1, 1, 1], ui: [1, 1, 1], haze: [0.98, 0.9, 0.76], night: 0 };

  function common(prog: Program) {
    gl.useProgram(prog.p);
    const u = prog.u;
    gl.uniform1f(u.uFocus, focus);
    gl.uniform1f(u.uCamX, camX);
    gl.uniform1f(u.uDist, cam.dist);
    gl.uniform1f(u.uShift, cam.shift);
    gl.uniform2f(u.uPitch, Math.sin(cam.pitch), Math.cos(cam.pitch));
    gl.uniform4f(u.uProj, cam.Fx, cam.Fy, (FAR + NEAR) / (FAR - NEAR), (-2 * FAR * NEAR) / (FAR - NEAR));
    if (u.uTint) gl.uniform3fv(u.uTint, light.tint);
    if (u.uHaze) gl.uniform3fv(u.uHaze, light.haze);
    return u;
  }
  const draw = (m: Mesh) => {
    gl.bindVertexArray(m.vao);
    gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0);
  };

  /** Ce qui est hors champ n'est pas dessiné. */
  function onScreen(d: { x: number; s: number; w: number }, tall: number) {
    const p = project(d.x, d.s);
    const w = d.w * p.scale;
    return p.x + w > 0 && p.x - w < cam.W && p.y - tall * p.scale * 1.3 < cam.H;
  }

  function render() {
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.disable(gl.BLEND);
    gl.depthMask(true);

    let u = common(P.ground);
    const { from, to, border } = opts.soil(focus);
    gl.uniform3fv(u["uSand[0]"], [...from.sand, ...to.sand]);
    gl.uniform3fv(u["uSand2[0]"], [...from.sand2, ...to.sand2]);
    gl.uniform3fv(u["uGrass[0]"], [...from.grass, ...to.grass]);
    gl.uniform2f(u.uTufts, from.tufts, to.tufts);
    gl.uniform1f(u.uBorder, border);
    gl.activeTexture(gl.TEXTURE0);
    if (groundTex) gl.bindTexture(gl.TEXTURE_2D, groundTex.t);
    draw(M.ground);

    u = common(P.road);
    gl.uniform2fv(u.uEnds, opts.ends);
    draw(M.road);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);

    // 1. ce qui est peint au sol (ombres, passages piétons, halos)
    u = common(P.decal);
    for (const d of flats) {
      const a = (d.s - focus) / R;
      if (a < -0.6 || a > 1.25 || d.alpha === 0 || !d.tex) continue;
      if ((d.night && light.night < 0.02) || !onScreen(d, d.l)) continue;
      gl.blendFunc(gl.ONE, d.add ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA);
      gl.bindTexture(gl.TEXTURE_2D, d.tex.t);
      gl.uniform3f(u.uBase, d.x, d.s, d.angle || 0);
      gl.uniform4f(u.uCard, d.w, d.l, 0, 0);
      gl.uniform2f(u.uFade, (d.alpha ?? 1) * (d.night ? light.night : 1), d.add ? 0 : 0.4);
      gl.uniform3fv(u.uTint, d.add ? [1, 1, 1] : light.tint);
      draw(M.flat);
    }

    // 2. les images dressées, de la plus lointaine à la plus proche
    u = common(P.sprite);
    for (let i = standing.length - 1; i >= 0; i--) {
      const d = standing[i];
      const a = (d.s - focus) / R;
      if (a < -0.62 || a > 1.35 || !d.tex) continue;
      if (!onScreen(d, d.h)) continue;
      if (d.night && light.night < 0.02) continue;
      gl.blendFunc(gl.ONE, d.add ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA);
      gl.bindTexture(gl.TEXTURE_2D, d.tex.t);
      const k = d.scale ?? 1;
      gl.uniform3f(u.uBase, d.x, d.s, d.y || 0);
      gl.uniform4f(u.uCard, d.w * k * (d.flip ? -1 : 1), d.h * k, d.foot ?? 0.08, d.roll || 0);
      gl.uniform2f(u.uFade, (d.alpha ?? 1) * (d.night ? light.night : 1), d.ui || d.add ? 0 : 0.42);
      gl.uniform3fv(u.uTint, d.add ? [1, 1, 1] : d.ui ? light.ui : light.tint);
      draw(M.quad);
    }
    gl.bindVertexArray(null);
  }

  // ───────────── défilement ─────────────
  let target = 0;
  let velocity = 0;
  let side = 0; // regard vers la gauche ou la droite, avec retour au centre
  let sideTarget = 0;
  let drag: { id: number; x: number; y: number; f: number; side: number; moved: boolean; ly: number; lt: number; k: number } | null = null;
  let follow: (() => number) | null = null; // fonction donnant la position suivie (le taxi)
  const clamp = (v: number) => Math.max(opts.range[0], Math.min(opts.range[1], v));
  /** Combien d'unités du monde pour un pixel, au point regardé. */
  const perPixel = () => {
    const p = project(camX, focus - 20);
    const q = project(camX, focus + 20);
    return 40 / Math.max(1, p.y - q.y);
  };
  function down(e: PointerEvent) {
    if (e.button) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, f: target, side: sideTarget, moved: false, ly: e.clientY, lt: performance.now(), k: perPixel() };
    velocity = 0;
  }
  function move(e: PointerEvent) {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) > 7) {
      drag.moved = true;
      follow = null;
    }
    if (!drag.moved) return;
    const now = performance.now();
    const dt = Math.max(1, now - drag.lt);
    velocity = Math.max(-2.2, Math.min(2.2, velocity * 0.6 + ((e.clientY - drag.ly) / dt) * 0.4 * drag.k));
    drag.ly = e.clientY;
    drag.lt = now;
    target = clamp(drag.f + dy * drag.k);
    sideTarget = Math.max(-190, Math.min(190, drag.side - dx * 0.9));
  }
  function up(e: PointerEvent) {
    if (!drag || e.pointerId !== drag.id) return;
    if (drag.moved && performance.now() - drag.lt > 90) velocity = 0;
    if (!drag.moved) velocity = 0;
    lastMoved = drag.moved ? performance.now() : 0;
    drag = null;
    sideTarget = 0;
  }
  let lastMoved = 0;
  const wheel = (e: WheelEvent) => {
    e.preventDefault();
    follow = null;
    velocity = 0;
    target = clamp(target - e.deltaY * (e.deltaMode ? 22 : 0.8));
  };
  const host = canvas;
  host.addEventListener("pointerdown", down);
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up);
  window.addEventListener("pointercancel", up);
  host.addEventListener("wheel", wheel, { passive: false });

  let last = 0;
  let raf = 0;
  let pace = 16; // durée moyenne d'une image quand la carte bouge
  let paced = 0;
  function step(now: number) {
    raf = requestAnimationFrame(step);
    if (opts.paused?.()) {
      last = now;
      return;
    }
    // carte immobile : 30 images par seconde suffisent, la batterie dit merci
    if (!drag && !api.moving && !opts.busy?.() && now - last < 30) return;
    const gap = now - last;
    const dt = Math.min(0.05, gap / 1000 || 0.016);
    last = now;
    if ((api.moving || opts.busy?.()) && gap < 150) {
      pace += (gap - pace) * 0.05;
      if (++paced > 45 && pace > 24 && sharp > 1) {
        sharp = Math.max(1, Math.min(sharp, window.devicePixelRatio || 1) * 0.8);
        paced = 0;
        pace = 16;
        resize();
      }
    }
    if (!drag && Math.abs(velocity) > 0.004) {
      target = clamp(target + velocity * dt * 1000);
      velocity *= Math.exp(-dt * 3.1);
    }
    if (follow) target = clamp(follow());
    const ease = (k: number) => 1 - Math.exp(-dt * k);
    focus += (target - focus) * ease((drag as { moved: boolean } | null)?.moved ? 34 : follow ? 5 : 16);
    side += (sideTarget - side) * ease(drag ? 20 : 4.5);
    camX = roadX(focus + 50) * 0.55 + roadX(focus + 230) * 0.25 + side;
    api.focus = focus;
    api.moving = !!(drag as { moved: boolean } | null)?.moved || Math.abs(target - focus) > 2;
    opts.onFrame?.(api, now, dt);
    render();
  }

  const api = {
    focus: 0,
    moving: false,
    light,
    texture,
    redraw,
    free: (tex: Tex) => gl.deleteTexture(tex.t),
    project,
    setGround: (src: Source) => void (groundTex = texture(src, true)),
    setObjects(st: Standing[], fl: Flat[]) {
      standing = st.sort((a, b) => a.s - b.s);
      flats = fl;
    },
    /** À rappeler quand un objet (le taxi) change de place. */
    sort: () => standing.sort((a, b) => a.s - b.s),
    /** Vrai juste après un glissement : le clic qui suit n'en est pas un. */
    justDragged: () => performance.now() - lastMoved < 60,
    lookAt(s: number, instant = false) {
      follow = null;
      velocity = 0;
      target = clamp(s);
      if (instant) focus = target;
    },
    follow(fn: () => number, instant = false) {
      follow = fn;
      velocity = 0;
      if (instant) focus = target = clamp(fn());
    },
    get following() {
      return !!follow;
    },
    nudge(ds: number) {
      follow = null;
      target = clamp(target + ds);
    },
    start() {
      resize();
      last = performance.now();
      raf = requestAnimationFrame(step);
    },
    /** Retire tout : écouteurs, boucle d'affichage et mémoire graphique. */
    destroy() {
      cancelAnimationFrame(raf);
      observer.disconnect();
      host.removeEventListener("pointerdown", down);
      host.removeEventListener("wheel", wheel);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  return api;
}
