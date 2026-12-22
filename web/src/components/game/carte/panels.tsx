"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { BookOpen, Check, ChevronDown, Lock, RotateCcw, X } from "lucide-react";
import { asset } from "@/lib/base";
import { SECTION_COLORS, XP, type GameNode, type GameUnit } from "@/lib/game";
import { nameOf } from "@/lib/courses";
import { countLabel, useLang, type Lang } from "@/lib/i18n";
import { useStore } from "@/lib/store";
import { cx } from "@/components/ui";
import { sfx } from "../sounds";
import { STAR_PATH } from "./drawings";
import { starsOf, type Trip, type TripPlace } from "./trip";
import css from "./carte.module.css";

/** Panneaux qui s'ouvrent au-dessus de la carte : fiche d'étape, itinéraire du voyage, scènes d'histoire. */

/** `appear` : les étoiles gagnées arrivent une à une (décalage en ms de la première). */
export function Stars({ n, size = 34, className, appear }: { n: number; size?: number; className?: string; appear?: number }) {
  const { t } = useLang();
  return (
    <span className={cx("inline-flex items-center gap-1", className)} role="img" aria-label={t(`${n} étoile${n > 1 ? "s" : ""} sur 3`, `${n} من 3 نجوم`)}>
      {[0, 1, 2].map((i) => (
        <svg key={i} viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" className={appear !== undefined && i < n ? "duo-pop-in" : undefined} style={appear !== undefined ? { animationDelay: `${appear + i * STAR_GAP}ms` } : undefined}>
          <path d={STAR_PATH} fill={i < n ? "#f7b91c" : "#e4dccb"} stroke={i < n ? "#a86a00" : "#b7ac96"} strokeWidth="1.3" strokeLinejoin="round" />
        </svg>
      ))}
    </span>
  );
}

/** Écart entre deux étoiles qui apparaissent à la fin d'une étape (ms). */
export const STAR_GAP = 260;

