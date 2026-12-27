"use client";

import { useState } from "react";
import { BookText, GitBranch, Images, Target } from "lucide-react";
import { MindMap } from "./MindMap";
import { SignGallery } from "./SignGallery";
import { ButtonLink, Callout, cx } from "./ui";
import { useLang } from "@/lib/i18n";

type Tab = "fiche" | "mindmap" | "panneaux" | "quiz";

export function ChapterTabs({
  md, mdFr, title, titleAr, slug, hasCards, children,
}: { md: string; mdFr: string; title: string; titleAr: string; slug: string; hasCards: boolean; children: React.ReactNode }) {
  const { lang, t } = useLang();
  const [tab, setTab] = useState<Tab>("fiche");
  const items = [
    { id: "fiche" as const, label: t("Fiche", "الملخص"), Icon: BookText },
    { id: "mindmap" as const, label: t("Mindmap", "الخريطة"), Icon: GitBranch },
    ...(hasCards ? [{ id: "panneaux" as const, label: t("Panneaux", "العلامات"), Icon: Images }] : []),
    { id: "quiz" as const, label: t("Quiz", "الاختبار"), Icon: Target },
  ];
  const name = lang === "ar" ? titleAr : title;
  return (
    <div className="space-y-4">
      {/* Onglets de même largeur : toujours tous visibles, même sur un petit téléphone */}
      <div className="sticky top-14 z-20 -mx-4 bg-[var(--c-grey-50)] px-4 py-2 sm:mx-0 sm:px-0 md:top-0">
        <div role="tablist" className="surface flex gap-1 !rounded-[16px] p-1">
          {items.map(({ id, label, Icon }) => (
            <button
              key={id}
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={cx(
                "flex min-h-11 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-[12px] px-1 text-[12px] font-[800] leading-tight transition-colors sm:flex-row sm:gap-2 sm:text-[14px]",
                tab === id ? "bg-brand text-white" : "text-muted hover:bg-panel hover:text-ink",
              )}
            >
              <Icon className="size-[18px] shrink-0" strokeWidth={2.4} aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className={tab === "fiche" ? "" : "hidden"}>{children}</div>
      {tab === "mindmap" && <MindMap md={lang === "ar" ? md : mdFr} title={name} />}
      {tab === "panneaux" && <SignGallery chapter={slug} />}
      {tab === "quiz" && (
        <div className="space-y-4">
          <h2 className="t-h3">{t("Teste tes connaissances", "اختبر معلوماتك")}</h2>
          <p className="text-[15px] text-ink-2">
            {t(
              `Le quiz mélange des questions de reconnaissance des panneaux, des questions de règles et les questions officielles liées à « ${name} ». Chaque réponse est corrigée immédiatement, et tes erreurs sont ajoutées au carnet.`,
              `يمزج الاختبار بين أسئلة التعرف على العلامات، وأسئلة القواعد، والأسئلة الرسمية المرتبطة بدرس « ${name} ». يُصحَّح كل جواب فورا، وتُضاف أخطاؤك إلى الدفتر.`,
            )}
          </p>
          <Callout tone="info" title={t("Comment ça marche", "طريقة الاستعمال")}>
            {t(
              "Choisis ta réponse, valide avec le bouton ou la touche Entrée. Les touches 1 à 4 permettent de répondre au clavier.",
              "اختر جوابك، ثم أكّد بالزر أو بمفتاح الإدخال. تسمح المفاتيح من 1 إلى 4 بالإجابة عبر لوحة المفاتيح.",
            )}
          </Callout>
          <div className="flex flex-wrap gap-3">
            <ButtonLink href={`/entrainement/session/?mode=chapter&c=${slug}`} size="lg">
              {t("Commencer (20 questions)", "ابدأ (20 سؤالا)")}
            </ButtonLink>
            <ButtonLink href={`/entrainement/session/?mode=chapter&c=${slug}&n=999`} variant="secondary" size="lg">
              {t("Toutes les questions", "جميع الأسئلة")}
            </ButtonLink>
          </div>
        </div>
      )}
    </div>
  );
}
