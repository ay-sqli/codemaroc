/**
 * Mini-parseur du Markdown des fiches (format produit par scripts/build_app.py) :
 *   # Titre
 *   ## Section
 *   - élément (indentation de 2 espaces = sous-élément), avec <img …> et **gras**.
 */

export interface MdNode {
  html: string;
  img?: string;
  imgClass?: string;
  /** Ligne « très importante » : affichée en encadré. */
  important?: boolean;
  /** Tableau publié en image : clé dans data/tables_fr.json et data/tables_ar.json. */
  table?: string;
  /** Étape numérotée (1️⃣, 2️⃣… en tête de ligne) : pastille avec le chiffre à la place de la puce. */
  step?: number;
  text: string;
  children: MdNode[];
}

export interface MdSection {
  title: string;
  kind: "normal" | "tips" | "traps" | "video";
  items: MdNode[];
}

export interface MdDoc {
  title: string;
  sections: MdSection[];
}

function inline(s: string) {
  return s.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
}

/** Chiffre en touche de clavier (1️⃣) au début d'un texte. */
const KEYCAP = /^(\d)\uFE0F?\u20E3\s*/;

function plain(s: string) {
  return s.replace(/<[^>]+>/g, "").replace(/\*\*/g, "").trim();
}

export function parseMd(md: string): MdDoc {
  const doc: MdDoc = { title: "", sections: [] };
  let section: MdSection | null = null;
  const stack: { depth: number; node: MdNode }[] = [];

  for (const raw of md.split(/\r?\n/)) {
    if (!raw.trim()) continue;
    if (raw.startsWith("# ")) {
      doc.title = raw.slice(2).trim();
      continue;
    }
    if (raw.startsWith("## ")) {
      const title = raw.slice(3).trim();
      const kind = /نصائح المدرب|Astuces du moniteur/.test(title) ? "tips" : /فخاخ|Pièges d'examen/.test(title) ? "traps" : title.includes("Perminou") ? "video" : "normal";
      section = { title, kind, items: [] };
      doc.sections.push(section);
      stack.length = 0;
      continue;
    }
    const m = raw.match(/^(\s*)-\s+(.*)$/);
    if (!m || !section) continue;
    const depth = Math.floor(m[1].length / 2);
    const important = m[2].startsWith("[!]");
    const marked = important ? m[2].slice(3).trim() : m[2];
    const tb = marked.match(/^\[table:([^\]]+)\]\s*/);
    const line = tb ? marked.slice(tb[0].length) : marked;
    const st = line.match(KEYCAP);
    const body = st ? line.slice(st[0].length) : line;
    // Image en tête de ligne = illustration de la ligne ; ailleurs, petite image dans le texte.
    const im = body.match(/^<img src="([^"]+)"(?: class="(\w+)")?>/);
    const rest = im ? body.slice(im[0].length).trim() : body;
    const node: MdNode = {
      html: inline(rest.replace(/<img src="([^"]+)"[^>]*>\s*/g, '<img src="$1" alt="" class="picto" data-zoom loading="lazy"> ')),
      img: im?.[1],
      imgClass: im?.[2],
      important,
      table: tb?.[1],
      step: st ? Number(st[1]) : undefined,
      text: plain(body),
      children: [],
    };
    while (stack.length && stack[stack.length - 1].depth >= depth) stack.pop();
    if (stack.length) stack[stack.length - 1].node.children.push(node);
    else section.items.push(node);
    stack.push({ depth, node });
  }
  return doc;
}

/** Sépare « 🛑 1. Titre » en morceaux pour l'affichage. */
export function splitTitle(raw: string) {
  // « 1️⃣ 2️⃣ 3️⃣ 1. Titre » : un seul repère suffit.
  // Espace insécable avant « ? ! : ; » : le signe ne passe jamais seul à la ligne.
  const t = raw.replace(/^(?:\d\uFE0F?\u20E3\s*)+(?=\d\uFE0F?\u20E3)/, "")
    .replace(/ ([?!:;»])/g, "\u00a0$1")
    // « sont-ils » : pas de coupure après le trait d'union (U+2060, invisible).
    .replace(/-(?=(?:ils?|elles?|on|t-)(?![A-Za-zÀ-ÿ]))/g, "-\u2060");
  const m = t.match(/^(\S+)\s+(?:(\d+)\.\s*)?(.*)$/u);
  if (!m) return { emoji: "", num: "", title: t };
  return { emoji: m[1], num: m[2] ?? "", title: m[3].trim() };
}
