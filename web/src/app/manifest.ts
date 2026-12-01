import type { MetadataRoute } from "next";
import { asset } from "@/lib/base";

export const dynamic = "force-static";

/** Permet « Ajouter à l'écran d'accueil » sur téléphone (ouverture plein écran, icône codemaroc). Hors ligne : public/sw.js. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: asset("/"),
    name: "Code Maroc — Révision du permis B",
    short_name: "Code Maroc",
    description: "Cours, mindmaps et examens blancs pour l'examen théorique du permis B.",
    lang: "fr",
    categories: ["education"],
    start_url: asset("/"),
    scope: asset("/"),
    display: "standalone",
    // Fond de l'écran de lancement (gris clair de l'app) et barre d'état (blanc de la barre du haut).
    background_color: "#f0f2f5",
    theme_color: "#ffffff",
    icons: [
      { src: asset("/icon-192.png"), sizes: "192x192", type: "image/png", purpose: "any" },
      { src: asset("/icon-512.png"), sizes: "512x512", type: "image/png", purpose: "any" },
      { src: asset("/icon-512.png"), sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
