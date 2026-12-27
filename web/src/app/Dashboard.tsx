"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { CHAPTERS, coverOf, getChapter, moduleOf, nameOf } from "@/lib/courses";
import { streak, today, useStore } from "@/lib/store";
import { useBank } from "@/lib/questions";
import { MEMO_ITEMS, memoText, type MemoItem } from "@/lib/memo";
import { countLabel, useLang } from "@/lib/i18n";
import { daysLabel } from "@/components/AppShell";
import { AXIS_ILLUS, Accordion, ButtonLink, ChapterCover, Illustration, ListItem, Panel, SectionHeader } from "@/components/ui";

const FAQ_FR = [
  {
    q: "Comment se déroule l'examen théorique du permis B au Maroc ?",
    a: "L'examen comporte 40 questions projetées en image avec un commentaire audio en arabe. Pour chaque question, tu coches une ou plusieurs cases (1 à 4). Tu disposes d'environ 30 secondes par question. Il faut au moins 32 bonnes réponses sur 40 pour réussir.",
  },
  {
    q: "Par où commencer mes révisions ?",
    a: "Lis les fiches de l'axe « La route » (signalisation), puis « Règles de circulation » : elles représentent la majorité des questions. Après chaque fiche, lance le quiz du chapitre. Les erreurs partent automatiquement dans ton carnet.",
  },
  {
    q: "Comment fonctionne le carnet d'erreurs ?",
    a: "Chaque question ratée revient selon la méthode Leitner : le lendemain, puis après 2, 4 et 8 jours. Une bonne réponse la fait monter d'une boîte, une erreur la renvoie au début. Au bout de 4 bonnes réponses espacées, elle est considérée comme maîtrisée.",
  },
  {
    q: "Les corrigés des questions officielles sont-ils fiables ?",
    a: "Ils sont rédigés à partir des cours Perminou et du code de la route. Quand l'image est peu lisible, la question est marquée « corrigé avec réserve ». Si tu constates une autre réponse sur Perminou, utilise le bouton « Signaler le corrigé ».",
  },
  {
    q: "Ma progression est-elle sauvegardée ?",
    a: "Oui, automatiquement dans ton compte, après chaque réponse : tu la retrouves sur tous tes appareils en te connectant. Depuis la page Progression, tu peux aussi exporter une copie de secours dans un fichier.",
  },
];

const FAQ_AR = [
  {
    q: "كيف يمر الامتحان النظري لرخصة السياقة صنف ب في المغرب ؟",
    a: "يتكون الامتحان من 40 سؤالا تُعرض على شكل صور مع تعليق صوتي باللغة العربية. في كل سؤال تختار خانة واحدة أو أكثر (من 1 إلى 4). لديك حوالي 30 ثانية لكل سؤال. يجب الحصول على 32 جوابا صحيحا على الأقل من أصل 40 للنجاح.",
  },
  {
    q: "من أين أبدأ المراجعة ؟",
    a: "اقرأ ملخصات محور « الطريق » (التشوير)، ثم محور « قواعد السير »: فهما يمثلان أغلب الأسئلة. بعد كل ملخص، أطلق اختبار الدرس. الأخطاء تُضاف تلقائيا إلى دفترك.",
  },
  {
    q: "كيف يعمل دفتر الأخطاء ؟",
    a: "كل سؤال أخطأت فيه يعود إليك حسب طريقة لايتنر: في اليوم الموالي، ثم بعد 2 و4 و8 أيام. الجواب الصحيح يرفعه درجة، والخطأ يعيده إلى البداية. بعد 4 أجوبة صحيحة متباعدة، يُعتبر السؤال متقنا.",
  },
  {
    q: "هل تصحيحات الأسئلة الرسمية موثوقة ؟",
    a: "حُررت انطلاقا من دروس Perminou ومدونة السير. عندما تكون الصورة غير واضحة، يُشار إلى السؤال بعبارة « تصحيح مع تحفظ ». إذا وجدت جوابا مختلفا على Perminou، استعمل زر « الإبلاغ عن التصحيح ».",
  },
  {
    q: "هل يتم حفظ تقدمي ؟",
    a: "نعم، تلقائيا في حسابك بعد كل جواب: تجده على كل أجهزتك عند تسجيل الدخول. ومن صفحة التقدم، يمكنك أيضا تصدير نسخة احتياطية في ملف.",
  },
];

