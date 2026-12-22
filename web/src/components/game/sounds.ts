"use client";

import { asset } from "@/lib/base";
import { getState } from "@/lib/store";

/**
 * Sons du jeu : fichiers courts de public/sfx, décodés une fois puis joués via Web Audio.
 * Les .mp3 viennent de la bibliothèque UX-reels (scripts/build-sfx.py : origine et licence de chacun).
 * Tant qu'un des premiers sons n'est pas chargé, un petit son synthétisé le remplace.
 */

const FILES = {
  correct: "wav", wrong: "wav", tap: "wav", complete: "wav", fail: "wav", horn: "wav", chest: "wav", tick: "wav", summit: "wav",
  pop: "mp3", open: "mp3", locked: "mp3", page: "mp3", switch: "mp3", coins: "mp3", star: "mp3", combo: "mp3", city: "mp3", fly: "mp3", rush: "mp3", notch: "mp3",
} as const;
type Name = keyof typeof FILES;

let ctx: AudioContext | null = null;
let out: AudioNode | null = null;
let last = -1000; // dernier son lancé : le petit « toc » des boutons s'efface devant un son plus précis
const buffers = new Map<Name, AudioBuffer>();
const loading = new Map<Name, Promise<void>>();

function audio() {
  if (typeof window === "undefined" || !getState().game.sound) return null;
  // Avant le premier geste, le navigateur garde le son coupé : les sons s'empileraient puis partiraient tous ensemble.
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return null;
  try {
    if (!ctx) {
      ctx = new AudioContext();
      // Plusieurs sons à la fois ne doivent pas saturer.
      const limit = ctx.createDynamicsCompressor();
      limit.threshold.value = -8;
      limit.ratio.value = 12;
      limit.attack.value = 0.002;
      limit.release.value = 0.15;
      // Le compresseur remonte de lui-même le niveau général : on le redescend d'autant.
      const level = ctx.createGain();
      level.gain.value = 0.6;
      limit.connect(level).connect(ctx.destination);
      out = limit;
    }
    if (ctx.state !== "running") void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function load(name: Name) {
  if (!loading.has(name)) {
    loading.set(
      name,
      fetch(asset(`/sfx/${name}.${FILES[name]}`))
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
        // Décodage hors ligne : possible avant le premier geste, contrairement à un AudioContext.
        .then((b) => new OfflineAudioContext(1, 1, 44100).decodeAudioData(b))
        .then((buf) => void buffers.set(name, buf))
        .catch(() => void loading.delete(name)),
    );
  }
  return loading.get(name)!;
}

/** Précharge les sons (≈ 550 Ko), sauf si l'apprenti les a coupés. */
export function preloadSounds() {
  if (typeof window === "undefined" || !getState().game.sound) return;
  (Object.keys(FILES) as Name[]).forEach((n) => void load(n));
}

function tone(a: AudioContext, freq: number, start: number, dur: number, type: OscillatorType = "sine", vol = 0.18) {
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(0, a.currentTime + start);
  g.gain.linearRampToValueAtTime(vol, a.currentTime + start + 0.015);
  g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + start + dur);
  o.connect(g).connect(out!);
  o.start(a.currentTime + start);
  o.stop(a.currentTime + start + dur + 0.05);
}

/** Sons de secours synthétisés. */
const SYNTH: Partial<Record<Name, (a: AudioContext) => void>> = {
  correct: (a) => {
    tone(a, 880, 0, 0.12, "triangle");
    tone(a, 1318.5, 0.09, 0.22, "triangle");
  },
  wrong: (a) => {
    tone(a, 220, 0, 0.18, "square", 0.08);
    tone(a, 174.6, 0.14, 0.28, "square", 0.08);
  },
  tap: (a) => tone(a, 660, 0, 0.05, "sine", 0.06),
  complete: (a) => [523.3, 659.3, 784, 1046.5].forEach((f, i) => tone(a, f, i * 0.11, 0.3, "triangle")),
  summit: (a) => [523.3, 659.3, 784, 1046.5, 1318.5].forEach((f, i) => tone(a, f, i * 0.11, 0.35, "triangle")),
  chest: (a) => [784, 988, 1175, 1568].forEach((f, i) => tone(a, f, i * 0.08, 0.25, "triangle")),
  fail: (a) => [392, 349.2, 311.1, 261.6].forEach((f, i) => tone(a, f, i * 0.16, 0.3, "triangle", 0.12)),
  horn: (a) =>
    [0, 0.28].forEach((t) => {
      tone(a, 415.3, t, 0.22, "square", 0.06);
      tone(a, 523.3, t, 0.22, "square", 0.06);
    }),
  tick: (a) => tone(a, 1200, 0, 0.04, "square", 0.04),
};

const VOLUME: Partial<Record<Name, number>> = {
  tap: 0.5, tick: 0.6, horn: 0.6, fail: 0.7,
  pop: 0.6, open: 0.35, locked: 0.6, page: 0.6, switch: 0.55, coins: 0.55, star: 0.5, combo: 0.4, city: 0.7, fly: 0.35, rush: 0.8, notch: 0.22,
};

/** `rate` change la hauteur (1 = normale), `volume` s'ajoute au niveau habituel du son. */
function play(name: Name, { rate = 1, volume = 1 }: { rate?: number; volume?: number } = {}) {
  const a = audio();
  if (!a) return;
  last = performance.now();
  const buf = buffers.get(name);
  if (!buf) {
    // Pas encore chargé : son synthétisé, sinon le vrai s'il arrive tout de suite.
    const asked = last;
    const ready = load(name);
    if (SYNTH[name]) return SYNTH[name](a);
    return void ready.then(() => buffers.has(name) && performance.now() - asked < 400 && play(name, { rate, volume }));
  }
  const src = a.createBufferSource();
  const g = a.createGain();
  g.gain.value = (VOLUME[name] ?? 0.9) * volume;
  src.buffer = buf;
  src.playbackRate.value = rate;
  src.connect(g).connect(out!);
  src.start();
}

const semitones = (n: number) => 2 ** (n / 12);

/**
 * Son des boutons et des liens de toute l'application : un petit « toc », sauf si le bouton a déjà joué le sien.
 * `data-sound="page"` choisit un autre son, `data-sound="none"` garde le silence (lecture d'un enregistrement).
 */
export function clickSounds() {
  const onClick = (e: MouseEvent) => {
    const el = (e.target as Element | null)?.closest?.<HTMLElement>("button, a[href], summary, img[data-zoom], [data-sound]");
    if (!el) return;
    audio(); // à réveiller pendant le geste lui-même (iPhone)
    const wanted = el.dataset.sound ?? (el.matches("img[data-zoom]") ? "open" : /\/cours\/[^/]+\/?$/.test(el.getAttribute("href") ?? "") ? "page" : "tap");
    if (wanted === "none") return;
    const at = performance.now();
    setTimeout(() => last < at - 60 && play(wanted in FILES ? (wanted as Name) : "tap"), 0);
  };
  // En capture : les fenêtres arrêtent le clic avant qu'il ne remonte jusqu'ici.
  document.addEventListener("click", onClick, true);
  return () => document.removeEventListener("click", onClick, true);
}

/** Petit moteur : deux oscillateurs filtrés dont la hauteur suit la vitesse du taxi. */
function engine(seconds: number) {
  const a = audio();
  // Tant que l'apprenti n'a rien touché, le navigateur garde le son coupé : on n'empile pas de bruit en attente.
  if (!a || a.state !== "running") return;
  last = performance.now();
  const now = a.currentTime;
  const g = a.createGain();
  const f = a.createBiquadFilter();
  f.type = "lowpass";
  // Le filtre s'ouvre avec la vitesse : un haut-parleur de téléphone ne rend presque rien sous 300 Hz.
  f.frequency.setValueAtTime(600, now);
  f.frequency.linearRampToValueAtTime(1500, now + seconds * 0.45);
  f.frequency.linearRampToValueAtTime(500, now + seconds);
  g.gain.setValueAtTime(0, now);
  g.gain.linearRampToValueAtTime(0.13, now + 0.15);
  g.gain.setValueAtTime(0.13, now + seconds * 0.7);
  g.gain.linearRampToValueAtTime(0, now + seconds + 0.1);
  f.connect(g).connect(out!);
  for (const [type, k] of [["sawtooth", 1], ["square", 0.5]] as const) {
    const o = a.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(58 * k, now);
    o.frequency.linearRampToValueAtTime(132 * k, now + seconds * 0.45);
    o.frequency.linearRampToValueAtTime(54 * k, now + seconds);
    o.connect(f);
    o.start(now);
    o.stop(now + seconds + 0.12);
  }
}

export const sfx = {
  /** Bonne réponse : la note monte avec la série de réponses justes. */
  correct: (streak = 1) => play("correct", { rate: semitones([0, 2, 4, 5, 7][Math.min(Math.max(streak, 1), 5) - 1]) }),
  wrong: () => play("wrong"),
  tap: () => play("tap"),
  complete: () => play("complete"),
  summit: () => play("summit"),
  chest: () => play("chest"),
  /** Permis suspendu : petit dérapage. */
  fail: () => play("fail"),
  /** Klaxon joyeux (sans-faute). */
  horn: () => play("horn"),
  /** Tic-tac des 5 dernières secondes du chrono. */
  tick: () => play("tick"),
  /** Panneau touché, bulle qui apparaît. */
  pop: () => play("pop"),
  /** Panneau encore verrouillé. */
  locked: () => play("locked"),
  /** Étoile gagnée (0, 1, 2) : trois notes qui montent, do, mi, sol. */
  star: (k = 0) => play("star", { rate: semitones([-4, 0, 3][Math.min(k, 2)]) }),
  /** Série de bonnes réponses. */
  combo: () => play("combo"),
  /** Arrivée dans une nouvelle ville. */
  city: () => play("city"),
  /** La carte file vers un autre endroit. */
  fly: () => play("fly"),
  /** Zerbane passe en trombe. */
  rush: () => play("rush"),
  /** Cran discret : un panneau défile sous le doigt. */
  notch: () => play("notch"),
  /** Moteur du taxi qui roule sur la carte pendant `seconds` secondes. */
  engine,
};
