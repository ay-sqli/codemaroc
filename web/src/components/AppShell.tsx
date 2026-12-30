"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { LangSync } from "@/lib/i18n";
import { useSession } from "@/lib/session";
import { asset } from "@/lib/base";
import { useGuide } from "@/lib/guide";
import { setupOffline } from "@/lib/offline";
import { ImageZoom } from "./ImageZoom";
import { GameShell } from "./game/GameShell";
import { clickSounds, preloadSounds } from "./game/sounds";
import { CloudSync } from "./CloudSync";
import { NavTracker } from "./BackButton";
import { AuthScreen } from "./auth/AuthScreen";

/** Chargé seulement à l'ouverture : ni ses textes ni ses exercices ne pèsent sur les autres pages. */
const Onboarding = dynamic(() => import("./onboarding/Onboarding"), { ssr: false });

/**
 * Guide interactif, ouvert à la demande (menu, « Plus », profil). À la première visite, c'est la carte qui
 * accueille l'apprenti ; Driss propose le guide après la première étape réussie (components/game/carte).
 */
function GuideGate() {
  const { status } = useSession();
  const guide = useGuide();
  return guide && status === "user" ? <Onboarding /> : null;
}

export { Wordmark, LangSwitch, daysLabel } from "./Chrome";

/** Écran d'attente pendant la vérification de la session. */
function Splash() {
  return (
    <div className="duo grid min-h-dvh place-items-center bg-[var(--duo-canvas)]">
      <img src={asset("/brand/emblem.webp")} alt="Code Maroc" className="h-24 w-auto animate-pulse" />
    </div>
  );
}

/**
 * Cadre de l'application. Un compte est obligatoire : sans session, on affiche l'écran de
 * connexion / inscription. Le back-office (/admin) a son propre cadre et sa propre connexion.
 * Barre latérale + colonne centrale (GameShell) sur toutes les pages, plein écran pendant une étape (/lecon) et au volant (/plateau).
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname() || "/";
  const { status } = useSession();
  // Service worker (app utilisable sans réseau) et bouton « Installer » d'Android.
  useEffect(() => setupOffline(), []);
  const admin = path.startsWith("/admin");
  const bare = path.startsWith("/lecon") || path.startsWith("/plateau");
  const playing = status === "user" && !admin;
  // Sons des boutons, dans toute l'application sauf le back-office.
  useEffect(() => {
    if (!playing) return;
    const id = setTimeout(preloadSounds, 1200);
    const stop = clickSounds();
    return () => {
      clearTimeout(id);
      stop();
    };
  }, [playing]);

  let body: React.ReactNode;
  if (admin) body = children;
  else if (status === "loading") body = <Splash />;
  else if (status === "guest") body = <AuthScreen />;
  else body = bare ? children : <GameShell>{children}</GameShell>;

  return (
    <>
      <LangSync />
      <NavTracker />
      <ImageZoom />
      <CloudSync />
      {body}
      <GuideGate />
    </>
  );
}
