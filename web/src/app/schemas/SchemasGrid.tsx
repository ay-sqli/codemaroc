"use client";

import { BackBar } from "@/components/BackButton";
import { useEffect, useState } from "react";
import { Play } from "lucide-react";
import { SCHEMAS, SchemaModal } from "@/components/schemas";
import { schemaDesc, schemaTitle } from "@/lib/schemaMeta";
import { useLang } from "@/lib/i18n";
import { Illustration, PageHeader } from "@/components/ui";

export function SchemasGrid() {
  const { lang, t } = useLang();
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    const read = () => {
      const h = window.location.hash.slice(1);
      if (h && SCHEMAS[h]) setOpen(h);
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  return (
    <div className="space-y-8">
      <div className="space-y-4">
        <BackBar items={[{ label: t("Accueil", "الرئيسية"), href: "/" }, { label: t("Schémas interactifs", "الرسوم التفاعلية") }]} />
        <PageHeader
          title={t("Schémas interactifs", "الرسوم التفاعلية")}
          desc={t(
            "Comprendre plutôt qu'apprendre par cœur : manipule les situations (vitesse, priorités, ronds-points, feux, sanctions…). Ces schémas s'ouvrent aussi depuis la correction d'une question ratée.",
            "افهم بدل أن تحفظ عن ظهر قلب: جرّب الوضعيات بنفسك (السرعة، الأسبقية، المدارات، الأضواء، العقوبات…). تُفتح هذه الرسوم أيضا من تصحيح كل سؤال أخطأت فيه.",
          )}
        />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
        {Object.entries(SCHEMAS).map(([id, s]) => (
          <button key={id} onClick={() => setOpen(id)} className="surface surface-link group flex flex-col overflow-hidden text-start">
            <span className="relative block aspect-[16/9] w-full overflow-hidden bg-panel">
              <Illustration name={`schema-${id}`} />
              <span className="absolute bottom-2 end-2 grid size-9 place-items-center rounded-full bg-white text-brand shadow-[0_2px_0_rgb(0_0_0/0.2)]" aria-hidden="true">
                <Play className="size-4 translate-x-px fill-current" />
              </span>
            </span>
            <span className="flex flex-1 flex-col gap-1 p-3 sm:p-4">
              <span className="text-[15px] font-[800] leading-snug text-ink sm:text-base">{schemaTitle(s, lang)}</span>
              <span className="text-[13px] leading-snug text-muted sm:text-sm">{schemaDesc(s, lang)}</span>
            </span>
          </button>
        ))}
      </div>
      {open && (
        <SchemaModal
          id={open}
          onClose={() => {
            setOpen(null);
            history.replaceState(null, "", window.location.pathname);
          }}
        />
      )}
    </div>
  );
}
