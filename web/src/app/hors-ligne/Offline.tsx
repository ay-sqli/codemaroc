"use client";

import Link from "next/link";
import { CloudDownload, House, RefreshCw } from "lucide-react";
import { useLang } from "@/lib/i18n";
import { Mascot } from "@/components/game/Mascot";

export function Offline() {
  const { t } = useLang();
  return (
    <div className="mx-auto max-w-[520px] py-6 text-center sm:py-10">
      <Mascot pose="sleep" size={120} className="mx-auto" />
      <h1 className="duo-h mt-4 text-[24px]">{t("Pas de connexion", "لا يوجد اتصال بالإنترنت")}</h1>
      <p className="mt-2 text-[15px] font-semibold text-[var(--duo-muted)]">
        {t(
          "Cette page n'est pas encore enregistrée sur ton téléphone. Les pages déjà ouvertes restent disponibles.",
          "هذه الصفحة غير محفوظة بعد على هاتفك. الصفحات التي فتحتها من قبل تبقى متاحة.",
        )}
      </p>
      <p className="mt-2 text-[14px] font-semibold text-[var(--duo-muted)]">
        {t(
          "Tes réponses sont gardées sur l'appareil et seront envoyées dans ton compte au retour du réseau.",
          "أجوبتك محفوظة على الجهاز وسترسل إلى حسابك عند عودة الشبكة.",
        )}
      </p>
      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        <button onClick={() => location.reload()} className="duo-btn duo-btn-blue !min-h-12">
          <RefreshCw className="size-4" /> {t("Réessayer", "إعادة المحاولة")}
        </button>
        <Link href="/" className="duo-btn duo-btn-ghost !min-h-12">
          <House className="size-4" /> {t("Accueil", "الرئيسية")}
        </Link>
      </div>
      <Link href="/profil/?onglet=compte" className="duo-card mt-6 flex items-center gap-3 p-4 text-start">
        <CloudDownload className="size-7 shrink-0 text-[var(--duo-blue)]" />
        <span className="text-[14px] font-[700] text-[var(--duo-ink)]">
          {t(
            "Pour tout avoir sans réseau : Profil, puis « Utiliser sans réseau ».",
            "لتتوفر على كل شيء بدون إنترنت: الملف الشخصي، ثم « الاستعمال بدون إنترنت ».",
          )}
        </span>
      </Link>
    </div>
  );
}
