/** Le voyage : quelles unités du parcours se trouvent dans quel lieu, et à quelle distance le long de la route. */

import type { GameNode, GamePath, GameUnit } from "@/lib/game";
import type { GameState } from "@/lib/store";
import type { SignKind } from "./drawings";
import type { Soil } from "./globe";

type T2 = { fr: string; ar: string };

/** Paysage dessiné derrière l'horizon. */
export type Backdrop = "sea" | "hills" | "cedars" | "dunes" | "atlas" | "plain" | "peaks";

export interface PlaceDef {
  id: string;
  name: T2;
  /** Phrase affichée à l'arrivée. */
  hello: T2;
  /** Section du parcours et tranche d'unités de cette section (tout le chapitre si absente). */
  section: string;
  slice?: [number, number];
  soil: Soil;
  backdrop: Backdrop;
  /** Images de public/carte : maisons, arbres, petites plantes, monuments, et arrière-plan des grands écrans. */
  houses: string[];
  trees: string[];
  small: string[];
  marks: string[];
  far: string[];
  /** Monument qui représente le lieu dans l'itinéraire. */
  art: string;
}

export const PLACES: PlaceDef[] = [
  {
    id: "tanger",
    name: { fr: "Tanger", ar: "طنجة" },
    hello: { fr: "Bienvenue à Tanger", ar: "مرحبا بك في طنجة" },
    section: "01",
    slice: [0, 8],
    soil: { sand: [0.953, 0.851, 0.655], sand2: [0.984, 0.914, 0.761], grass: [0.71, 0.76, 0.42], tufts: 1 },
    backdrop: "sea",
    houses: ["maison-blanche", "maison-tuiles", "maison-ocre", "maison-blanche", "riad", "maison-tuiles"],
    trees: ["palmier", "oranger", "cypres", "figuier", "palmier"],
    small: ["buisson", "pots", "agave", "buisson"],
    marks: ["auto-ecole", "etal", "fontaine", "phare", "cafe", "mosquee", "station", "kasbah"],
    far: ["maison-blanche", "maison-tuiles", "maison-ocre", "riad", "palmier", "figuier"],
    art: "phare",
  },
  {
    id: "fes",
    name: { fr: "Fès", ar: "فاس" },
    hello: { fr: "Bienvenue à Fès", ar: "مرحبا بك في فاس" },
    section: "01",
    slice: [8, 99],
    soil: { sand: [0.933, 0.808, 0.58], sand2: [0.965, 0.871, 0.694], grass: [0.62, 0.69, 0.38], tufts: 1 },
    backdrop: "hills",
    houses: ["fes-maison", "maison-ocre", "fes-maison", "riad"],
    trees: ["olivier", "cypres", "oranger", "olivier"],
    small: ["buisson", "pots", "pots", "agave"],
    marks: ["fes-poterie", "bab-boujeloud", "tannerie", "medersa", "fontaine"],
    far: ["fes-maison", "maison-ocre", "olivier", "olivier", "cypres"],
    art: "bab-boujeloud",
  },
  {
    id: "ifrane",
    name: { fr: "Ifrane", ar: "إفران" },
    hello: { fr: "Bienvenue à Ifrane", ar: "مرحبا بك في إفران" },
    section: "03",
    soil: { sand: [0.6, 0.73, 0.4], sand2: [0.69, 0.8, 0.49], grass: [0.45, 0.61, 0.32], tufts: 0.7 },
    backdrop: "cedars",
    houses: ["chalet", "chalet-pierre", "chalet"],
    trees: ["cedre", "sapin", "cedre", "sapin"],
    small: ["buisson", "buisson", "pots"],
    marks: ["lion-ifrane", "macaque"],
    far: ["cedre", "sapin", "chalet", "cedre", "sapin", "chalet-pierre"],
    art: "lion-ifrane",
  },
  {
    id: "merzouga",
    name: { fr: "Merzouga", ar: "مرزوكة" },
    hello: { fr: "Bienvenue à Merzouga", ar: "مرحبا بك في مرزوكة" },
    section: "04",
    soil: { sand: [0.93, 0.68, 0.4], sand2: [0.965, 0.765, 0.494], grass: [0.89, 0.62, 0.34], tufts: 0.12 },
    backdrop: "dunes",
    houses: ["ksar", "dune", "ksar"],
    trees: ["palmier"],
    small: ["agave", "agave", "buisson"],
    marks: ["garage", "dromadaire", "tente", "kasbah-sud"],
    far: ["dune", "dune", "palmier", "dune", "ksar"],
    art: "dromadaire",
  },
  {
    id: "marrakech",
    name: { fr: "Marrakech", ar: "مراكش" },
    hello: { fr: "Bienvenue à Marrakech", ar: "مرحبا بك في مراكش" },
    section: "02",
    slice: [0, 8],
    soil: { sand: [0.91, 0.698, 0.541], sand2: [0.949, 0.784, 0.647], grass: [0.69, 0.71, 0.42], tufts: 0.8 },
    backdrop: "atlas",
    houses: ["maison-rouge", "maison-ocre", "maison-rouge"],
    trees: ["palmier", "oranger", "palmier", "olivier"],
    small: ["pots", "agave", "buisson"],
    marks: ["caleche", "koutoubia", "jus-orange", "menara", "porte-rouge", "fontaine"],
    far: ["maison-rouge", "palmier", "palmier", "maison-ocre", "olivier"],
    art: "koutoubia",
  },
  {
    id: "casablanca",
    name: { fr: "Casablanca", ar: "الدار البيضاء" },
    hello: { fr: "Bienvenue à Casablanca", ar: "مرحبا بك في الدار البيضاء" },
    section: "02",
    slice: [8, 99],
    soil: { sand: [0.85, 0.85, 0.82], sand2: [0.91, 0.91, 0.88], grass: [0.62, 0.74, 0.45], tufts: 0.35 },
    backdrop: "sea",
    houses: ["immeuble", "maison-blanche", "immeuble"],
    trees: ["palmier", "figuier", "palmier"],
    small: ["buisson", "pots", "buisson"],
    marks: ["tramway", "mosquee-hassan", "cinema", "tours-casa", "cafe", "station"],
    far: ["immeuble", "maison-blanche", "palmier", "tours-casa", "immeuble"],
    art: "mosquee-hassan",
  },
  {
    id: "autoroute",
    name: { fr: "L'autoroute", ar: "الطريق السيار" },
    hello: { fr: "Bienvenue sur l'autoroute", ar: "مرحبا بك في الطريق السيار" },
    section: "06",
    soil: { sand: [0.86, 0.79, 0.47], sand2: [0.91, 0.85, 0.57], grass: [0.6, 0.72, 0.36], tufts: 1 },
    backdrop: "plain",
    houses: ["ferme", "eucalyptus", "ferme"],
    trees: ["eucalyptus", "olivier", "eucalyptus"],
    small: ["buisson", "buisson", "agave"],
    marks: ["peage", "eolienne", "aire-repos", "eolienne", "depannage", "station"],
    far: ["eucalyptus", "olivier", "eolienne", "eucalyptus", "ferme"],
    art: "peage",
  },
  {
    id: "rabat",
    name: { fr: "Rabat", ar: "الرباط" },
    hello: { fr: "Bienvenue à Rabat", ar: "مرحبا بك في الرباط" },
    section: "05",
    soil: { sand: [0.94, 0.86, 0.7], sand2: [0.97, 0.92, 0.8], grass: [0.58, 0.74, 0.42], tufts: 0.8 },
    backdrop: "sea",
    houses: ["maison-oudayas", "maison-blanche", "maison-oudayas", "maison-ocre"],
    trees: ["palmier", "oranger", "olivier", "palmier"],
    small: ["pots", "buisson", "agave"],
    marks: ["tribunal", "tour-hassan", "commissariat", "oudayas", "fontaine"],
    far: ["maison-oudayas", "maison-blanche", "palmier", "figuier"],
    art: "tour-hassan",
  },
  {
    id: "sommet",
    name: { fr: "Le Sommet", ar: "القمة" },
    hello: { fr: "Te voilà au pied du Sommet", ar: "أنت الآن عند سفح القمة" },
    section: "",
    soil: { sand: [0.86, 0.89, 0.92], sand2: [0.95, 0.965, 0.98], grass: [0.72, 0.78, 0.8], tufts: 0 },
    backdrop: "peaks",
    houses: ["village-berbere", "refuge"],
    trees: ["sapin"],
    small: ["buisson"],
    marks: ["refuge"],
    far: ["pic", "sapin", "pic", "sapin", "village-berbere"],
    art: "pic",
  },
];

