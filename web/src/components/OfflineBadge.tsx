"use client";

import Link from "next/link";
import { CloudOff } from "lucide-react";
import { useLang } from "@/lib/i18n";
import { useOnline } from "@/lib/offline";
import { cx } from "./ui";

/**
 * Signale l'absence de réseau : pastille dans la barre du haut (téléphone), étiquette en bas à droite (ordinateur).
 * Un appui ouvre le Profil, où se trouve « Utiliser sans réseau ».
 */
export function OfflineBadge({ variant }: { variant: "header" | "floating" }) {
  const online = useOnline();
  const { t } = useLang();
  if (online) return null;
  const label = t("Hors ligne : tes réponses sont gardées sur cet appareil", "غير متصل: أجوبتك محفوظة على هذا الجهاز");
  if (variant === "header") {
    return (
      <Link
        href="/profil/?onglet=compte"
        aria-label={label}
        title={label}
        className="grid size-9 shrink-0 place-items-center rounded-full border-2 border-[#ffd2d2] bg-[#fff1f1] text-[#c0392b]"
      >
        <CloudOff className="size-[18px]" strokeWidth={2.4} />
      </Link>
    );
  }
  return (
    <Link
      href="/profil/?onglet=compte"
      title={label}
      className={cx(
        "fixed bottom-4 end-4 z-40 hidden items-center gap-2 rounded-full border-2 border-[#ffd2d2] bg-white px-4 py-2 text-[13px] font-[800] text-[#c0392b] shadow-[0_3px_0_#ffd2d2] md:flex",
      )}
    >
      <CloudOff className="size-4" strokeWidth={2.4} /> {t("Hors ligne", "غير متصل")}
    </Link>
  );
}
