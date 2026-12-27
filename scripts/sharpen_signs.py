# -*- coding: utf-8 -*-
"""
Panneaux nets et bien cadrés.

Les images du cours sont petites (souvent 150 px) et entourées de marges blanches inégales. Ce script
redessine les panneaux « en aplats » à partir de leurs propres pixels : aucune forme n'est inventée.
  1. la palette sert à reconnaître un dessin en aplats (une photo a trop de couleurs) ;
  2. agrandissement, puis chaque bord est raidi entre ses deux couleurs voisines : il redevient net, sans halo ;
  3. marges blanches coupées, même petite marge partout.
Les photos et les dessins en dégradé ne sont pas touchés.

Source : inputs/ (originaux). Sortie : web/public/media/. La liste des images refaites est écrite dans
content/signs_hd.json : scripts/build_app.py ne les écrase pas.

  python scripts/sharpen_signs.py            # toutes les images
  python scripts/sharpen_signs.py a.png b.png --out dossier   # essai
"""
import json
import os
import sys
from concurrent.futures import ProcessPoolExecutor

import cv2
import numpy as np
from PIL import Image

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MEDIA = os.path.join(BASE, 'web', 'public', 'media')
MANIFEST = os.path.join(BASE, 'content', 'signs_hd.json')
TARGET = 600      # grand côté visé, en pixels
SMALL = 420       # au-delà, l'image est déjà assez grande : on coupe seulement ses marges
SS = 2            # sur-échantillonnage pour des bords lisses


def load_rgb(path):
    im = Image.open(path).convert('RGBA')
    bg = Image.new('RGBA', im.size, 'white')
    bg.alpha_composite(im)
    return np.asarray(bg.convert('RGB')).astype(np.float32)


