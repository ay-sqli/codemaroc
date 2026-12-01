/*
 * Service worker de Code Maroc : l'app installée s'ouvre et fonctionne sans réseau.
 * Modèle : scripts/offline-build.mjs le copie dans public/sw.js à chaque build, précédé de
 * `const OFFLINE = { version, pages, core }` (pages installées d'office, fichiers de base).
 *
 * Deux caches :
 *  - cm-shell-<version> : pages HTML et fichiers /_next/static de la version en ligne (refaits à chaque mise à jour) ;
 *  - cm-files : images, sons et données des questions (gardés d'une version à l'autre).
 *
 * Stratégies :
 *  - pages : réseau d'abord (contenu toujours à jour), copie enregistrée si le réseau manque ou traîne ;
 *  - /_next/static (noms uniques par version) : cache d'abord ;
 *  - /data/*.json : réseau d'abord, copie sinon ;
 *  - images et sons : cache d'abord, enregistrés à la première consultation ;
 *  - /api (compte, progression) et requêtes RSC de Next : jamais interceptées.
 */
/* global OFFLINE */

const BASE = new URL(self.registration.scope).pathname.replace(/\/$/, "");
const SHELL = `cm-shell-${OFFLINE.version}`;
const FILES = "cm-files";
const at = (p) => BASE + p;
const OFFLINE_PAGE = at("/hors-ligne/");
const SLOW_MS = 4000;

const isPage = (path) => path.endsWith("/");

/** Exécute `fn` sur chaque élément, `n` à la fois. */
async function eachLimited(items, n, fn) {
  const queue = [...items];
  const workers = Array.from({ length: Math.min(n, queue.length) }, async () => {
    while (queue.length) {
      const item = queue.shift();
      try {
        await fn(item);
      } catch {}
    }
  });
  await Promise.all(workers);
}

/** Les redirections ne peuvent pas être rejouées par le navigateur : on enregistre une copie propre. */
async function clean(res) {
  if (!res.redirected) return res;
  return new Response(await res.blob(), { status: res.status, statusText: res.statusText, headers: res.headers });
}

const cacheable = (res) => res && res.ok && res.status === 200 && res.type === "basic";

/** Fichiers /_next/static cités par une page ou une feuille de style (scripts, CSS, polices). */
function staticRefs(text) {
  return [...new Set(text.match(/\/_next\/static\/[^"'\\\s)<>?#]+/g) || [])].map(at);
}

async function saveStatic(shell, url) {
  if (await shell.match(url)) return;
  const res = await fetch(url);
  if (!cacheable(res)) return;
  if (url.endsWith(".css")) {
    const css = await res.clone().text();
    await shell.put(url, res);
    await eachLimited(staticRefs(css), 4, (u) => saveStatic(shell, u));
  } else {
    await shell.put(url, res);
  }
}

/** Enregistre une page et tout ce qu'il faut pour l'afficher (scripts, styles, polices). */
async function savePage(shell, url) {
  const res = await fetch(url, { cache: "no-cache", credentials: "same-origin" });
  if (!res.ok) return false;
  const copy = await clean(res);
  const html = await copy.clone().text();
  await shell.put(url, copy);
  await eachLimited(staticRefs(html), 6, (u) => saveStatic(shell, u));
  return true;
}

async function saveFile(files, url, revalidate = false) {
  if (!revalidate && (await files.match(url))) return true;
  const res = await fetch(url, revalidate ? { cache: "no-cache" } : undefined);
  if (!cacheable(res)) return false;
  await files.put(url, await clean(res));
  return true;
}

/* ───────────── Installation : pages principales et fichiers de base ───────────── */

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const shell = await caches.open(SHELL);
      const files = await caches.open(FILES);
      // Les pages déjà enregistrées par la version précédente (cours téléchargés…) sont refaites pour celle-ci.
      const kept = new Set(OFFLINE.pages.map(at));
      for (const name of await caches.keys()) {
        if (!name.startsWith("cm-shell-") || name === SHELL) continue;
        const old = await caches.open(name);
        for (const req of await old.keys()) {
          const path = new URL(req.url).pathname;
          if (isPage(path)) kept.add(path);
        }
      }
      await savePage(shell, OFFLINE_PAGE);
      await eachLimited([...kept], 4, (u) => savePage(shell, u));
      await eachLimited(OFFLINE.core.map(at), 6, (u) => saveFile(files, u, true));
    })(),
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        if (name.startsWith("cm-shell-") && name !== SHELL) await caches.delete(name);
      }
      await self.clients.claim();
    })(),
  );
});

