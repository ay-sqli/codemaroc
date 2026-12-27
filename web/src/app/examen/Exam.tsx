"use client";

import { BackBar } from "@/components/BackButton";
import { useCallback, useMemo, useState } from "react";
import { useBank } from "@/lib/questions";
import { buildExam } from "@/lib/select";
import { recordExam, updateSettings, useStore } from "@/lib/store";
import type { Question } from "@/lib/types";
import { QuizPlayer, type QuizResult } from "@/components/QuizPlayer";
import { Results } from "@/components/Results";
import { Badge, Button, Callout, EmptyState, Illustration, Switch, cx } from "@/components/ui";
import { fmtDate, useLang } from "@/lib/i18n";

export function Exam() {
  const { lang, t } = useLang();
  const { bank } = useBank();
  const settings = useStore((s) => s.settings);
  const exams = useStore((s) => s.exams);
  const [qs, setQs] = useState<Question[] | null>(null);
  const [done, setDone] = useState<{ r: QuizResult[]; s: number } | null>(null);

  const best = useMemo(() => exams.reduce((m, e) => Math.max(m, e.score), 0), [exams]);
  const passed = exams.filter((e) => e.score >= Math.ceil(e.total * 0.8)).length;
  const history = [...exams].reverse().slice(0, 10);

  const finish = useCallback((r: QuizResult[], s: number) => {
    recordExam({ ts: Date.now(), score: r.filter((x) => x.ok).length, total: r.length, seconds: s, wrong: r.filter((x) => !x.ok).map((x) => x.q.id) });
    setDone({ r, s });
  }, []);

  if (done)
    return (
      <Results
        results={done.r}
        seconds={done.s}
        exam
        onRestart={() => {
          setDone(null);
          setQs(null);
        }}
      />
    );
  if (qs) return <QuizPlayer questions={qs} mode="exam" title={t("Examen blanc", "امتحان تجريبي")} onFinish={finish} onQuit={() => setQs(null)} />;

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <BackBar items={[{ label: t("Accueil", "الرئيسية"), href: "/" }, { label: t("Examen blanc", "امتحان تجريبي") }]} />
      <section className="surface overflow-hidden">
        <div className="relative aspect-[16/9] sm:aspect-[21/9]">
          <Illustration name="mode-exam" />
        </div>
        <div className="space-y-5 p-5 sm:p-8">
          <div className="space-y-2">
            <h1 className="t-h1">{t("Examen blanc du permis\u00a0B", "الامتحان التجريبي لرخصة السياقة صنف ب")}</h1>
            <p className="text-base text-ink-2">
              {t(
                "Comme le jour J : une image et des cases 1 à 4 avec une ou plusieurs bonnes réponses. La correction n'apparaît qu'à la fin.",
                "كما في يوم الامتحان: صورة، وتسجيل صوتي بالعربية، وخانات من 1 إلى 4 بجواب صحيح واحد أو أكثر. لا يظهر التصحيح إلا في النهاية.",
              )}
            </p>
          </div>
          <dl className="grid grid-cols-3 gap-2 text-center sm:gap-3">
            {[
              { v: "40", l: t("questions officielles", "سؤالا رسميا") },
              { v: t("30 s", "30 ث"), l: t("par question", "لكل سؤال") },
              { v: "32", l: t("bonnes réponses pour réussir", "جوابا صحيحا للنجاح") },
            ].map((x) => (
              <div key={x.l} className="flex flex-col-reverse justify-end rounded-[12px] bg-panel px-2 py-3">
                <dt className="text-[13px] leading-snug text-muted">{x.l}</dt>
                <dd className="duo-h text-2xl sm:text-3xl">{x.v}</dd>
              </div>
            ))}
          </dl>
          <Button size="lg" className="w-full" disabled={!bank} onClick={() => bank && setQs(buildExam(bank))}>
            {bank ? t("Commencer l'examen", "ابدأ الامتحان") : t("Chargement…", "جار التحميل…")}
          </Button>
          <p className="hidden text-center text-sm text-muted md:block">{t("Au clavier : touches 1 à 4, puis Entrée.", "بلوحة المفاتيح: المفاتيح من 1 إلى 4، ثم مفتاح الإدخال.")}</p>
        </div>
      </section>

      <section className="surface p-5">
        <h2 className="t-h4 mb-1">{t("Réglages", "الإعدادات")}</h2>
        <div className="divide-y divide-line">
          <Switch checked={settings.timer} onChange={(v) => updateSettings({ timer: v })} label={t("Chronomètre de 30 secondes par question", "مؤقت 30 ثانية لكل سؤال")} />
          {lang === "ar" && <Switch checked={settings.autoAudio} onChange={(v) => updateSettings({ autoAudio: v })} label="التشغيل التلقائي للصوت" />}
        </div>
      </section>

      <section>
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="t-h3">{t("Tes tentatives", "محاولاتك")}</h2>
          {exams.length > 0 && (
            <p className="text-sm text-muted">
              {t("Meilleure note :", "أفضل نقطة:")} <b className="font-semibold text-ink"><span dir="ltr">{best} / 40</span></b> ·{" "}
              {t(`${passed} réussite${passed > 1 ? "s" : ""} sur ${exams.length}`, `${passed} نجاح من أصل ${exams.length}`)}
            </p>
          )}
        </div>
        {history.length ? (
          <ul className="surface divide-y divide-line overflow-hidden">
            {history.map((e) => {
              const ok = e.score >= Math.ceil(e.total * 0.8);
              return (
                <li key={e.ts} className="flex items-center gap-4 px-4 py-3 sm:px-5">
                  <span className={cx("duo-h w-20 shrink-0 text-xl", ok ? "!text-ok" : "!text-ko")} dir="ltr">
                    {e.score} / {e.total}
                  </span>
                  <span className="min-w-0 flex-1 text-[13px] leading-snug text-muted sm:text-sm">
                    <span className="block font-[700] text-ink-2">{fmtDate(e.ts, lang, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
                    {t(`${Math.floor(e.seconds / 60)} min ${e.seconds % 60} s`, `${Math.floor(e.seconds / 60)} د ${e.seconds % 60} ث`)}
                  </span>
                  <Badge tone={ok ? "success" : "error"} className="shrink-0 whitespace-nowrap">
                    {ok ? t("Réussi", "ناجح") : t("Non réussi", "غير ناجح")}
                  </Badge>
                </li>
              );
            })}
          </ul>
        ) : (
          <EmptyState
              mascot="timer"
            title={t("Aucune tentative pour l'instant", "لا توجد محاولات حتى الآن")}
            desc={t(
              "Ta première note apparaîtra ici. Conseil : fais au moins un examen blanc par jour la dernière semaine.",
              "ستظهر نقطتك الأولى هنا. نصيحة: اجتز امتحانا تجريبيا واحدا على الأقل كل يوم خلال الأسبوع الأخير.",
            )}
          />
        )}
      </section>

      <Callout tone="info" title={t("Bon à savoir", "معلومة مفيدة")}>
        {t(
          "Les questions sont tirées au hasard dans les 398 questions officielles de Perminou. Chaque erreur est ajoutée à ton carnet pour être revue plus tard.",
          "تُختار الأسئلة عشوائيا من بين 398 سؤالا رسميا من Perminou. يُضاف كل خطأ إلى دفترك لمراجعته لاحقا.",
        )}
      </Callout>
    </div>
  );
}