/** Fenêtre posée en bas de l'écran (téléphone) ou au centre (grand écran). */
export function Sheet({ title, onClose, children, tall }: { title: string; onClose: () => void; children: ReactNode; tall?: boolean }) {
  const { t } = useLang();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus({ preventScroll: true });
    return () => before?.focus?.({ preventScroll: true });
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  // Sortie de la carte, dont le calque resterait sous la barre du haut et les onglets.
  return createPortal(
    <div className="duo fixed inset-0 z-50 flex items-end justify-center bg-black/50 md:items-center md:p-6" onClick={onClose}>
      <div
        ref={box}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className={cx("duo-sheet flex w-full max-w-[520px] flex-col overflow-hidden rounded-t-[24px] bg-white !outline-none md:rounded-[24px]", tall ? "h-[88dvh] md:h-auto md:max-h-[86dvh]" : "max-h-[88dvh]")}
      >
        <div className="flex items-start justify-between gap-3 px-5 pb-3 pt-5">
          <h2 className="duo-h min-w-0 text-[22px] leading-tight">{title}</h2>
          <button onClick={onClose} aria-label={t("Fermer", "إغلاق")} className="-me-2 -mt-1 grid size-11 shrink-0 place-items-center rounded-full text-[var(--duo-muted)] hover:bg-[var(--duo-snow)]">
            <X className="size-6" strokeWidth={2.6} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-[calc(env(safe-area-inset-bottom)+20px)]">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

/** Fiche d'une étape ouverte : sujet, étoiles gagnées et bouton de départ. */
export function StepCard({ node, unit, done, review, onStart, onClose }: { node: GameNode; unit: GameUnit | null; done: boolean; review: boolean; onStart: () => void; onClose: () => void }) {
  const { lang, t } = useLang();
  const game = useStore((s) => s.game);
  const lessons = unit?.nodes.filter((n) => n.kind === "lesson").length ?? 0;
  const xp = node.kind === "summit" ? (done ? 20 : XP.summit) : done ? XP.replay : node.kind === "challenge" ? XP.challenge : XP.lesson;
  const about =
    node.kind === "summit"
      ? t("40 questions comme le jour de l'examen, 30 secondes chacune. Il faut 32 bonnes réponses.", "40 سؤالا كما في يوم الامتحان، 30 ثانية لكل سؤال. يجب 32 جوابا صحيحا.")
      : node.kind === "challenge"
        ? t("10 questions chronométrées. Tu as 3 points de permis.", "10 أسئلة بتوقيت. لديك 3 نقط في الرخصة.")
        : `${t("Étape", "المرحلة")} ${node.index} ${t("sur", "من")} ${lessons} · ${countLabel(lang, node.qids.length, ["question", "questions"], ["سؤال", "سؤالان", "أسئلة", "سؤالا"])}`;
  return (
    <Sheet title={lang === "ar" ? node.title.ar : node.title.fr} onClose={onClose}>
      {unit && <p className="text-[15px] font-[700] text-[var(--duo-muted)]">{nameOf(unit.chapter, lang)}</p>}
      {done && node.kind !== "summit" && <Stars n={starsOf(node, game)} size={40} className="mt-3" />}
      <p className="mt-3 text-[16px] font-[600] text-[var(--duo-ink)]">{about}</p>
      {!done && node.kind !== "summit" && <p className="mt-1 text-[15px] font-[600] text-[var(--duo-muted)]">{t("Sans erreur, tu gagnes 3 étoiles.", "بدون أي خطأ تربح 3 نجوم.")}</p>}
      {review && (
        <p className="mt-3 flex items-start gap-2 rounded-[14px] bg-[#fdf2e9] px-4 py-3 text-[15px] font-[700] text-[#8f4708]">
          <RotateCcw className="mt-0.5 size-5 shrink-0" strokeWidth={2.6} />
          {t("Des erreurs de cette étape t'attendent dans ton carnet. Refais-la pour les corriger.", "أخطاء من هذه المرحلة تنتظرك في دفترك. أعد المرحلة لتصحيحها.")}
        </p>
      )}
      <button onClick={onStart} data-start="" className={cx("duo-btn mt-5 w-full", node.kind !== "lesson" && "duo-btn-yellow")}>
        {done ? t("Refaire", "أعد المرحلة") : node.kind === "challenge" ? t("Relever le défi", "ابدأ التحدي") : node.kind === "summit" ? t("Monter au sommet", "اصعد إلى القمة") : t("Commencer", "ابدأ")} +{xp} XP
      </button>
    </Sheet>
  );
}

/** Itinéraire : tous les lieux du voyage, leurs unités et l'avancement. Sert aussi de carte quand la 3D n'est pas disponible. */
export function Itinerary({ trip, cur, onPick }: { trip: Trip; cur: number; onPick: (step: number) => void }) {
  const { lang } = useLang();
  const here = trip.placeOf[Math.min(cur, trip.nodes.length - 1)];
  const [open, setOpen] = useState<number | null>(here);
  return (
    <ol className="relative space-y-3" data-itinerary="">
      {trip.places.map((p) => (
        <PlaceRow key={p.id} place={p} trip={trip} cur={cur} here={here} lang={lang} open={open === p.i} onToggle={() => setOpen(open === p.i ? null : p.i)} onPick={onPick} />
      ))}
    </ol>
  );
}

function PlaceRow({ place: p, trip, cur, here, lang, open, onToggle, onPick }: { place: TripPlace; trip: Trip; cur: number; here: number; lang: Lang; open: boolean; onToggle: () => void; onPick: (step: number) => void }) {
  const { t } = useLang();
  const game = useStore((s) => s.game);
  const total = p.to - p.from;
  const steps = trip.nodes.slice(p.from, p.to);
  const done = steps.filter((n) => game.done[n.id]).length;
  const locked = p.i > here && !done;
  const summit = !p.section;
  const color = SECTION_COLORS[p.section]?.c ?? "#b9770e";
  return (
    <li className={cx("overflow-hidden rounded-[18px] border-2 bg-white", p.i === here ? "border-[var(--duo-green)]" : "border-[var(--duo-grey)]")}>
      <button onClick={() => (summit ? onPick(p.from) : onToggle())} aria-expanded={summit ? undefined : open} className="flex w-full items-center gap-3 p-3 text-start">
        <span className="grid size-[60px] shrink-0 place-items-center rounded-[14px] bg-[#eef6fb]">
          <img src={asset(`/carte/${p.art}.webp`)} alt="" loading="lazy" className={cx("max-h-[52px] max-w-[54px]", locked && "opacity-50 grayscale")} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="duo-h block text-[18px] leading-tight">{p.name[lang]}</span>
          <span className="mt-0.5 block text-[14px] leading-snug font-[600] text-[var(--duo-muted)]">{placeTheme(p, trip, lang)}</span>
          {!summit && (
            <span className="mt-2 flex items-center gap-2">
              <span className="duo-progress block !h-2.5 flex-1">
                <span className="block" style={{ width: `${(done / total) * 100}%`, background: color }} />
              </span>
              <span className="duo-mono text-[13px] font-[700] text-[var(--duo-muted)]" dir="ltr">
                {done}/{total}
              </span>
            </span>
          )}
        </span>
        {summit ? done ? <Check className="size-6 shrink-0 text-[var(--duo-green)]" strokeWidth={3} /> : cur < p.from && <Lock className="size-5 shrink-0 text-[var(--duo-grey-d)]" /> : <ChevronDown className={cx("size-6 shrink-0 text-[var(--duo-muted)] transition-transform", open && "rotate-180")} />}
      </button>
      {open && !summit && (
        <ul className="border-t-2 border-[var(--duo-grey)]">
          {p.units.map((u) => {
            const first = trip.nodes.indexOf(u.nodes[0], p.from);
            const n = u.nodes.filter((x) => game.done[x.id]).length;
            const full = n === u.nodes.length;
            const todo = u.nodes.findIndex((x) => !game.done[x.id]);
            const current = cur >= first && cur < first + u.nodes.length;
            return (
              <li key={u.chapter.slug} className={cx("flex items-center border-b border-[var(--duo-grey)] last:border-0", current && "bg-[var(--duo-green-50)]")}>
                <button onClick={() => onPick(first + Math.max(0, todo))} className="flex min-h-14 min-w-0 flex-1 items-center gap-3 py-2 pe-1 ps-4 text-start">
                  <span className={cx("grid size-8 shrink-0 place-items-center rounded-full text-[14px] font-[800]", full ? "bg-[#178a4c] text-white" : current ? "bg-[#d92b2b] text-white" : "bg-[var(--duo-snow)] text-[var(--duo-muted)]")}>
                    {full ? <Check className="size-5" strokeWidth={3.2} /> : cur < first ? <Lock className="size-4" /> : u.n}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[15px] font-[700] leading-snug text-[var(--duo-ink)]">{nameOf(u.chapter, lang)}</span>
                    <span className="block text-[13px] font-[600] text-[var(--duo-muted)]">
                      {n
                        ? t(`${n} sur ${u.nodes.length} étapes réussies`, `${n} من ${u.nodes.length} مراحل مكتملة`)
                        : countLabel(lang, u.nodes.length, ["étape", "étapes"], ["مرحلة", "مرحلتان", "مراحل", "مرحلة"])}
                    </span>
                  </span>
                </button>
                <Link href={`/cours/${u.chapter.slug}/`} aria-label={t(`Lire le cours : ${nameOf(u.chapter, "fr")}`, `اقرأ الدرس: ${nameOf(u.chapter, "ar")}`)} className="grid size-12 shrink-0 place-items-center text-[var(--duo-blue)]">
                  <BookOpen className="size-6" strokeWidth={2.2} />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </li>
  );
}

const THEMES: Record<string, { fr: string; ar: string }> = {
  "01": { fr: "La route et les panneaux", ar: "الطريق والعلامات" },
  "03": { fr: "Le conducteur", ar: "السائق" },
  "04": { fr: "Le véhicule", ar: "المركبة" },
  "02": { fr: "Les règles de circulation", ar: "قواعد السير" },
  "06": { fr: "La sécurité routière", ar: "السلامة الطرقية" },
  "05": { fr: "Les infractions et sanctions", ar: "المخالفات والعقوبات" },
};
/** Sujet révisé dans un lieu (deux villes se partagent parfois la même section). */
export function placeTheme(p: TripPlace, trip: Trip, lang: Lang) {
  if (!p.section) return lang === "ar" ? "الامتحان النهائي" : "L'examen final";
  const same = trip.places.filter((x) => x.section === p.section);
  const base = THEMES[p.section]?.[lang] ?? "";
  if (same.length < 2) return base;
  const k = same.indexOf(p) + 1;
  return lang === "ar" ? `${base}، الجزء ${k}` : `${base}, partie ${k}`;
}

/* ───────────── Histoire ───────────── */
export type SceneId = "driss" | "zerbane";
const SCENES: Record<SceneId, { who: { fr: string; ar: string }; start: { fr: string[]; ar: string[] }; later?: { fr: string[]; ar: string[] } }> = {
  driss: {
    who: { fr: "Driss, ton moniteur", ar: "إدريس، مدربك" },
    start: {
      fr: ["Bienvenue à Tanger ! Moi, c'est Driss, ton moniteur.", "Un panneau appris, un bout de route gagné. On démarre ?"],
      ar: ["مرحبا بك في طنجة ! أنا إدريس، مدربك على السياقة.", "كل علامة تتعلمها تقربك من الرخصة. هل ننطلق ؟"],
    },
    // Apprenti déjà en route quand la nouvelle carte arrive.
    later: {
      fr: ["Salut ! Moi, c'est Driss, ton moniteur. Je fais la route avec toi.", "Fais glisser la carte pour la faire tourner. Le taxi t'attend à ton étape."],
      ar: ["مرحبا ! أنا إدريس، مدربك. سأرافقك في الطريق.", "اسحب الخريطة لتدور. سيارة الأجرة تنتظرك عند مرحلتك."],
    },
  },
  zerbane: {
    who: { fr: "Zerbane, toujours pressé", ar: "زربان، مستعجل دائما" },
    start: {
      fr: ["Zerbane n'attend jamais : il s'est arrêté sur le passage piéton !", "Réussis le défi et montre-lui comment on conduit."],
      ar: ["زربان لا ينتظر أبدا : لقد وقف فوق ممر الراجلين !", "انجح في التحدي وأره كيف تكون السياقة."],
    },
  },
};

/** Scène plein écran, une phrase à la fois. */
export function Scene({ id, later, onEnd }: { id: SceneId; later?: boolean; onEnd: () => void }) {
  const { lang, t } = useLang();
  const [i, setI] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const sc = SCENES[id];
  const lines = (later && sc.later ? sc.later : sc.start)[lang];
  useEffect(() => {
    box.current?.focus({ preventScroll: true });
    if (id !== "zerbane") return;
    // Zerbane arrive en trombe, puis klaxonne.
    sfx.rush();
    const horn = setTimeout(sfx.horn, 850);
    return () => clearTimeout(horn);
  }, [id]);
  const next = () => {
    sfx.pop();
    if (i + 1 < lines.length) setI(i + 1);
    else onEnd();
  };
  return createPortal(
    <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label={sc.who[lang]} data-scene={id} className={cx(css.scene, "duo fixed inset-0 z-[60] overflow-hidden !outline-none")} style={{ background: id === "zerbane" ? "#8e8c89" : "#cbb48f" }}>
      <div className={css.picture} style={{ backgroundImage: `url(${asset(`/carte/scene-${id}.webp`)})` }} />
      <button onClick={onEnd} className="absolute end-3.5 top-[calc(env(safe-area-inset-top)+14px)] h-11 rounded-[14px] bg-black/50 px-4 text-[16px] font-[700] text-white">
        {t("Passer", "تخطي")}
      </button>
      <div className="absolute bottom-[calc(env(safe-area-inset-bottom)+18px)] left-1/2 w-[min(480px,calc(100%-28px))] -translate-x-1/2">
        <div className="rounded-[22px] bg-white px-5 pb-5 pt-4 shadow-[0_12px_34px_#0005]">
          <p className="-mt-8 mb-2 w-fit rounded-[10px] px-3 py-1 text-[15px] font-[800] text-white" style={{ background: id === "zerbane" ? "#b86a00" : "#178a4c" }}>
            {sc.who[lang]}
          </p>
          <p aria-live="polite" className="min-h-[56px] text-balance text-[20px] font-[700] leading-snug text-[var(--duo-ink)]">
            {lines[i]}
          </p>
        </div>
        <button onClick={next} className="duo-btn mt-3.5 w-full">
          {t("Continuer", "متابعة")}
        </button>
      </div>
    </div>,
    document.body,
  );
}