export interface TripPlace extends PlaceDef {
  i: number;
  /** Étapes du lieu : [from, to[ dans l'ordre du parcours. */
  from: number;
  to: number;
  units: GameUnit[];
  /** Distance où commence le lieu (changement de sol) et où il finit. */
  s0: number;
  s1: number;
}

export interface Trip {
  places: TripPlace[];
  nodes: GameNode[];
  /** Distance de chaque étape le long de la route. */
  s: number[];
  placeOf: number[];
  unitOf: (GameUnit | null)[];
  kind: SignKind[];
  end: number;
}

/** Écart entre deux étapes, et route supplémentaire à l'entrée d'un lieu. */
export const GAP = 156;
const ENTRY = 250;
const ENTRY_SUMMIT = 560;

const signKind = (n: GameNode): SignKind => (n.kind !== "lesson" ? n.kind : n.qids.every((q) => q.startsWith("s:")) ? "sign" : "rule");

let cached: { path: GamePath; trip: Trip } | null = null;

export function buildTrip(path: GamePath): Trip {
  if (cached?.path === path) return cached.trip;
  const trip: Trip = { places: [], nodes: [], s: [], placeOf: [], unitOf: [], kind: [], end: 0 };
  let s = 170;
  for (const def of PLACES) {
    const units = path.sections.find((x) => x.id === def.section)?.units.slice(...(def.slice ?? [0, 99])) ?? [];
    const steps: [GameNode, GameUnit | null][] = def.section ? units.flatMap((u) => u.nodes.map((n): [GameNode, GameUnit] => [n, u])) : [[path.summit, null]];
    if (!steps.length) continue;
    const i = trip.places.length;
    const entry = i === 0 ? 0 : def.section ? ENTRY : ENTRY_SUMMIT;
    const place: TripPlace = { ...def, i, units, from: trip.nodes.length, to: trip.nodes.length + steps.length, s0: i === 0 ? -9999 : s - 40, s1: 0 };
    s += entry;
    for (const [node, unit] of steps) {
      trip.nodes.push(node);
      trip.unitOf.push(unit);
      trip.placeOf.push(i);
      trip.kind.push(signKind(node));
      trip.s.push(s);
      s += GAP;
    }
    place.s1 = s;
    if (i) trip.places[i - 1].s1 = place.s0;
    trip.places.push(place);
  }
  trip.end = s;
  cached = { path, trip };
  return trip;
}

/** Étape la plus proche d'une distance. */
export function stepNear(trip: Trip, s: number) {
  let lo = 0;
  let hi = trip.s.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (trip.s[mid] < s) lo = mid + 1;
    else hi = mid;
  }
  return lo > 0 && s - trip.s[lo - 1] < trip.s[lo] - s ? lo - 1 : lo;
}

/**
 * 1, 2 ou 3 étoiles d'une étape réussie, d'après la meilleure précision enregistrée :
 * sans erreur = 3, une erreur = 2, au-delà = 1. (Précision = bonnes réponses ÷ réponses données.)
 */
export function starsOf(node: GameNode, g: Pick<GameState, "done">) {
  const d = g.done[node.id];
  if (!d) return 0;
  return starsFor(node, d.acc);
}
export function starsFor(node: GameNode, acc: number) {
  if (acc >= 0.999) return 3;
  // Étape : chaque erreur ajoute une réponse (la question revient). Défi : 10 réponses en tout.
  const n = node.qids.length;
  const errors = node.kind === "lesson" ? Math.round(n / Math.max(acc, 0.01) - n) : Math.round((1 - acc) * Math.min(10, n));
  return errors <= 1 ? 2 : 1;
}