export function Dashboard() {
  const { lang, t } = useLang();
  const answers = useStore((s) => s.answers);
  const srs = useStore((s) => s.srs);
  const read = useStore((s) => s.read);
  const days = useStore((s) => s.days);
  const exams = useStore((s) => s.exams);
  const settings = useStore((s) => s.settings);
  const { bank } = useBank();
  const [tipItem, setTip] = useState<MemoItem | null>(null);
  // Tirage côté client uniquement (évite un écart de rendu serveur / client)
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setTip(MEMO_ITEMS[Math.floor(Math.random() * MEMO_ITEMS.length)]), []);
  const tip = tipItem ? memoText(tipItem, lang) : null;

  const [now] = useState(() => Date.now());
  const dueByChapter = useMemo(() => {
    const m = new Map<string, number>();
    Object.values(srs).forEach((i) => i.box < 5 && i.due <= now && m.set(i.chapter, (m.get(i.chapter) ?? 0) + 1));
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [srs, now]);

  const weak = useMemo(() => {
    const m = new Map<string, { ko: number; seen: number }>();
    bank?.all.forEach((q, id) => {
      const a = answers[id];
      if (!a) return;
      const v = m.get(q.chapter) ?? { ko: 0, seen: 0 };
      v.seen += 1;
      v.ko += a.lastOk ? 0 : 1;
      m.set(q.chapter, v);
    });
    return [...m.entries()].filter(([, v]) => v.ko > 0).sort((a, b) => b[1].ko / b[1].seen - a[1].ko / a[1].seen).slice(0, 3);
  }, [answers, bank]);

  const unread = CHAPTERS.filter((c) => !read[c.slug]);
  const next = unread[0];
  const readCount = CHAPTERS.length - unread.length;
  const todayCount = days[today()] ?? 0;
  const vals = Object.values(answers);
  const successRate = vals.length ? Math.round((vals.filter((a) => a.lastOk).length / vals.length) * 100) : null;
  const lastExam = exams[exams.length - 1];
  const total = bank ? bank.official.length + bank.rules.length + bank.signs.length : 0;
  const modName = (slug: string) => {
    const m = moduleOf(slug);
    return m ? nameOf(m, lang) : "";
  };
  const s = streak(days);

  const qN = (n: number) => countLabel(lang, n, ["question"], ["سؤال", "سؤالان", "أسئلة", "سؤالا"]);
  const errN = (n: number) => countLabel(lang, n, ["erreur"], ["خطأ", "خطآن", "أخطاء", "خطأ"]);

  return (
    <div className="space-y-8">
      {/* L'action suivante, en grand */}
      <section className="surface grid overflow-hidden md:grid-cols-[1fr_1.1fr]">
        <div className="order-2 flex flex-col items-start justify-center gap-2 p-5 sm:p-8 md:order-1">
          <p className="text-sm font-[800] text-brand">{next ? modName(next.slug) : t("Programme terminé", "انتهى البرنامج")}</p>
          <h1 className="t-h1">{next ? nameOf(next, lang) : t("Toutes les fiches sont lues", "قرأت جميع الملخصات")}</h1>
          <p className="text-[15px] text-muted">
            {next
              ? t("Fiche résumée, mindmap, panneaux et quiz corrigé.", "ملخص، خريطة ذهنية، علامات واختبار مصحح.")
              : t("Passe maintenant aux examens blancs et à ton carnet d'erreurs.", "انتقل الآن إلى الامتحانات التجريبية ودفتر أخطائك.")}
          </p>
          <ButtonLink href={next ? `/cours/${next.slug}/` : "/examen/"} size="lg" className="mt-3 max-sm:w-full" iconEnd={<ArrowRight className="size-4" />}>
            {next ? (readCount ? t("Reprendre le cours", "تابع الدرس") : t("Commencer le premier cours", "ابدأ الدرس الأول")) : t("Examen blanc", "امتحان تجريبي")}
          </ButtonLink>
        </div>
        <div className="relative order-1 aspect-[16/9] md:order-2 md:aspect-auto md:min-h-[280px]">
          <Illustration name={next ? AXIS_ILLUS[next.module] : "mode-exam"} />
        </div>
      </section>

      {/* Où j'en suis : trois chiffres, une barre chacun */}
      <section className="grid gap-3 sm:grid-cols-3 sm:gap-4">
        {[
          {
            href: "/examen/",
            label: t("Dernier examen blanc", "آخر امتحان تجريبي"),
            value: lastExam ? `${lastExam.score} / ${lastExam.total}` : "—",
            pct: lastExam ? (lastExam.score / lastExam.total) * 100 : 0,
            hint: t("Il faut 32 bonnes réponses sur 40", "يلزم 32 جوابا صحيحا من 40"),
          },
          {
            href: "/progression/",
            label: t("Réponses justes", "الأجوبة الصحيحة"),
            value: successRate !== null ? `${successRate} %` : "—",
            pct: successRate ?? 0,
            hint: t(`${vals.length} questions vues sur ${total || "…"}`, `${vals.length} من ${total || "…"} سؤالا تمت رؤيتها`),
          },
          {
            href: "/cours/",
            label: t("Fiches lues", "الملخصات المقروءة"),
            value: `${readCount} / ${CHAPTERS.length}`,
            pct: (readCount / CHAPTERS.length) * 100,
            hint: t("54 chapitres au programme", "54 درسا في البرنامج"),
          },
        ].map((k) => (
          <Link key={k.href} href={k.href} className="surface surface-link block p-4 sm:p-5">
            <span className="flex items-baseline justify-between gap-3 sm:block">
              <span className="text-sm font-[700] text-muted">{k.label}</span>
              <span className="duo-h block text-2xl sm:mt-1 sm:text-3xl">
                <span dir="ltr">{k.value}</span>
              </span>
            </span>
            <span className="duo-progress mt-3 block !h-2.5" aria-hidden="true">
              <span style={{ width: `${k.pct}%` }} />
            </span>
            <span className="mt-2 block text-[13px] text-muted">{k.hint}</span>
          </Link>
        ))}
      </section>

      {/* Aujourd'hui : trois panneaux */}
      <section>
        <SectionHeader
          title={t("Ton programme du jour", "برنامجك اليوم")}
          desc={
            lang === "ar"
              ? `${qN(todayCount)} اليوم من أصل هدف ${settings.dailyGoal} · سلسلة ${daysLabel(s, "ar")}`
              : `${todayCount} question${todayCount > 1 ? "s" : ""} faite${todayCount > 1 ? "s" : ""} aujourd'hui sur un objectif de ${settings.dailyGoal} · série de ${daysLabel(s, "fr")}`
          }
        />
        <div className="grid gap-4 lg:grid-cols-3">
          <Panel title={t("À réviser maintenant", "للمراجعة الآن")} href="/erreurs/">
            {dueByChapter.length ? (
              dueByChapter.slice(0, 3).map(([slug, n]) => {
                const c = getChapter(slug);
                if (!c) return null;
                return (
                  <ListItem
                    key={slug}
                    href="/entrainement/session/?mode=notebook"
                    thumb={<ChapterCover compact module={c.module} img={coverOf(c)} />}
                    eyebrow={modName(slug)}
                    title={nameOf(c, lang)}
                    meta={t(`${errN(n)} à revoir`, `${errN(n)} للمراجعة`)}
                  />
                );
              })
            ) : (
              <div className="rounded-[16px] bg-panel p-4 text-sm text-muted">
                {t("Aucune erreur à revoir. Les questions ratées reviendront ici au bon moment.", "لا توجد أخطاء للمراجعة. الأسئلة التي تخطئ فيها ستعود هنا في الوقت المناسب.")}
              </div>
            )}
          </Panel>
          <Panel title={t("Reprendre les cours", "تابع الدروس")} href="/cours/">
            {unread.slice(0, 3).map((c) => (
              <ListItem
                key={c.slug}
                href={`/cours/${c.slug}/`}
                thumb={<ChapterCover compact module={c.module} img={coverOf(c)} />}
                eyebrow={modName(c.slug)}
                title={nameOf(c, lang)}
                meta={t(`Fiche · Mindmap${c.nCards ? ` · ${c.nCards} panneaux` : ""}`, `ملخص · خريطة ذهنية${c.nCards ? ` · ${c.nCards} علامة` : ""}`)}
              />
            ))}
            {!unread.length && <div className="rounded-[16px] bg-panel p-4 text-sm text-muted">{t("Toutes les fiches sont lues.", "قرأت جميع الملخصات.")}</div>}
          </Panel>
          <Panel title={t("Tes points faibles", "نقاط ضعفك")} href="/entrainement/session/?mode=weak">
            {weak.length ? (
              weak.map(([slug, v]) => {
                const c = getChapter(slug);
                if (!c) return null;
                const pct = Math.round(((v.seen - v.ko) / v.seen) * 100);
                return (
                  <ListItem
                    key={slug}
                    href={`/entrainement/session/?mode=chapter&c=${slug}`}
                    thumb={<ChapterCover compact module={c.module} img={coverOf(c)} />}
                    eyebrow={modName(slug)}
                    title={nameOf(c, lang)}
                    meta={t(`${pct} % de réussite · ${qN(v.seen)}`, `${pct} % أجوبة صحيحة · ${qN(v.seen)}`)}
                  />
                );
              })
            ) : (
              <div className="rounded-[16px] bg-panel p-4 text-sm text-muted">
                {t("Fais quelques sessions : les chapitres où tu te trompes le plus apparaîtront ici.", "أنجز بعض الحصص: الدروس التي تخطئ فيها أكثر ستظهر هنا.")}
              </div>
            )}
          </Panel>
        </div>
      </section>

      {/* Examen et astuce du jour */}
      <section className="grid gap-4 lg:grid-cols-2">
        <Link href="/examen/" className="surface surface-link grid grid-cols-[42%_1fr] overflow-hidden">
          <span className="relative block min-h-40">
            <Illustration name="mode-exam" />
          </span>
          <span className="flex flex-col justify-center gap-1 p-4 sm:p-6">
            <span className="t-h3">{t("Passer un examen blanc", "اجتز امتحانا تجريبيا")}</span>
            <span className="text-sm text-muted">{t("40 questions, 30 secondes chacune, comme le jour J.", "40 سؤالا، 30 ثانية لكل سؤال، كما في يوم الامتحان.")}</span>
            <span className="link mt-2 inline-flex items-center gap-1 text-sm">
              {t("Commencer", "ابدأ")} <ArrowRight className="size-4" />
            </span>
          </span>
        </Link>
        <Link href="/memo/" className="surface surface-link grid grid-cols-[42%_1fr] overflow-hidden">
          <span className="relative block min-h-40">
            <Illustration name="mode-memo" />
          </span>
          <span className="flex flex-col justify-center gap-1 p-4 sm:p-6">
            <span className="text-sm font-[800] text-warn">{t("Astuce mémo", "حيلة للحفظ")}</span>
            <span className="text-base font-[800] leading-snug text-ink">
              {tip ? `${tip.q} ${tip.a}` : t("Retiens les chiffres difficiles grâce aux moyens mnémotechniques.", "احفظ الأرقام الصعبة بفضل حيل التذكر.")}
            </span>
            {tip && <span className="line-clamp-3 text-sm text-muted">{tip.hook}</span>}
          </span>
        </Link>
      </section>

      {/* FAQ */}
      <section>
        <h2 className="t-h3 mb-4">{t("Questions fréquentes", "أسئلة شائعة")}</h2>
        <div className="surface px-4 sm:px-6 [&>div]:border-y-0">
          <Accordion key={lang} items={lang === "ar" ? FAQ_AR : FAQ_FR} />
        </div>
      </section>
    </div>
  );
}
