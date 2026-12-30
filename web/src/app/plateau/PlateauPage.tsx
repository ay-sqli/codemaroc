"use client";

import { useRouter } from "next/navigation";
import { Plateau } from "@/components/plateau/Plateau";
import { useStore } from "@/lib/store";

/** Simulation 3D du plateau, plein écran. Chargée avec la page : elle marche donc aussi hors ligne. */
export function PlateauPage() {
  const router = useRouter();
  const sound = useStore((s) => s.game.sound);
  const exit = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    router.push("/entrainement/");
  };
  return <Plateau sound={sound} onExit={exit} />;
}
