"use client";

import { useMemo } from "react";
import { Check } from "lucide-react";
import { markRead, useStore } from "@/lib/store";
import { useBank } from "@/lib/questions";
import { Button, ButtonLink } from "./ui";
import { countLabel, useLang } from "@/lib/i18n";

/** Boutons d'action de l'en-tête d'un chapitre. */
export function ChapterActions({ slug }: { slug: string }) {
  const { t } = useLang();
  const read = useStore((s) => s.read[slug]);
  return (
    <div className="flex items-center gap-2 max-sm:w-full">
      <Button variant="secondary" size="lg" className="max-sm:!px-4" onClick={() => markRead(slug)} icon={<Check className={read ? "size-4 text-ok" : "size-4"} strokeWidth={3} />}>
        {read ? t("Lue", "مقروء") : t("J'ai lu", "قرأته")}
      </Button>
      <ButtonLink href={`/entrainement/session/?mode=chapter&c=${slug}`} size="lg" className="max-sm:flex-1 max-sm:!px-3">
        {t("Commencer le quiz", "ابدأ الاختبار")}
      </ButtonLink>
    </div>
  );
}

/** Score de l'utilisateur sur les questions du chapitre. */
export function ChapterScore({ slug }: { slug: string }) {
  const { lang, t } = useLang();
  const answers = useStore((s) => s.answers);
  const { bank } = useBank();
  const qN = (n: number) => countLabel(lang, n, ["question"], ["سؤال", "سؤالان", "أسئلة", "سؤالا"]);
  const s = useMemo(() => {
    let total = 0;
    let seen = 0;
    let ok = 0;
    bank?.all.forEach((q, id) => {
      if (q.chapter !== slug) return;
      total++;
      const a = answers[id];
      if (a) {
        seen++;
        if (a.lastOk) ok++;
      }
    });
    return { total, seen, ok };
  }, [answers, bank, slug]);
  const pct = s.seen ? Math.round((s.ok / s.seen) * 100) : 0;
  return (
    <div className="min-w-0 sm:w-64">
      <p className="flex items-baseline justify-between gap-3 text-sm">
        <span className="font-[800] text-ink">
          {s.seen ? t(`${pct} % de réussite`, `${pct} % أجوبة صحيحة`) : t("Pas encore commencé", "لم تبدأ بعد")}
        </span>
        <span className="font-[700] text-muted">{s.seen ? <span dir="ltr">{`${s.seen} / ${s.total}`}</span> : s.total ? qN(s.total) : ""}</span>
      </p>
      <div className="duo-progress mt-1.5 !h-2.5" aria-hidden="true">
        <span style={{ width: `${s.total ? (s.seen / s.total) * 100 : 0}%` }} />
      </div>
    </div>
  );
}
