"""Sons de l'interface tirés de la bibliothèque du projet UX-reels, recoupés pour l'application.

    python scripts/build-sfx.py "<dossier UX-reels>/public"

Seuls des sons Mixkit et Pixabay sont repris : le dépôt est public et la licence Envato Elements ne permet pas
d'y déposer ses fichiers. Mixkit (Sound Effects Free License : jeux vidéo, usage éducatif et commercial) et
Pixabay (Content License) n'exigent pas de mention, mais interdisent de redistribuer les sons seuls.

Chaque son est coupé (début, durée), mis en mono, ramené au même niveau et fondu à la fin → public/sfx/<nom>.mp3
"""
import subprocess
import sys
from pathlib import Path

import numpy as np

SR = 44100
OUT = Path(__file__).resolve().parent.parent / "public" / "sfx"

# nom : (fichier, début s, durée s, fondu s, origine)
SOUNDS = {
    "pop": ("sfx/pop-soft.wav", 0.0, 0.30, 0.08, "Pixabay, mikeaveloo, soft_pop 538611"),
    "open": ("sfx/whoosh-simple.wav", 0.04, 0.50, 0.15, "Pixabay, dragon-studio, simple whoosh 382724"),
    "locked": ("audio/sfx/mech/lock-quick.mp3", 0.0, 0.32, 0.10, "Mixkit, lock-quick"),
    "page": ("sfx/page-turn-single-mixkit.wav", 0.03, 0.40, 0.10, "Mixkit 1104"),
    "switch": ("audio/sfx/ui/switch-tap.mp3", 0.0, 0.22, 0.08, "Mixkit, switch-tap"),
    "coins": ("sfx/mech-coins-handling-mixkit.wav", 0.04, 0.55, 0.15, "Mixkit 1939"),
    "star": ("sfx/ui-game-confirm-selection-2.wav", 0.0, 0.85, 0.35, "Pixabay, vadim_makes_sound, game ui confirm 547852"),
    "combo": ("sfx/success-coin-win-mixkit.wav", 0.0, 1.30, 0.50, "Mixkit 1992"),
    "city": ("sfx/success.wav", 0.06, 2.60, 1.20, "Pixabay, meldix, success 340660"),
    "fly": ("audio/sfx/transition/air-woosh-quick.mp3", 0.0, 1.10, 0.45, "Mixkit, air-woosh-quick"),
    "rush": ("sfx/whoosh-epic.wav", 0.10, 1.70, 0.70, "Pixabay, dragon-studio, epic whoosh 478371"),
    "notch": ("sfx/ui-screen-tap.wav", 0.495, 0.10, 0.05, "Pixabay, freesound_community, screen tap 38717"),
}


def main(src: Path):
    for name, (file, start, dur, fade, _) in SOUNDS.items():
        raw = subprocess.run(["ffmpeg", "-v", "error", "-ss", str(start), "-t", str(dur), "-i", str(src / file), "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True).stdout
        x = np.frombuffer(raw, np.float32).copy()
        # Souffle avant l'attaque : on démarre 4 ms avant que le son dépasse 3 % de son maximum.
        first = int(np.argmax(np.abs(x) > 0.03 * np.abs(x).max()))
        x = x[max(0, first - int(0.004 * SR)):]
        # Même niveau pour tous : 40 ms les plus fortes à -15 dB, sans dépasser -1,5 dB en crête.
        n = int(0.04 * SR)
        loud = np.sqrt(np.convolve(x * x, np.ones(n) / n, "same").max())
        x *= min(10 ** (-15 / 20) / loud, 10 ** (-1.5 / 20) / np.abs(x).max())
        k = int(fade * SR)
        x[-k:] *= np.cos(np.linspace(0, np.pi / 2, k)) ** 2
        x[: int(0.002 * SR)] *= np.linspace(0, 1, int(0.002 * SR))
        dst = OUT / f"{name}.mp3"
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "-", "-map_metadata", "-1", "-c:a", "libmp3lame", "-b:a", "96k", str(dst)], input=x.astype(np.float32).tobytes(), check=True)
        print(f"{name:8} {len(x) / SR:.2f} s  crête {20 * np.log10(np.abs(x).max()):5.1f} dB  attaque {np.argmax(np.abs(x) > 0.5 * np.abs(x).max()) / SR * 1000:4.0f} ms  {dst.stat().st_size // 1024} Ko")


if __name__ == "__main__":
    main(Path(sys.argv[1]))