def palette(rgb):
    """Couleurs pleines de l'image, ou None si ce n'est pas un dessin en aplats."""
    k = np.ones((3, 3), np.uint8)
    spread = (cv2.dilate(rgb, k) - cv2.erode(rgb, k)).max(axis=2)
    flat = spread < 14
    if flat.mean() < 0.35:
        return None
    px = rgb[flat]
    bins, inv, n = np.unique((px // 24).astype(np.int32) @ np.array([1, 16, 256]), return_inverse=True, return_counts=True)
    centers = []
    for b in np.argsort(-n):
        c = px[inv == b].mean(axis=0)
        near = [i for i, (d, _) in enumerate(centers) if np.linalg.norm(d - c) < 46]
        if near:
            d, w = centers[near[0]]
            centers[near[0]] = ((d * w + c * n[b]) / (w + n[b]), w + n[b])
        elif n[b] >= max(10, 0.0012 * len(px)):
            centers.append((c, n[b]))
    if not 2 <= len(centers) <= 9:
        return None
    pal = np.array([c for c, _ in centers], np.float32)
    dist = np.linalg.norm(px[:, None] - pal[None], axis=2).min(axis=1)
    if (dist < 30).mean() < 0.985:
        return None
    pal[np.abs(pal - 255).max(axis=1) < 14] = 255
    pal[pal.max(axis=1) < 26] = 0
    return pal


def clean_dust(rgb):
    """Efface un point isolé collé au bord (reste de découpe) qui décentre le panneau. Un point proche
    d'un autre élément (lettre, accent, chiffre) est toujours gardé."""
    ink = ((255 - rgb).max(axis=2) > 28).astype(np.uint8)
    H, W = ink.shape
    n, lab, st, _ = cv2.connectedComponentsWithStats(ink, connectivity=8)
    size, band, out = max(H, W), 0.04 * max(H, W), rgb
    for i in range(1, n):
        x, y, w, h, area = st[i]
        if area > 0.002 * ink.size or max(w, h) > 0.08 * size or min(x, y, W - x - w, H - y - h) > band:
            continue
        gaps = [np.hypot(max(u - x - w, x - u - v, 0), max(t - y - h, y - t - z, 0)) for j, (u, t, v, z, _) in enumerate(st) if j not in (0, i)]
        corner = min(x, W - x - w) < band and min(y, H - y - h) < band
        cut = min(x, y, W - x - w, H - y - h) == 0 and max(w, h) < 0.05 * size      # reste coupé par le bord de l'image
        big_gap = min((g for g, (_, _, v, z, _) in zip(gaps, [r for j, r in enumerate(st) if j not in (0, i)]) if max(v, z) > 0.2 * size), default=0)
        if gaps and (min(gaps) > 0.035 * size or cut and big_gap > 0.01 * size or corner and area <= 0.0015 * ink.size):
            out = out.copy() if out is rgb else out
            out[lab == i] = 255
    return out


def trim_box(rgb):
    """Boîte du dessin, sans les marges blanches."""
    ink = (255 - rgb).max(axis=2) > 28
    ys, xs = np.where(ink)
    if len(ys) == 0:
        return 0, 0, rgb.shape[1], rgb.shape[0]
    return int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1


def redraw(rgb):
    """Agrandit, puis raidit chaque bord entre ses deux couleurs voisines, canal par canal.
    Une ligne fine garde sa couleur et sa place : rien n'est effacé ni ajouté."""
    h, w = rgb.shape[:2]
    k = max(2, int(np.ceil(TARGET / max(h, w)))) * SS
    pad = 4
    src = cv2.copyMakeBorder(rgb, pad, pad, pad, pad, cv2.BORDER_REPLICATE)
    up = cv2.resize(src, ((w + 2 * pad) * k, (h + 2 * pad) * k), interpolation=cv2.INTER_CUBIC)
    up = cv2.GaussianBlur(up, (0, 0), 0.34 * k).clip(0, 255)
    r = int(round(1.15 * k))
    disk = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1))
    lo, hi = cv2.erode(up, disk), cv2.dilate(up, disk)
    span = hi - lo
    t = (up - lo) / np.maximum(span, 1)
    steep = np.clip((t - 0.5) * 3.2 + 0.5, 0, 1)
    steep = steep * steep * (3 - 2 * steep)
    mix = np.clip((span - 12) / 24, 0, 1)      # zones unies : on ne touche pas
    out = lo + span * (t * (1 - mix) + steep * mix)
    p = pad * k
    out = out[p:-p, p:-p]
    return cv2.resize(out, (out.shape[1] // SS, out.shape[0] // SS), interpolation=cv2.INTER_AREA)


def process(job):
    src, dest = job
    try:
        if Image.open(src).format == 'GIF':
            return None
        rgb = load_rgb(src)
    except OSError as e:
        return ('erreur', src, str(e))
    pal = palette(rgb)
    if pal is None:
        return None
    small = max(rgb.shape[:2]) < SMALL
    out = redraw(clean_dust(rgb)) if small else rgb
    h, w = out.shape[:2]
    x0, y0, x1, y1 = trim_box(out)
    cut = max(x0, w - x1, y0, h - y1) / max(w, h)
    if not small and cut < 0.03:
        return None        # schéma ou document déjà bien cadré : l'original reste tel quel
    out = out[y0:y1, x0:x1]
    corners = [out[2, 2], out[2, -3], out[-3, 2], out[-3, -3]]
    full = all((255 - c).max() > 28 for c in corners)      # dessin plein cadre : pas de marge blanche autour
    m = 0 if full else max(4, round(0.025 * max(out.shape[:2])))
    out = cv2.copyMakeBorder(out, m, m, m, m, cv2.BORDER_CONSTANT, value=(255, 255, 255))
    im = Image.fromarray(out.round().clip(0, 255).astype(np.uint8))
    if small or len(im.getcolors(1 << 24)) <= 4000:
        im = im.quantize(128, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    im.save(dest, 'PNG', optimize=True)
    return ('net' if small else 'marges', dest, im.size)


def jobs():
    sys.path.insert(0, os.path.join(BASE, 'scripts'))
    from build_app import safe_name
    found = {}
    for root, _, files in os.walk(os.path.join(BASE, 'inputs')):
        parts = os.path.relpath(root, BASE).replace('\\', '/').split('/')
        if len(parts) < 3:
            continue
        for f in files:
            dest = os.path.join(MEDIA, parts[1], parts[2], safe_name(f))
            if os.path.exists(dest) and f.lower().endswith('.png'):
                found[dest] = os.path.join(root, f)
    return [(s, d) for d, s in found.items()]


def main():
    args = sys.argv[1:]
    if '--out' in args:
        i = args.index('--out')
        todo = [(a, os.path.join(args[i + 1], os.path.basename(a))) for a in args[:i]]
    else:
        todo = jobs()
    with ProcessPoolExecutor(max_workers=max(2, (os.cpu_count() or 4) * 3 // 4)) as ex:
        res = [r for r in ex.map(process, todo, chunksize=8) if r]
    for r in res:
        if r[0] == 'erreur':
            print(r)
    print(f"{len(todo)} images lues, {sum(r[0] == 'net' for r in res)} redessinees, {sum(r[0] == 'marges' for r in res)} recadrees")
    if '--out' not in args:
        urls = sorted('/media/' + os.path.relpath(r[1], MEDIA).replace('\\', '/') for r in res if r[0] != 'erreur')
        with open(MANIFEST, 'w', encoding='utf-8', newline='\n') as f:
            json.dump(urls, f, ensure_ascii=False, indent=0)


if __name__ == '__main__':
    main()
