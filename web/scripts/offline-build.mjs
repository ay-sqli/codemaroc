// Mode hors ligne : génère à chaque build (npm run build → prebuild)
//  - public/sw.js : le service worker (scripts/sw-template.js) avec la liste des pages et fichiers installés d'office ;
//  - public/offline-files.json : ce que « Profil → Utiliser sans réseau » peut télécharger (fiches de cours, images, sons).
// Les deux fichiers sont générés : ne pas les modifier à la main (ils sont ignorés par git).
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const pub = join(root, "public");

const walk = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));
const toUrl = (p) => "/" + relative(pub, p).split(sep).join("/");
const MEDIA = /\.(png|jpe?g|webp|gif|svg|mp3|wav|m4a|ogg)$/i;
const filesIn = (dirs, re = MEDIA) => dirs.flatMap((d) => walk(join(pub, d)).filter((p) => re.test(p)));

// Pages principales : enregistrées dès l'installation (avec leurs scripts et styles).
const PAGES = [
  "/",
  "/hors-ligne/",
  "/cours/",
  "/entrainement/",
  "/entrainement/session/",
  "/erreurs/",
  "/examen/",
  "/lecon/",
  "/memo/",
  "/plateau/",
  "/profil/",
  "/progression/",
  "/schemas/",
  "/tableau-de-bord/",
];

// Fichiers de base (≈ 9 Mo) : questions, logo, décor, carte du parcours, mascotte, icônes, sons de l'interface,
// et les scènes des écrans principaux (modes d'entraînement et axes).
const core = [
  ...filesIn(["data"], /\.json$/i),
  ...filesIn(["brand", "carte", "decor", "mascot", "icons", "sfx"]),
  ...filesIn(["illus"], /[\\/](mode|axe)-[^\\/]+$/),
  join(pub, "icon-192.png"),
  join(pub, "icon-512.png"),
].map(toUrl);
core.push("/offline-files.json");

// À la demande : une fiche par chapitre de cours, puis toutes les images et tous les sons.
const modules = JSON.parse(readFileSync(join(root, "src", "data", "courses.json"), "utf8"));
const coursePages = modules.flatMap((m) => m.chapters.map((c) => `/cours/${c.slug}/`));
const extra = filesIn(["media", "exam_bank", "tiles", "vehicles", "voyants", "guide", "illus"]);
// Les enregistrements audio des questions officielles n'existent qu'en arabe (cachés en français) : marqués « ar ».
const files = [
  // Taille approximative d'une fiche (page + illustrations déjà comptées dans les images).
  ...coursePages.map((p) => [p, 130_000]),
  ...extra.map((p) => {
    const url = toUrl(p);
    return url.startsWith("/exam_bank/audio/") ? [url, statSync(p).size, "ar"] : [url, statSync(p).size];
  }),
];
const bytes = files.reduce((n, [, s]) => n + s, 0);
writeFileSync(join(pub, "offline-files.json"), JSON.stringify({ bytes, files }));

// Version : le commit déployé sur Netlify (COMMIT_REF), sinon l'heure du build.
const version = (process.env.COMMIT_REF || "").slice(0, 8) || Date.now().toString(36);
const template = readFileSync(join(root, "scripts", "sw-template.js"), "utf8");
writeFileSync(
  join(pub, "sw.js"),
  `// Fichier généré par scripts/offline-build.mjs à partir de scripts/sw-template.js : ne pas modifier.\n` +
    `const OFFLINE = ${JSON.stringify({ version, pages: PAGES, core })};\n\n${template}`,
);

const mo = (n) => `${(n / 1e6).toFixed(1)} Mo`;
const coreBytes = core.reduce((n, u) => {
  try {
    return n + statSync(join(pub, ...u.split("/").filter(Boolean))).size;
  } catch {
    return n;
  }
}, 0);
console.log(
  `Hors ligne (${version}) : ${PAGES.length} pages + ${core.length} fichiers de base (${mo(coreBytes)}) ; ` +
    `à télécharger : ${coursePages.length} fiches + ${extra.length} fichiers (${mo(bytes)}).`,
);
