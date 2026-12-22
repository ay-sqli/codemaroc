/**
 * Données du prototype « Tanger » : les vraies étapes du début du parcours (axe « La Route »), avec
 * 3 vraies questions par étape. Relancer après une mise à jour de la banque :
 *   node prototype/carte/build-data.mjs
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildSignChoices, cleanLabel, hash, seeded, shuffle } from "../../web/src/lib/choices.ts";

const here = dirname(fileURLToPath(import.meta.url));
const web = join(here, "../../web");
const read = (p) => JSON.parse(readFileSync(join(web, p), "utf8"));
const MAX_STEPS = 43;
const PER_STEP = 3;
const LESSON_SIZE = 12;

const cards = read("public/data/cards.json");
const quiz = read("public/data/quiz.json");
const route = read("src/data/courses.json").find((m) => m.id === "01");

const chunk = (arr) => {
  if (!arr.length) return [];
  const k = Math.max(1, Math.round(arr.length / LESSON_SIZE));
  const size = arr.length / k;
  return Array.from({ length: k }, (_, i) => arr.slice(Math.round(i * size), Math.round((i + 1) * size)));
};
const HAS_AR = /[\u0600-\u06ff]/;

const outQ = join(here, "assets/q");
rmSync(outQ, { recursive: true, force: true });
mkdirSync(outQ, { recursive: true });
/** Copie l'image d'une question à côté du prototype (nom court et stable). */
const image = (src) => {
  if (!src) return undefined;
  const from = join(web, "public", decodeURIComponent(src));
  if (!existsSync(from)) return null;
  const name = hash(src) + extname(basename(from));
  copyFileSync(from, join(outQ, name));
  return `assets/q/${name}`;
};

const signs = buildSignChoices(cards).map(({ card, options, answer }) => ({
  chapter: card.chapter,
  img: card.img,
  section: card.section ?? "",
  sectionFr: card.sectionFr ?? "",
  make: () => {
    const img = image(card.img);
    if (!img) return null;
    return { q: ["Que signifie ce panneau ?", "ماذا تعني هذه العلامة ؟"], img, o: options.map((o) => [o.fr, o.ar]), a: answer };
  },
  ok: options.every((o) => o.fr && o.ar && !HAS_AR.test(o.fr)),
}));
const rules = quiz
  .filter((q) => q.a.length === 1 && q.o.length <= 4 && q.oa?.length === q.o.length)
  .map((q) => ({
    chapter: q.t,
    make: () => {
      const order = shuffle(q.o.map((_, i) => i), seeded(q.id));
      const img = q.img ? image(q.img) : undefined;
      if (img === null) return null;
      return { q: [q.q, q.qa], img, o: order.map((i) => [q.o[i], q.oa[i]]), a: order.indexOf(q.a[0]), e: [q.e, q.ea] };
    },
    ok: !!q.qa && q.q.length < 170,
  }));

/** Première étape : trois panneaux que tout le monde a déjà vus, pour apprendre à jouer. */
const first = () => ["1681901900516", "1682406244008", "1687172905740"].map((id) => signs.find((x) => x.img.includes(id)).make());

const steps = [];
const units = [];
for (const ch of route.chapters) {
  if (steps.length >= MAX_STEPS) break;
  const s = signs.filter((x) => x.chapter === ch.slug);
  const r = rules.filter((x) => x.chapter === ch.slug);
  const lessons = [...chunk(s).map((l) => ["sign", l]), ...chunk(r).map((l) => ["rule", l])];
  const unit = units.length;
  units.push([ch.fr, ch.ar]);
  const pick = (list, seed) => {
    const rnd = seeded(seed);
    const out = [];
    for (const x of shuffle(list.filter((y) => y.ok), rnd)) {
      const q = x.make();
      if (q) out.push(q);
      if (out.length === PER_STEP) break;
    }
    return out;
  };
  lessons.forEach(([kind, l], i) => {
    const q = steps.length ? pick(l, `${ch.slug}.${i}`) : first();
    if (q.length === PER_STEP) steps.push({ u: unit, k: kind, n: i + 1, q });
  });
  const q = pick([...s, ...r], `${ch.slug}.defi`);
  if (q.length === PER_STEP) steps.push({ u: unit, k: "defi", q });
}
// un objet par ligne : le fichier reste lisible et comparable
const lines = (a) => `[\n${a.map((x) => JSON.stringify(x)).join(",\n")}\n]`;
writeFileSync(join(here, "steps.json"), `{"units":${lines(units)},"steps":${lines(steps)}}\n`);
console.log(units.length, "unités,", steps.length, "étapes");
