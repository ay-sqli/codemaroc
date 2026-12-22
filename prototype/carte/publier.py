"""Prépare la version en ligne : dossier `en-ligne/`, où les images des questions sont allégées et rangées dans steps.json."""
import base64, io, json, shutil
from pathlib import Path
from PIL import Image
H = Path(__file__).parent
O = H / "en-ligne"
shutil.rmtree(O, ignore_errors=True)
O.mkdir()
for n in ("index.html", "style.css", "app.js", "globe.js"):
    shutil.copy(H / n, O / n)
for d in ("deco", "ui", "story", "sfx"):
    shutil.copytree(H / "assets" / d, O / "assets" / d)
data = json.loads((H / "steps.json").read_text(encoding="utf8"))
seen = {}
for step in data["steps"]:
    for q in step["q"]:
        if not q.get("img"): continue
        if q["img"] not in seen:
            im = Image.open(H / q["img"]).convert("RGBA")
            im.thumbnail((440, 340))
            b = io.BytesIO()
            im.save(b, "WEBP", quality=82)
            seen[q["img"]] = "data:image/webp;base64," + base64.b64encode(b.getvalue()).decode()
        q["img"] = seen[q["img"]]
rows = lambda a: "[\n" + ",\n".join(json.dumps(x, ensure_ascii=False) for x in a) + "\n]"
(O / "steps.json").write_text('{"units":' + rows(data["units"]) + ',"steps":' + rows(data["steps"]) + "}\n", encoding="utf8")
print(len(seen), "images,", (O / "steps.json").stat().st_size // 1024, "Ko")
