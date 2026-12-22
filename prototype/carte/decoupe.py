"""Détoure les planches de Gemini (fond magenta) et prépare les images du prototype.
   python prototype/carte/decoupe.py   (PIL, numpy, scipy)"""
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage as nd

HERE = Path(__file__).parent
OUT = HERE / "assets"

# planche -> (dossier, hauteur d'export, noms dans l'ordre de lecture)
SHEETS = {
    "bat": ("deco", 300, ["maison-blanche", "maison-tuiles", "maison-ocre", "riad", "etal", "cafe"]),
    "veg": ("deco", 260, ["palmier", "oranger", "cypres", "figuier", "buisson", "lampadaire", "pots", "agave"]),
    "mon": ("deco", 420, ["phare", "mosquee", "kasbah", "fontaine", "auto-ecole", "station"]),
    "fes": ("deco", 400, ["fes-maison", "bab-boujeloud", "medersa", "tannerie", "fes-poterie", "olivier"]),
    "ifrane": ("deco", 400, ["chalet", "chalet-pierre", "cedre", "lion-ifrane", "sapin", "macaque"]),
    "merzouga": ("deco", 400, ["ksar", "kasbah-sud", "dune", "dromadaire", "tente", "garage"]),
    "marrakech": ("deco", 400, ["maison-rouge", "koutoubia", "menara", "jus-orange", "caleche", "porte-rouge"]),
    "casablanca": ("deco", 400, ["immeuble", "mosquee-hassan", "tours-casa", "tramway", "cinema", "commissariat"]),
    "autoroute": ("deco", 400, ["peage", "eolienne", "aire-repos", "ferme", "depannage", "eucalyptus"]),
    "rabat": ("deco", 400, ["maison-oudayas", "tour-hassan", "oudayas", "tribunal", "pic", "village-berbere", "refuge", "arrivee"]),
    "taxi": ("deco", 300, ["taxi-dos", "taxi-biais", "taxi-face"]),
    "perso": ("ui", 520, ["driss-bravo", "driss-explique", "zerbane"]),
}

def key(path):
    c = np.asarray(Image.open(path).convert("RGB")).astype(float)
    bg = np.median(c[:12].reshape(-1, 3), axis=0)
    m = np.minimum(c[..., 0], c[..., 2]) - c[..., 1]
    full = min(bg[0], bg[2]) - bg[1]
    a = 1 - np.clip((m - 14) / (full * 0.86 - 14), 0, 1)
    a[a < 0.06] = 0
    a[a > 0.94] = 1
    # on retire la part de magenta mélangée au bord, puis ce qui reste de reflet rose
    k = np.maximum(a, 0.12)[..., None]
    f = np.clip((c - (1 - a[..., None]) * bg) / k, 0, 255)
    near = nd.binary_dilation(a < 0.5, iterations=4)
    spill = np.clip(np.minimum(f[..., 0], f[..., 2]) - f[..., 1], 0, None) * near
    f[..., 0] -= spill
    f[..., 2] -= spill
    return np.dstack([f, a * 255]).astype(np.uint8)

def cut(name):
    folder, height, names = SHEETS[name]
    rgba = key(HERE / "sources" / f"{name}.jpg")
    solid = rgba[..., 3] > 110
    lab, n = nd.label(nd.binary_dilation(solid, iterations=5))
    sizes = nd.sum(solid, lab, range(1, n + 1))
    keep = [i + 1 for i in np.argsort(sizes)[::-1][: len(names)]]
    boxes = nd.find_objects(lab)
    H = rgba.shape[0]
    rows = 2 if len(names) > 3 else 1
    keep.sort(key=lambda i: (int((boxes[i - 1][0].start + boxes[i - 1][0].stop) / 2 / (H / rows)), boxes[i - 1][1].start))
    print(name, "restes ignorés :", [int(s) for i, s in enumerate(sizes) if i + 1 not in keep and s > 30])
    (OUT / folder).mkdir(parents=True, exist_ok=True)
    for label, title in zip(keep, names):
        part = rgba.copy()
        part[..., 3] = np.where(lab == label, part[..., 3], 0)
        im = Image.fromarray(part)
        im = im.crop(im.getchannel("A").point(lambda v: 255 if v > 20 else 0).getbbox())
        pad = Image.new("RGBA", (im.width + 8, im.height + 8))
        pad.paste(im, (4, 4))
        s = min(1, height / pad.height)
        # réduction en couleurs prémultipliées : pas de liseré
        p = np.asarray(pad).astype(float)
        p[..., :3] *= p[..., 3:] / 255
        size = (round(pad.width * s), round(pad.height * s))
        ch = [np.asarray(Image.fromarray(p[..., i].astype(np.float32)).resize(size, Image.LANCZOS)) for i in range(4)]
        q = np.dstack(ch)
        al = np.clip(q[..., 3:], 0, 255)
        rgb = np.where(al > 0, q[..., :3] * 255 / np.maximum(al, 1), 0)
        out = Image.fromarray(np.dstack([np.clip(rgb, 0, 255), al]).astype(np.uint8))
        out.save(OUT / folder / f"{title}.webp", quality=90, method=6)

def arch():
    """L'arche est dessinée de biais : on redresse pour que ses deux pieds soient à la même hauteur, de part et d'autre de la route."""
    f = OUT / "deco" / "arrivee.webp"
    im = Image.open(f).convert("RGBA")
    k, ex = 0.26, int(0.26 * im.width) + 2
    c = Image.new("RGBA", (im.width, im.height + 2 * ex))
    c.paste(im, (0, ex))
    c = c.transform(c.size, Image.AFFINE, (1, 0, 0, k, 1, -k * im.width / 2), Image.BICUBIC)
    c.crop(c.getbbox()).save(f, quality=90, method=6)

def peak():
    """Le massif touche le bord de sa case : on taille les deux côtés en pente, avec un trait comme le reste du dessin."""
    from PIL import ImageDraw
    f = OUT / "deco" / "pic.webp"
    im = Image.open(f).convert("RGBA")
    w, h = im.size
    big = Image.new("L", (w * 4, h * 4), 255)
    line = Image.new("L", big.size, 0)
    dm, dl = ImageDraw.Draw(big), ImageDraw.Draw(line)
    for pts in ([(0, 0.76), (0.05, 0.6), (0.085, 0.53), (0.15, 0.36)], [(1, 0.74), (0.955, 0.6), (0.92, 0.55), (0.845, 0.36)]):
        q = [(x * w * 4, y * h * 4) for x, y in pts]
        edge = 0 if pts[0][0] == 0 else w * 4
        dm.polygon([*q, (q[-1][0], 0), (edge, 0)], fill=0)
        dl.line(q, fill=255, width=7, joint="curve")
    a = np.asarray(im).astype(float)
    m = np.asarray(big.resize((w, h), Image.LANCZOS)).astype(float) / 255
    li = np.asarray(line.resize((w, h), Image.LANCZOS)).astype(float)[..., None] / 255 * (a[..., 3:] / 255)
    a[..., :3] = a[..., :3] * (1 - li) + np.array([52, 56, 70]) * li
    a[..., 3] *= m
    Image.fromarray(a.astype(np.uint8)).save(f, quality=90, method=6)

import sys
for s in sys.argv[1:] or SHEETS:
    cut(s)
if not sys.argv[1:] or "rabat" in sys.argv:
    arch()
    peak()
(OUT / "story").mkdir(parents=True, exist_ok=True)
for n in ("driss", "zerbane"):
    Image.open(HERE / "sources" / f"scene-{n}.jpg").convert("RGB").save(OUT / "story" / f"{n}.webp", quality=84, method=6)