/* ───────────── Requêtes ───────────── */

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  const path = url.pathname.slice(BASE.length);
  if (BASE && !url.pathname.startsWith(BASE + "/")) return;
  if (path.startsWith("/api/") || path.startsWith("/admin") || path === "/sw.js") return;
  // Navigation interne de Next (RSC) : sans réseau, Next recharge la page, qui est alors servie par `page`.
  if (req.headers.get("RSC") === "1" || url.searchParams.has("_rsc")) return;

  if (req.mode === "navigate") return page(event, url);
  if (path.startsWith("/_next/static/")) return event.respondWith(staticFirst(req));
  if (path.startsWith("/_next/")) return;
  if (path.startsWith("/data/") || path === "/offline-files.json" || path === "/manifest.webmanifest") {
    return event.respondWith(networkFirst(event, FILES));
  }
  if (req.headers.has("range")) return event.respondWith(ranged(event));
  return event.respondWith(fileFirst(event));
});

/** Page : réseau d'abord ; s'il manque (ou tarde plus de 4 s), la copie enregistrée ; sinon la page « hors ligne ». */
function page(event, url) {
  const key = url.origin + url.pathname;
  let saving = Promise.resolve();
  const network = fetch(event.request).then((res) => {
    if (res.ok && res.type === "basic" && !res.redirected) {
      const copy = res.clone();
      saving = caches.open(SHELL).then((c) => c.put(key, copy));
    }
    return res;
  });
  event.waitUntil(network.then(() => saving).catch(() => {}));
  event.respondWith(
    (async () => {
      const slow = new Promise((r) => setTimeout(r, SLOW_MS, "slow"));
      const first = await Promise.race([network.catch(() => null), slow]);
      if (first && first !== "slow") return first;
      const saved = await caches.match(key, { ignoreSearch: true });
      if (saved) return saved;
      if (first === "slow") {
        try {
          return await network;
        } catch {}
      }
      return (await caches.match(OFFLINE_PAGE)) || offlineHtml();
    })(),
  );
}

async function staticFirst(req) {
  const hit = await caches.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (cacheable(res)) {
    const shell = await caches.open(SHELL);
    await shell.put(req, res.clone());
  }
  return res;
}

function networkFirst(event, name) {
  const req = event.request;
  let saving = Promise.resolve();
  const network = fetch(req).then((res) => {
    if (cacheable(res)) {
      const copy = res.clone();
      saving = caches.open(name).then((c) => c.put(req, copy));
    }
    return res;
  });
  event.waitUntil(network.then(() => saving).catch(() => {}));
  return (async () => {
    const slow = new Promise((r) => setTimeout(r, SLOW_MS, "slow"));
    const first = await Promise.race([network.catch(() => null), slow]);
    if (first && first !== "slow") return first;
    const saved = await caches.match(req);
    if (saved) return saved;
    return network;
  })();
}

/**
 * Vérifie en arrière-plan qu'un fichier enregistré est toujours le bon (une image de panneau corrigée
 * garde le même nom) : la nouvelle version remplace l'ancienne pour l'ouverture suivante. Une fois par fichier
 * et par réveil du service worker ; sans réseau, rien ne se passe.
 */
const checked = new Set();
function refresh(event, url, hit) {
  if (checked.has(url)) return;
  checked.add(url);
  event.waitUntil(
    fetch(url, { cache: "no-cache" })
      .then(async (res) => {
        if (!cacheable(res)) return;
        const tag = res.headers.get("ETag");
        if (tag && tag === hit.headers.get("ETag")) return;
        await (await caches.open(FILES)).put(url, await clean(res));
      })
      .catch(() => {}),
  );
}

async function fileFirst(event) {
  const req = event.request;
  const hit = await caches.match(req);
  if (hit) {
    refresh(event, req.url, hit);
    return hit;
  }
  const res = await fetch(req);
  if (cacheable(res)) {
    const copy = res.clone();
    event.waitUntil(caches.open(FILES).then((c) => c.put(req, copy)));
  }
  return res;
}

