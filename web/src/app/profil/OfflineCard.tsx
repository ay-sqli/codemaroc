"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { CircleCheck, CloudDownload, Loader2, Share, Smartphone, SquarePlus, Trash2, X } from "lucide-react";
import { useLang } from "@/lib/i18n";
import { asset } from "@/lib/base";
import {
  clearOffline, downloadOffline, formatMB, isIOS, isStandalone, offlinePlan, offlineSupported, promptInstall, useInstallPrompt, useOnline,
  type OfflinePlan,
} from "@/lib/offline";
import { cx } from "@/components/ui";

type Phase = "checking" | "unavailable" | "idle" | "running" | "done";
const noop = () => () => {};

/**
 * Profil → « Utiliser sans réseau » : installer l'app sur l'écran d'accueil, puis télécharger
 * fiches de cours, images et examens officiels pour réviser sans connexion.
 */
export function OfflineCard() {
  const { lang, t } = useLang();
  const online = useOnline();
  const install = useInstallPrompt();
  const standalone = useSyncExternalStore(noop, isStandalone, () => true);
  const ios = useSyncExternalStore(noop, isIOS, () => false);
  const supported = useSyncExternalStore(noop, offlineSupported, () => false);
  const [phase, setPhase] = useState<Phase>("checking");
  const [plan, setPlan] = useState<OfflinePlan | null>(null);
  const [done, setDone] = useState(0);
  const [failed, setFailed] = useState(0);
  const stop = useRef<AbortController | null>(null);

  // État du téléchargement (refait quand la langue change : l'audio des questions n'est utile qu'en arabe).
  useEffect(() => {
    if (!supported) return;
    let live = true;
    (async () => {
      const reg = await navigator.serviceWorker.getRegistration(asset("/"));
      if (!reg) {
        if (live) setPhase("unavailable");
        return;
      }
      try {
        const p = await offlinePlan(lang);
        if (!live) return;
        setPlan(p);
        setDone(p.done);
        setPhase(p.done >= p.total ? "done" : "idle");
      } catch {
        if (live) setPhase("unavailable");
      }
    })();
    return () => {
      live = false;
      stop.current?.abort();
    };
  }, [lang, supported]);

  const start = async () => {
    if (!plan) return;
    const ctrl = new AbortController();
    stop.current = ctrl;
    setFailed(0);
    setPhase("running");
    const r = await downloadOffline(plan, setDone, ctrl.signal).catch(() => ({ failed: 1 }));
    // On relit l'état réel : fichiers enregistrés, échecs éventuels.
    const p = await offlinePlan(lang).catch(() => plan);
    setPlan(p);
    setDone(p.done);
    setFailed(ctrl.signal.aborted ? 0 : r.failed);
    setPhase(p.done >= p.total ? "done" : "idle");
  };

  const remove = async () => {
    if (!plan || !confirm(t("Supprimer les fichiers téléchargés de cet appareil ?", "حذف الملفات المحملة من هذا الجهاز ؟"))) return;
    await clearOffline(plan);
    const p = await offlinePlan(lang);
    setPlan(p);
    setDone(p.done);
    setPhase("idle");
  };

  const total = plan?.total ?? 0;
  const pct = total ? Math.min(100, Math.round((done / total) * 100)) : 0;

  return (
    <section className="rounded-[20px] border-2 border-line bg-white p-4 shadow-[0_4px_0_var(--c-grey-300)] sm:rounded-[24px] sm:p-6">
      <div className="mb-2 flex items-center gap-2">
        <CloudDownload className="size-5 shrink-0 text-[var(--c-grey-500)]" strokeWidth={2.4} />
        <h2 className="min-w-0 flex-1 text-[17px] font-[800] text-[var(--c-grey-975)] sm:text-[18px]">{t("Utiliser sans réseau", "الاستعمال بدون إنترنت")}</h2>
      </div>
      <p className="text-[14px] text-muted">
        {t(
          "Installée sur l'écran d'accueil, l'app s'ouvre même sans réseau : les pages principales et toutes les questions sont déjà enregistrées.",
          "بعد تثبيته على الشاشة الرئيسية، يفتح التطبيق حتى بدون إنترنت: الصفحات الرئيسية وكل الأسئلة محفوظة مسبقا.",
        )}
      </p>

      {/* 1. Installer l'app (rien à faire si elle est déjà ouverte depuis l'écran d'accueil). */}
      {!standalone && (
        <div className="mt-4 rounded-[16px] bg-[var(--duo-blue-50)] p-3.5">
          <p className="flex items-center gap-2 text-[14px] font-[800] text-ink">
            <Smartphone className="size-5 shrink-0 text-[var(--duo-blue)]" /> {t("Installer sur ton téléphone", "تثبيت التطبيق على هاتفك")}
          </p>
          {ios ? (
            <ol className="mt-2 space-y-1.5 text-[14px] text-ink">
              <li className="flex items-center gap-2">
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-white text-[12px] font-[800]">1</span>
                {t("Dans Safari, touche Partager", "في Safari، اضغط على زر المشاركة")}
                <Share className="size-4 shrink-0 text-[var(--duo-blue)]" />
              </li>
              <li className="flex items-center gap-2">
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-white text-[12px] font-[800]">2</span>
                {t("puis « Sur l'écran d'accueil »", "ثم « إضافة إلى الشاشة الرئيسية »")}
                <SquarePlus className="size-4 shrink-0 text-[var(--duo-blue)]" />
              </li>
            </ol>
          ) : install ? (
            <button onClick={() => void promptInstall()} className="duo-btn duo-btn-blue mt-3 w-full !min-h-11 !text-[14px] sm:w-auto">
              <SquarePlus className="size-4" /> {t("Installer l'application", "تثبيت التطبيق")}
            </button>
          ) : (
            <p className="mt-1.5 text-[14px] text-ink">
              {t(
                "Dans le menu du navigateur, choisis « Installer l'application » ou « Ajouter à l'écran d'accueil ».",
                "من قائمة المتصفح، اختر « تثبيت التطبيق » أو « إضافة إلى الشاشة الرئيسية ».",
              )}
            </p>
          )}
        </div>
      )}

      {/* 2. Tout télécharger : fiches de cours, images, examens officiels. */}
      <div className="mt-4">
        {supported && phase === "checking" && (
          <p className="flex items-center gap-2 text-[14px] text-muted">
            <Loader2 className="size-4 animate-spin" /> {t("Vérification…", "جار التحقق…")}
          </p>
        )}
        {(!supported || phase === "unavailable") && (
          <p className="text-[14px] text-muted">
            {t("Le téléchargement n'est pas disponible dans ce navigateur.", "التحميل غير متاح في هذا المتصفح.")}
          </p>
        )}
        {supported && (phase === "idle" || phase === "running" || phase === "done") && plan && (
          <>
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-[14px] font-[800] text-ink">{t("Cours, images et examens officiels", "الدروس والصور والامتحانات الرسمية")}</p>
              <p className="shrink-0 text-[13px] font-[700] tabular-nums text-muted">
                {t(`${formatMB(done)} / ${formatMB(total)} Mo`, `${formatMB(done)} / ${formatMB(total)} ميغا`)}
              </p>
            </div>
            <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-[var(--c-grey-200)]">
              <div
                className={cx("h-full rounded-full transition-[width] duration-500", phase === "done" ? "bg-[#198754]" : "bg-[var(--duo-blue)]")}
                style={{ width: `${pct}%` }}
              />
            </div>

            {phase === "done" ? (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-center gap-2 text-[14px] font-[800] text-[#198754]">
                  <CircleCheck className="size-5 shrink-0" /> {t("Tout est disponible sans réseau", "كل شيء متاح بدون إنترنت")}
                </p>
                <button onClick={() => void remove()} className="flex items-center gap-1.5 text-[13px] font-[700] text-muted hover:text-[#c0392b]">
                  <Trash2 className="size-4" /> {t("Libérer la place", "تحرير المساحة")}
                </button>
              </div>
            ) : phase === "running" ? (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-center gap-2 text-[14px] font-[700] text-ink">
                  <Loader2 className="size-4 animate-spin text-[var(--duo-blue)]" /> {t(`Téléchargement… ${pct} %`, `جار التحميل… ${pct}٪`)}
                </p>
                <button onClick={() => stop.current?.abort()} className="duo-btn duo-btn-ghost !min-h-10 !px-3 !text-[13px]">
                  <X className="size-4" /> {t("Arrêter", "إيقاف")}
                </button>
              </div>
            ) : (
              <>
                <button
                  onClick={() => void start()}
                  disabled={!online}
                  className="duo-btn duo-btn-green mt-3 w-full !min-h-12 disabled:opacity-60"
                >
                  <CloudDownload className="size-5" />
                  {t(`Télécharger · ${formatMB(total - done)} Mo`, `تحميل · ${formatMB(total - done)} ميغا`)}
                </button>
                <p className="mt-2 text-[12px] text-muted">
                  {online
                    ? t(
                        "Conseillé en Wi-Fi. Tu peux arrêter et reprendre plus tard.",
                        "ينصح باستعمال الويفي. يمكنك الإيقاف والمتابعة لاحقا.",
                      )
                    : t("Connecte-toi à internet pour télécharger.", "اتصل بالإنترنت للتحميل.")}
                </p>
              </>
            )}
            {failed > 0 && (
              <p className="mt-2 rounded-[12px] bg-[#fdedec] px-3 py-2 text-[13px] font-[700] text-[#c0392b]">
                {t(
                  `${failed} fichier${failed > 1 ? "s" : ""} n'${failed > 1 ? "ont" : "a"} pas pu être téléchargé${failed > 1 ? "s" : ""}. Réessaie plus tard.`,
                  `تعذر تحميل ${failed} ملف. أعد المحاولة لاحقا.`,
                )}
              </p>
            )}
          </>
        )}
      </div>
    </section>
  );
}
