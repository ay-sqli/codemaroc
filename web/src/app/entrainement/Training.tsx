"use client";

import { BackBar } from "@/components/BackButton";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { MODULES, nameOf } from "@/lib/courses";
import { countLabel, useLang } from "@/lib/i18n";
import { BankCounts } from "@/components/BankCounts";
import { AXIS_ILLUS, Badge, Illustration, PageHeader, ProductCard, SectionHeader, buttonClass, cx } from "@/components/ui";

type ModeCard = { mode: string; title: [string, string]; desc: [string, string] };

const MODES: ModeCard[] = [
  {
    mode: "mix",
    title: ["Session du jour", "حصة اليوم"],
    desc: ["Priorité à ce que tu n'as jamais vu ou que tu rates.", "الأولوية لما لم تره من قبل أو لما تخطئ فيه."],
  },
  {
    mode: "official",
    title: ["Questions officielles", "الأسئلة الرسمية"],
    desc: ["La banque Perminou, corrigée et expliquée.", "بنك أسئلة Perminou: صورة + صوت بالعربية، مصحح."],
  },
  {
    mode: "rules",
    title: ["Règles et chiffres", "القواعد والأرقام"],
    desc: ["Vitesses, distances, points, amendes, priorités.", "السرعات، المسافات، النقط، الغرامات، الأسبقية."],
  },
  {
    mode: "signs",
    title: ["Panneaux et schémas", "العلامات والرسوم"],
    desc: ["Reconnaître les panneaux de tous les chapitres.", "التعرف على علامات جميع الدروس."],
  },
  {
    mode: "weak",
    title: ["Mes points faibles", "نقاط ضعفي"],
    desc: ["Les questions où tu te trompes le plus souvent.", "الأسئلة التي تخطئ فيها أكثر."],
  },
  {
    mode: "notebook",
    title: ["Carnet d'erreurs", "دفتر الأخطاء"],
    desc: ["Révision espacée de tes erreurs (méthode Leitner).", "مراجعة متباعدة لأخطائك (طريقة لايتنر)."],
  },
  {
    mode: "new",
    title: ["Jamais vues", "أسئلة جديدة"],
    desc: ["Uniquement des questions que tu n'as jamais faites.", "فقط الأسئلة التي لم تجب عنها من قبل."],
  },
];

export function Training() {
  const { lang, t } = useLang();
  const L = (p: [string, string]) => (lang === "ar" ? p[1] : p[0]);
  const [main, ...others] = MODES;
  return (
    <div className="space-y-8">
      <div className="space-y-4">
        <BackBar items={[{ label: t("Accueil", "الرئيسية"), href: "/" }, { label: t("S'entraîner", "التمرن") }]} />
        <PageHeader
          title={t("S'entraîner", "التمرن")}
          desc={t(
            "Correction immédiate après chaque question : explication, règle à retenir, schéma interactif et lien vers le cours. Chaque erreur part dans ton carnet pour revenir au bon moment.",
            "تصحيح فوري بعد كل سؤال: شرح، قاعدة للحفظ، رسم تفاعلي ورابط نحو الدرس. كل خطأ يُضاف إلى دفترك ليعود إليك في الوقت المناسب.",
          )}
        />
        <BankCounts />
      </div>

      {/* La session du jour en grand : c'est l'action conseillée. */}
      <Link href={`/entrainement/session/?mode=${main.mode}`} className="surface surface-link group grid overflow-hidden md:grid-cols-[1.15fr_1fr]">
        <span className="relative block aspect-[16/9] md:aspect-auto md:min-h-[260px]">
          <Illustration name={`mode-${main.mode}`} />
        </span>
        <span className="flex flex-col items-start justify-center gap-2 p-5 sm:p-8">
          <Badge tone="brand">{t("Recommandé", "موصى به")}</Badge>
          <span className="t-h2">{L(main.title)}</span>
          <span className="text-[15px] text-muted">{L(main.desc)}</span>
          <span className={cx(buttonClass("primary", "lg"), "mt-3 max-sm:w-full")}>
            {t("Commencer", "ابدأ")} <ArrowRight className="size-4" />
          </span>
        </span>
      </Link>

      {/* Pratique : le plateau de l'examen de conduite, au volant. */}
      <Link href="/plateau/" className="surface surface-link group grid overflow-hidden md:grid-cols-[1.15fr_1fr]">
        <span className="relative block aspect-[16/9] md:aspect-auto md:min-h-[220px]">
          <Illustration name="mode-plateau" />
        </span>
        <span className="flex flex-col items-start justify-center gap-2 p-5 sm:p-8">
          <Badge tone="brand">{t("Examen pratique", "الامتحان التطبيقي")}</Badge>
          <span className="t-h2">{t("Épreuve de manœuvres en 3D", "اختبار المناورات ثلاثي الأبعاد")}</span>
          <span className="text-[15px] text-muted">
            {t("Au volant d'une 308 : embrayage, vitesses, marche arrière, créneau et garage, sur un terrain à l'échelle.", "خلف مقود 308: القابض، السرعات، الرجوع إلى الخلف، التوقف والمرآب، على ساحة بمقياس حقيقي.")}
          </span>
          <span className={cx(buttonClass("secondary", "lg"), "mt-3 max-sm:w-full")}>
            {t("Prendre le volant", "ابدأ القيادة")} <ArrowRight className="size-4 rtl:rotate-180" />
          </span>
        </span>
      </Link>

      <section>
        <SectionHeader title={t("Choisir un entraînement", "اختر تمرينا")} />
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {[
            ...others.map((m) => ({ ...m, href: `/entrainement/session/?mode=${m.mode}` })),
            { mode: "exam", href: "/examen/", title: ["Examen blanc", "امتحان تجريبي"], desc: ["40 questions, 32 bonnes réponses pour réussir.", "40 سؤالا، ويلزم 32 جوابا صحيحا للنجاح."] },
            { mode: "memo", href: "/memo/", title: ["Astuces mémo", "حيل الحفظ"], desc: ["5 minutes de rappel avant une session.", "5 دقائق من التذكير قبل كل حصة."] },
          ].map(({ mode, href, title, desc }) => (
            <ProductCard key={mode} href={href} media={<Illustration name={`mode-${mode}`} />} title={L(title as [string, string])} subtitle={L(desc as [string, string])} />
          ))}
        </div>
      </section>

      <section>
        <SectionHeader title={t("Par axe de formation", "حسب محور التكوين")} desc={t("30 questions mélangées sur l'ensemble d'un axe.", "30 سؤالا ممزوجة تشمل محورا كاملا.")} />
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
          {MODULES.map((m) => (
            <ProductCard
              key={m.id}
              href={`/entrainement/session/?mode=module&c=${m.id}&n=30`}
              media={<Illustration name={AXIS_ILLUS[m.id]} />}
              title={nameOf(m, lang)}
              subtitle={countLabel(lang, m.chapters.length, ["chapitre"], ["درس", "درسان", "دروس", "درسا"])}
            />
          ))}
        </div>
      </section>
    </div>
  );
}