/** Sons (Safari demande des morceaux « Range ») : réponse 206 découpée dans la copie enregistrée. */
const fetching = new Set();
async function ranged(event) {
  const req = event.request;
  const hit = await caches.match(req.url);
  if (!hit) {
    // Première écoute : le son vient du réseau, et une copie complète est enregistrée en parallèle.
    if (!fetching.has(req.url)) {
      fetching.add(req.url);
      event.waitUntil(
        caches
          .open(FILES)
          .then((c) => saveFile(c, req.url))
          .catch(() => {})
          .finally(() => fetching.delete(req.url)),
      );
    }
    return fetch(req);
  }
  refresh(event, req.url, hit);
  const blob = await hit.blob();
  const size = blob.size;
  const m = /bytes=(\d*)-(\d*)/.exec(req.headers.get("range") || "");
  let start = 0;
  let end = size - 1;
  if (m && m[1]) {
    start = Number(m[1]);
    if (m[2]) end = Math.min(Number(m[2]), size - 1);
  } else if (m && m[2]) {
    start = Math.max(0, size - Number(m[2]));
  }
  if (start >= size || start > end) {
    return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
  }
  const part = blob.slice(start, end + 1);
  return new Response(part, {
    status: 206,
    statusText: "Partial Content",
    headers: {
      "Content-Type": hit.headers.get("Content-Type") || "audio/mpeg",
      "Content-Length": String(part.size),
      "Content-Range": `bytes ${start}-${end}/${size}`,
      "Accept-Ranges": "bytes",
    },
  });
}

/** Dernier recours si même la page « hors ligne » n'a pas pu être enregistrée. */
function offlineHtml() {
  const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>Code Maroc</title>
<style>body{margin:0;min-height:100dvh;display:grid;place-items:center;background:#f0f2f5;font-family:system-ui,sans-serif;color:#1f2937;text-align:center;padding:24px;box-sizing:border-box}h1{font-size:22px;margin:0 0 8px}p{margin:0 0 20px;color:#6b7280}button{font:inherit;font-weight:700;border:0;border-radius:14px;padding:14px 22px;background:#1cb0f6;color:#fff}</style></head>
<body><main><h1 id="t">Pas de connexion</h1><p id="d">Cette page n'est pas encore enregistrée sur ton téléphone.</p><button id="b" onclick="location.reload()">Réessayer</button></main>
<script>try{if(localStorage.getItem("codemaroc-lang")==="ar"){document.documentElement.lang="ar";document.documentElement.dir="rtl";t.textContent="لا يوجد اتصال";d.textContent="هذه الصفحة غير محفوظة بعد على هاتفك.";b.textContent="إعادة المحاولة"}}catch(e){}</script></body></html>`;
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8" } });
}

/* ───────────── Téléchargement pour le hors-ligne (piloté par la page Profil) ───────────── */

/** Chemins (sans préfixe d'hébergement) → enregistrés ou non dans les caches. */
async function savedFlags(paths) {
  const shell = await caches.open(SHELL);
  const files = await caches.open(FILES);
  const have = new Set();
  for (const c of [shell, files]) for (const req of await c.keys()) have.add(new URL(req.url).pathname);
  return paths.map((p) => have.has(at(p)));
}

self.addEventListener("message", (event) => {
  const { type, paths = [] } = event.data || {};
  const port = event.ports && event.ports[0];
  const reply = (data) => port && port.postMessage(data);
  if (type === "status") {
    event.waitUntil(savedFlags(paths).then((flags) => reply({ flags })));
  } else if (type === "save") {
    event.waitUntil(
      (async () => {
        const shell = await caches.open(SHELL);
        const files = await caches.open(FILES);
        let failed = 0;
        await eachLimited(paths, 6, async (p) => {
          const ok = isPage(p) ? await savePage(shell, at(p)) : await saveFile(files, at(p));
          if (!ok) failed++;
        });
        reply({ failed });
      })().catch(() => reply({ failed: paths.length })),
    );
  } else if (type === "clear") {
    event.waitUntil(
      (async () => {
        const shell = await caches.open(SHELL);
        const files = await caches.open(FILES);
        const keep = new Set([...OFFLINE.pages, ...OFFLINE.core].map(at));
        keep.add(OFFLINE_PAGE);
        for (const p of paths) {
          const u = at(p);
          if (keep.has(u)) continue;
          await (isPage(p) ? shell : files).delete(u);
        }
        reply({ ok: true });
      })(),
    );
  } else if (type === "version") {
    reply({ version: OFFLINE.version });
  }
});
