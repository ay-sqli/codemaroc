"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMemo, useRef, useState, useSyncExternalStore } from "react";
import { BookOpen, CarFront, CircleHelp, ClipboardCheck, Ellipsis, Gauge, LayoutDashboard, Lightbulb, Map as MapIcon, NotebookPen, PanelLeftClose, PanelLeftOpen, Shapes, ShieldCheck, Target, CircleUserRound, CloudCheck, Download, Upload, Volume2, VolumeX, X } from "lucide-react";
import { useSession } from "@/lib/session";
import { openGuide } from "@/lib/guide";
import { useSyncStatus } from "@/components/CloudSync";
import { downloadBackup, importState, setGameSound, streak, today, useStore } from "@/lib/store";
import { useBank } from "@/lib/questions";
import { buildPath, dailyQuests, type GamePath } from "@/lib/game";
import type { GameState } from "@/lib/store";
import { fmtDate, useLang } from "@/lib/i18n";
import { cx } from "@/components/ui";
import { LangSwitch, Wordmark } from "@/components/Chrome";
import { OfflineBadge } from "@/components/OfflineBadge";
import { GameIcon, type IconName } from "./GameIcon";
import { preloadSounds } from "./sounds";

/** Menu latéral fermé ou ouvert, mémorisé dans le navigateur. */
const MENU_KEY = "codemaroc-menu-ferme";
const menuListeners = new Set<() => void>();
let menuClosed: boolean | null = null;

function readMenuClosed() {
  if (menuClosed === null) {
    try {
      menuClosed = localStorage.getItem(MENU_KEY) === "1";
    } catch {
      menuClosed = false;
    }
  }
  return menuClosed;
}

function setMenuClosed(v: boolean) {
  menuClosed = v;
  try {
    localStorage.setItem(MENU_KEY, v ? "1" : "0");
  } catch {}
  menuListeners.forEach((l) => l());
}

function subscribeMenu(cb: () => void) {
  menuListeners.add(cb);
  return () => {
    menuListeners.delete(cb);
  };
}

function useDueCount() {
  const srs = useStore((s) => s.srs);
  const [now] = useState(() => Date.now());
  return useMemo(() => Object.values(srs).filter((i) => i.box < 5 && i.due <= now).length, [srs, now]);
}

/** Chiffres du joueur : série de jours, XP, étapes validées. */
export function useGameStats() {
  const days = useStore((s) => s.days);
  const game = useStore((s) => s.game);
  const { bank } = useBank();
  const path = bank ? buildPath(bank) : null;
  const done = path ? path.flat.filter((n) => game.done[n.id]).length : Object.keys(game.done).length;
  return { streak: streak(days), xp: game.xp, done, total: path?.flat.length ?? 0, game };
}

export function StatsRow({ className }: { className?: string }) {
  const { t } = useLang();
  const s = useGameStats();
  return (
    <div className={cx("flex items-center justify-between gap-2", className)} dir="ltr">
      <span className="flex items-center gap-1 text-[var(--duo-orange)]" title={t("Jours d'affilée", "أيام متتالية")}>
        <GameIcon name="flame" size={30} dim={!s.streak} />
        <span className={cx("duo-mono text-[17px] font-[700]", !s.streak && "text-[var(--duo-muted)]")}>{s.streak}</span>
      </span>
      <span className="flex items-center gap-1 text-[var(--duo-yellow-d)]" title="XP">
        <GameIcon name="xp" size={30} />
        <span className="duo-mono text-[17px] font-[700]">{s.xp}</span>
      </span>
      <span className="flex items-center gap-1 text-[var(--duo-yellow-d)]" title={t("Étapes validées", "المراحل المكتملة")}>
        <GameIcon name="crown" size={30} />
        <span className="duo-mono text-[17px] font-[700]">
          {s.done}
          {s.total ? <span className="text-[13px] text-[var(--duo-muted)]">/{s.total}</span> : null}
        </span>
      </span>
    </div>
  );
}

/** Chiffres en pastilles régulières pour la barre du haut sur téléphone. */
function StatsPills() {
  const { t } = useLang();
  const s = useGameStats();
  const pill = "flex h-9 items-center gap-1 rounded-full bg-[var(--duo-snow)] ps-1 pe-2.5";
  return (
    <div className="flex min-w-0 items-center gap-1.5" dir="ltr">
      <span className={pill} title={t("Jours d'affilée", "أيام متتالية")}>
        <GameIcon name="flame" size={24} dim={!s.streak} />
        <span className={cx("duo-mono text-[15px] font-[700]", s.streak ? "text-[var(--duo-orange)]" : "text-[var(--duo-muted)]")}>{s.streak}</span>
      </span>
      <span className={pill} title="XP">
        <GameIcon name="xp" size={24} />
        <span className="duo-mono text-[15px] font-[700] text-[var(--duo-yellow-d)]">{s.xp}</span>
      </span>
      <span className={pill} title={t("Étapes validées", "المراحل المكتملة")}>
        <GameIcon name="crown" size={24} />
        <span className="duo-mono text-[15px] font-[700] text-[var(--duo-yellow-d)]">
          {s.done}
          {s.total ? <span className="text-[12px] text-[var(--duo-muted)] max-[359px]:hidden">/{s.total}</span> : null}
        </span>
      </span>
    </div>
  );
}

export function QuestsCard() {
  const { lang, t } = useLang();
  const game = useStore((s) => s.game);
  const [day] = useState(today);
  const quests = dailyQuests(game, day);
  return (
    <section className="duo-card p-5">
      <h2 className="duo-h mb-4 text-xl">{t("Défis du jour", "تحديات اليوم")}</h2>
      <ul className="space-y-5">
        {quests.map((q) => {
          const ok = q.value >= q.goal;
          return (
            <li key={q.id} className="flex items-center gap-3">
              <GameIcon name={q.id === "xp" ? "xp" : q.id === "combo" ? "flame" : "crown"} size={38} />
              <div className="min-w-0 flex-1">
                <p className="mb-1.5 text-[15px] font-[800]">{lang === "ar" ? q.ar : q.fr}</p>
                <div className="flex items-center gap-2">
                  <div className="duo-progress relative flex-1 !h-4">
                    <span style={{ width: `${Math.min(100, (q.value / q.goal) * 100)}%`, background: "var(--duo-yellow)" }} />
                    <em className="absolute inset-0 grid place-items-center text-[12px] not-italic text-[var(--duo-muted)]" dir="ltr">
                      {Math.min(q.value, q.goal)} / {q.goal}
                    </em>
                  </div>
                  <GameIcon name={ok ? "chest-open" : "chest"} size={32} dim={!ok && q.value === 0} />
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      <p className="mt-4 text-[13px] font-semibold text-[var(--duo-muted)]">{t("Les défis se renouvellent chaque jour.", "تتجدد التحديات كل يوم.")}</p>
    </section>
  );
}

/** Badges à débloquer le long de la route. */
interface BadgeDef {
  id: string;
  icon: IconName;
  fr: string;
  ar: string;
  hfr: string;
  har: string;
  ok: (g: GameState, p: GamePath, streakDays: number) => boolean;
}
const sectionDone = (g: GameState, p: GamePath, id: string) => !!p.sections.find((s) => s.id === id)?.units.every((u) => u.nodes.every((n) => g.done[n.id]));
const unitDone = (g: GameState, p: GamePath, slug: string) => !!p.sections.flatMap((s) => s.units).find((u) => u.chapter.slug === slug)?.nodes.every((n) => g.done[n.id]);
const nDone = (g: GameState) => Object.keys(g.done).length;
export const BADGES: BadgeDef[] = [
  { id: "first", icon: "first-step", fr: "Premier pas", ar: "الخطوة الأولى", hfr: "Valide ta première étape", har: "أكمل مرحلتك الأولى", ok: (g) => nDone(g) >= 1 },
  { id: "walker", icon: "walker-bronze", fr: "Bon marcheur", ar: "سائر جيد", hfr: "Valide 25 étapes", har: "أكمل 25 مرحلة", ok: (g) => nDone(g) >= 25 },
  { id: "learner", icon: "learner", fr: "Apprenti « L »", ar: "متعلم « L »", hfr: "Termine la section « La route »", har: "أكمل قسم « الطريق »", ok: (g, p) => sectionDone(g, p, "01") },
  { id: "speed", icon: "speed90", fr: "Maître de la vitesse", ar: "سيد السرعة", hfr: "Termine l'unité « La vitesse »", har: "أكمل وحدة « السرعة »", ok: (g, p) => unitDone(g, p, "03_vitesse") },
  { id: "mountain", icon: "mountain", fr: "Route de l'Atlas", ar: "طريق الأطلس", hfr: "Termine la section « Le conducteur »", har: "أكمل قسم « السائق »", ok: (g, p) => sectionDone(g, p, "03") },
  { id: "streak", icon: "flame", fr: "Une semaine de feu", ar: "أسبوع من النار", hfr: "Révise 7 jours d'affilée", har: "راجع 7 أيام متتالية", ok: (_g, _p, d) => d >= 7 },
  { id: "gold", icon: "walker-gold", fr: "Marathonien", ar: "عدّاء ماراثون", hfr: "Valide 100 étapes", har: "أكمل 100 مرحلة", ok: (g) => nDone(g) >= 100 },
  { id: "wheel", icon: "wheel", fr: "Volant d'or", ar: "المقود الذهبي", hfr: "Termine 3 sections", har: "أكمل 3 أقسام", ok: (g, p) => p.sections.filter((s) => sectionDone(g, p, s.id)).length >= 3 },
  { id: "champion", icon: "champion", fr: "Champion du code", ar: "بطل مدونة السير", hfr: "Atteins le sommet", har: "اصعد إلى القمة", ok: (g, p) => !!g.done[p.summit.id] },
];

export function BadgesCard() {
  const { lang, t } = useLang();
  const game = useStore((s) => s.game);
  const days = useStore((s) => s.days);
  const { bank } = useBank();
  if (!bank) return null;
  const p = buildPath(bank);
  const d = streak(days);
  const got = BADGES.filter((b) => b.ok(game, p, d)).length;
  return (
    <section className="duo-card p-5">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="duo-h text-xl">{t("Mes badges", "شاراتي")}</h2>
        <span className="duo-mono text-[14px] font-[700] text-[var(--duo-muted)]">
          {got}/{BADGES.length}
        </span>
      </div>
      <ul className="grid grid-cols-3 gap-3">
        {BADGES.map((b) => {
          const ok = b.ok(game, p, d);
          return (
            <li key={b.id} className="text-center" title={lang === "ar" ? b.har : b.hfr}>
              <GameIcon name={b.icon} size={60} dim={!ok} className="mx-auto" />
              <p className={cx("mt-1 text-[12px] font-[800] leading-tight", ok ? "text-[var(--duo-ink)]" : "text-[var(--duo-muted)]")}>{lang === "ar" ? b.ar : b.fr}</p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/**
 * Sauvegarde : la progression est enregistrée automatiquement dans le compte à chaque réponse.
 * Le fichier de sauvegarde est une copie de secours facultative.
 */
export function BackupCard() {
  const { lang, t } = useLang();
  const sync = useSyncStatus();
  const last = useStore((s) => s.game.lastBackup);
  const nDone = useStore((s) => Object.keys(s.game.done).length);
  const file = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <section className="duo-card p-5">
      <div className="mb-2 flex items-center gap-2">
        <CloudCheck className="size-7 text-[var(--duo-green)]" />
        <h2 className="duo-h text-xl">{t("Ta progression", "تقدمك")}</h2>
      </div>
      <p className="text-[14px] font-semibold text-[var(--duo-muted)]">
        {t(
          "Sauvegardée automatiquement dans ton compte après chaque réponse : tu la retrouves sur tous tes appareils.",
          "يُحفظ تلقائيا في حسابك بعد كل جواب: تجده على كل أجهزتك.",
        )}
      </p>
      <p className="mt-2 text-[13px] font-[800] text-[var(--duo-muted)]">
        {sync.s === "saved" && sync.at
          ? `${t("Dernière sauvegarde :", "آخر حفظ:")} ${fmtDate(sync.at, lang, { hour: "2-digit", minute: "2-digit" })}`
          : sync.s === "error" || sync.s === "offline"
            ? t("Hors ligne : sauvegarde dès le retour du réseau", "غير متصل: سيتم الحفظ عند عودة الشبكة")
            : last
              ? `${t("Dernière copie :", "آخر نسخة:")} ${fmtDate(last, lang, { day: "numeric", month: "long" })}`
              : nDone
                ? null
                : null}
      </p>
      <p className="mt-2 text-[12px] font-semibold text-[var(--duo-muted)]">{t("Copie de secours (fichier) :", "نسخة احتياطية (ملف):")}</p>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <button onClick={() => downloadBackup()} className="duo-btn duo-btn-blue !min-h-11 !px-3 !text-[13px]">
          <Download className="size-4" /> {t("Copie", "نسخة")}
        </button>
        <button onClick={() => file.current?.click()} className="duo-btn duo-btn-ghost !min-h-11 !px-3 !text-[13px]">
          <Upload className="size-4" /> {t("Restaurer", "استرجاع")}
        </button>
      </div>
      {msg && <p className="mt-3 text-[14px] font-[800] text-[var(--duo-green)]">{msg}</p>}
      <input
        ref={file}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          try {
            importState(await f.text());
            setMsg(t("Progression restaurée !", "تم استرجاع التقدم !"));
          } catch {
            setMsg(t("Fichier invalide.", "ملف غير صالح."));
          }
        }}
      />
    </section>
  );
}

function ProgressCard() {
  const { t } = useLang();
  const s = useGameStats();
  const pct = s.total ? Math.round((s.done / s.total) * 100) : 0;
  return (
    <section className="duo-card p-5">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="duo-h text-xl">{t("Vers le sommet", "نحو القمة")}</h2>
        <span className="text-[15px] font-[800] text-[var(--duo-green)]" dir="ltr">
          {pct} %
        </span>
      </div>
      <div className="duo-progress">
        <span style={{ width: `${pct}%` }} />
      </div>
      <p className="mt-3 text-[14px] font-semibold text-[var(--duo-muted)]">
        {t(
          "Chaque étape validée débloque la suivante. Au sommet : l'examen final de 40 questions.",
          "كل مرحلة تكملها تفتح التي بعدها. في القمة: الامتحان النهائي من 40 سؤالا.",
        )}
      </p>
    </section>
  );
}

function Avatar({ name, size = "size-10 text-[16px]" }: { name: string; size?: string }) {
  return (
    <span className={cx("grid shrink-0 place-items-center rounded-full bg-[#d92b2b] font-[900] text-white shadow-[0_3px_0_#a81c1c]", size)} style={{ fontFamily: "var(--font-display)" }}>
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}

/** Accès au profil en bas de la barre latérale : avatar, nom, grade (avatar seul dans la barre d'icônes). */
function ProfileChip({ active, wide }: { active: boolean; wide: boolean }) {
  const { t } = useLang();
  const { user } = useSession();
  const s = useGameStats();
  if (!user) return null;
  return (
    <Link
      href="/profil/"
      title={t("Mon profil", "ملفي")}
      aria-label={t("Mon profil", "ملفي")}
      className={cx(
        "flex items-center justify-center gap-3 rounded-[12px] border-2 p-2",
        wide && "lg:justify-start",
        active ? "border-[#84d8ff] bg-[var(--duo-blue-50)]" : "border-transparent hover:bg-[var(--duo-snow)]",
      )}
    >
      <Avatar name={user.name} />
      <span className={cx("hidden min-w-0 flex-1", wide && "lg:block")}>
        <span className="block truncate text-[15px] font-[800] text-[var(--duo-ink)]">{user.name}</span>
        <span className="block truncate text-[12px] font-[700] text-[var(--duo-muted)]">
          {t("Mon profil", "ملفي")} · {s.done}/{s.total || "…"}
        </span>
      </span>
    </Link>
  );
}

export function GameShell({ children }: { children: React.ReactNode }) {
  const { t } = useLang();
  const session = useSession();
  const path = usePathname() || "/";
  const due = useDueCount();
  const nav = [
    { href: "/", label: t("Parcours", "المسار"), icon: MapIcon },
    { href: "/cours/", label: t("Cours", "الدروس"), icon: BookOpen },
    { href: "/entrainement/", label: t("S'entraîner", "التمرن"), icon: Target },
    { href: "/plateau/", label: t("Simulation", "المحاكاة"), icon: CarFront },
    { href: "/examen/", label: t("Examen blanc", "امتحان تجريبي"), icon: ClipboardCheck },
    { href: "/erreurs/", label: t("Mes erreurs", "أخطائي"), icon: NotebookPen, badge: due },
    { href: "/schemas/", label: t("Schémas", "الرسوم"), icon: Shapes },
    { href: "/memo/", label: t("Mémo", "المذكرة"), icon: Lightbulb },
    { href: "/tableau-de-bord/", label: t("Tableau de bord", "لوحة القيادة"), icon: LayoutDashboard },
    { href: "/progression/", label: t("Progression", "التقدم"), icon: Gauge },
    { href: "/profil/", label: t("Mon profil", "ملفي"), icon: CircleUserRound },
    ...(session.user?.role === "admin" ? [{ href: "/admin/", label: t("Back-office", "لوحة الإدارة"), icon: ShieldCheck }] : []),
  ];
  const mobile = nav.filter((n) => ["/", "/cours/", "/examen/", "/erreurs/"].includes(n.href));
  // Sur téléphone, tout ce qui n'a pas d'onglet passe par le menu « Plus ».
  const more = nav.filter((n) => !mobile.includes(n));
  const [moreOpen, setMoreOpen] = useState(false);
  const sound = useStore((s) => s.game.sound);
  const toggleSound = () => {
    setGameSound(!sound);
    if (!sound) preloadSounds();
  };
  const SoundIcon = sound ? Volume2 : VolumeX;
  const soundLabel = sound ? t("Couper les sons", "كتم الأصوات") : t("Activer les sons", "تشغيل الأصوات");
  const soundButton = (
    <button onClick={toggleSound} title={soundLabel} aria-label={soundLabel} data-sound="switch" className="grid size-10 place-items-center rounded-[12px] text-[var(--duo-muted)] hover:bg-[var(--duo-snow)]">
      <SoundIcon className="size-5" strokeWidth={2.4} />
    </button>
  );
  const active = (href: string) => (href === "/" ? path === "/" : path.startsWith(href.replace(/\/$/, "")));
  const moreActive = more.some((n) => active(n.href));
  // Le parcours a sa colonne de droite (chiffres, défis du jour) ; les autres pages prennent toute la largeur.
  const home = path === "/";
  const closed = useSyncExternalStore(subscribeMenu, readMenuClosed, () => false);
  // Grand écran : menu complet (icônes + libellés) ou, replié, barre d'icônes avec le logo.
  // Tablette : toujours la barre d'icônes. Les classes lg: du menu complet ne s'appliquent que s'il est ouvert.
  const wide = (cls: string) => (closed ? "" : cls);
  const toggleLabel = closed ? t("Ouvrir le menu", "فتح القائمة") : t("Fermer le menu", "إغلاق القائمة");

  return (
    <div className="duo min-h-dvh bg-[var(--duo-canvas)]">
      {/* Barre latérale (ordinateur / tablette) */}
      <aside className={cx("fixed inset-y-0 start-0 z-40 hidden w-[88px] flex-col border-e-2 border-[var(--duo-grey)] bg-white px-3 py-6 md:flex", wide("lg:w-64 lg:px-4"))}>
        <div className={cx("mb-4 flex flex-col items-center gap-2", wide("lg:flex-row lg:justify-between lg:ps-3"))}>
          <Link href="/" aria-label={t("Parcours", "المسار")} title={closed ? t("Parcours", "المسار") : undefined}>
            <Wordmark compact className={cx("!h-12", wide("lg:hidden"))} />
            {!closed && <Wordmark className="!h-[60px] !w-auto max-lg:hidden" />}
          </Link>
          <button
            onClick={() => setMenuClosed(!closed)}
            aria-label={toggleLabel}
            aria-expanded={!closed}
            title={toggleLabel}
            className="hidden size-10 shrink-0 place-items-center rounded-[12px] text-[var(--duo-muted)] hover:bg-[var(--duo-snow)] lg:grid"
          >
            {closed ? <PanelLeftOpen className="flip-rtl size-6" strokeWidth={2.2} /> : <PanelLeftClose className="flip-rtl size-6" strokeWidth={2.2} />}
          </button>
        </div>
        {/* Petits écrans en hauteur : la liste défile avec une barre fine ; dans la barre d'icônes, une marge des deux côtés garde les icônes centrées. */}
        <nav className={cx("duo-side-scroll flex flex-1 flex-col gap-1.5 overflow-y-auto [scrollbar-gutter:stable_both-edges]", wide("lg:[scrollbar-gutter:auto]"))}>
          {nav.map(({ href, label, icon: Icon, badge }) => (
            <Link
              key={href}
              href={href}
              title={label}
              aria-label={badge ? `${label} (${badge})` : label}
              className={cx(
                "relative flex h-12 shrink-0 items-center justify-center gap-4 rounded-[12px] border-2 px-3 text-[15px] font-[800] uppercase tracking-wide",
                wide("lg:justify-start"),
                active(href) ? "border-[#84d8ff] bg-[var(--duo-blue-50)] text-[var(--duo-blue)]" : "border-transparent text-[var(--duo-muted)] hover:bg-[var(--duo-snow)]",
              )}
            >
              <Icon className="size-7 shrink-0" strokeWidth={2.2} />
              <span className={cx("hidden truncate", wide("lg:inline"))}>{label}</span>
              {!!badge && (
                <span className={cx("absolute end-2 top-1.5 grid min-w-5 place-items-center rounded-full bg-[var(--duo-red)] px-1 text-[12px] text-white", wide("lg:static lg:ms-auto"))}>{badge}</span>
              )}
            </Link>
          ))}
          <button
            onClick={() => openGuide()}
            title={t("Guide de l'application", "دليل التطبيق")}
            aria-label={t("Guide de l'application", "دليل التطبيق")}
            className={cx(
              "relative flex h-12 shrink-0 items-center justify-center gap-4 rounded-[12px] border-2 border-transparent px-3 text-[15px] font-[800] uppercase tracking-wide text-[var(--duo-muted)] hover:bg-[var(--duo-snow)]",
              wide("lg:justify-start"),
            )}
          >
            <CircleHelp className="size-7 shrink-0" strokeWidth={2.2} />
            <span className={cx("hidden truncate", wide("lg:inline"))}>{t("Guide", "الدليل")}</span>
          </button>
        </nav>
        <div className="mt-3 border-t-2 border-[var(--duo-grey)] pt-3">
          <ProfileChip active={active("/profil/")} wide={!closed} />
          <div className={cx("hidden items-center justify-between ps-3 pt-1", wide("lg:flex"))}>
            <LangSwitch className="px-0" />
            {soundButton}
          </div>
          {/* Barre d'icônes : la langue se change avec le globe seul. */}
          <LangSwitch className={cx("mt-1 w-full justify-center px-0 hover:bg-[var(--duo-snow)] [&>span]:hidden", wide("lg:hidden"))} />
          <div className={cx("grid place-items-center", wide("lg:hidden"))}>{soundButton}</div>
        </div>
      </aside>

      <div className={cx("md:ps-[88px]", wide("lg:ps-64"))}>
        {/* Barre du haut (mobile) : chiffres à gauche, langue et profil à droite. */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b-2 border-[var(--duo-grey)] bg-white px-3 md:hidden">
          <StatsPills />
          <div className="flex shrink-0 items-center gap-1.5">
            <OfflineBadge variant="header" />
            {/* Petits écrans : le globe seul, pour laisser la place à l'avatar. */}
            <LangSwitch className="!h-9 shrink-0 px-0 max-[480px]:[&>span]:hidden" />
            <Link href="/profil/" aria-label={t("Mon profil", "ملفي")} className="shrink-0">
              <Avatar name={session.user?.name ?? "?"} size="size-9 text-[15px]" />
            </Link>
          </div>
        </header>
        {home ? (
          // La carte occupe tout l'espace entre la barre du haut (56 px) et les onglets (66 px) ; elle ne défile pas, elle tourne.
          <div className="flex h-[calc(100dvh-122px-env(safe-area-inset-bottom))] md:h-dvh">
            <main className="relative min-w-0 flex-1">{children}</main>
            <aside className="duo-side-scroll hidden w-[384px] shrink-0 space-y-6 overflow-y-auto overscroll-contain border-s-2 border-[var(--duo-grey)] px-5 pb-8 pt-6 xl:block">
              <StatsRow className="px-2" />
              <ProgressCard />
              <QuestsCard />
              <BadgesCard />
              <BackupCard />
            </aside>
          </div>
        ) : (
          <main className={"app-main mx-auto w-full max-w-[1100px] min-w-0 px-4 pt-6 pb-28 sm:px-6 md:pb-12 lg:pt-8"}>{children}</main>
        )}
      </div>

      <OfflineBadge variant="floating" />

      {/* Onglets (mobile) */}
      <nav className={"app-tabs fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t-2 border-[var(--duo-grey)] bg-white pb-[env(safe-area-inset-bottom)] md:hidden"}>
        {mobile.map(({ href, label, icon: Icon, badge }) => (
          <Link key={href} href={href} aria-label={label} className="relative grid place-items-center py-2.5">
            <span className={cx("grid size-11 place-items-center rounded-[12px] border-2", active(href) ? "border-[#84d8ff] bg-[var(--duo-blue-50)] text-[var(--duo-blue)]" : "border-transparent text-[var(--duo-muted)]")}>
              <Icon className="size-6" strokeWidth={2.2} />
            </span>
            {!!badge && <span className="absolute end-[22%] top-1.5 grid min-w-5 place-items-center rounded-full bg-[var(--duo-red)] px-1 text-[12px] text-white">{badge}</span>}
          </Link>
        ))}
        <button onClick={() => setMoreOpen(true)} data-sound="open" aria-label={t("Plus", "المزيد")} aria-expanded={moreOpen} className="relative grid place-items-center py-2.5">
          <span className={cx("grid size-11 place-items-center rounded-[12px] border-2", moreActive || moreOpen ? "border-[#84d8ff] bg-[var(--duo-blue-50)] text-[var(--duo-blue)]" : "border-transparent text-[var(--duo-muted)]")}>
            <Ellipsis className="size-6" strokeWidth={2.6} />
          </span>
        </button>
      </nav>

      {/* Menu « Plus » (mobile) */}
      {moreOpen && (
        <div className="fixed inset-0 z-50 flex items-end bg-black/50 md:hidden" onClick={() => setMoreOpen(false)}>
          <div data-more-menu="" className="duo-sheet w-full rounded-t-[20px] bg-white px-4 pb-[calc(env(safe-area-inset-bottom)+16px)] pt-4" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={t("Plus", "المزيد")}>
            <div className="mb-3 flex items-center justify-between">
              <p className="duo-h text-[20px]">{t("Plus", "المزيد")}</p>
              <button onClick={() => setMoreOpen(false)} aria-label={t("Fermer le menu", "إغلاق القائمة")} className="grid size-10 place-items-center rounded-full text-[var(--duo-muted)] hover:bg-[var(--duo-snow)]">
                <X className="size-6" strokeWidth={2.6} />
              </button>
            </div>
            <ul data-more-list="" className="grid grid-cols-2 gap-2">
              {more.map(({ href, label, icon: Icon }) => (
                <li key={href} className="last:odd:col-span-2">
                  <Link href={href} onClick={() => setMoreOpen(false)} className={cx("flex h-14 items-center gap-2.5 rounded-[12px] border-2 px-3 text-[14px] font-[800]", active(href) ? "border-[#84d8ff] bg-[var(--duo-blue-50)] text-[var(--duo-blue)]" : "border-[var(--duo-grey)] text-[var(--duo-ink)]")}>
                    <Icon className="size-6 shrink-0" strokeWidth={2.2} />
                    <span className="line-clamp-2 min-w-0 leading-tight">{label}</span>
                  </Link>
                </li>
              ))}
            </ul>
            <button
              data-more-guide=""
              onClick={() => {
                setMoreOpen(false);
                openGuide();
              }}
              className="mt-2 flex h-14 w-full items-center gap-2.5 rounded-[12px] bg-[var(--duo-blue-50)] px-3 text-[14px] font-[800] text-[var(--duo-blue)]"
            >
              <CircleHelp className="size-6 shrink-0" strokeWidth={2.2} /> {t("Guide de l'application", "دليل التطبيق")}
            </button>
            <button data-more-sound="" data-sound="switch" onClick={toggleSound} className="mt-2 flex h-14 w-full items-center gap-2.5 rounded-[12px] border-2 border-[var(--duo-grey)] px-3 text-[14px] font-[800] text-[var(--duo-ink)]">
              <SoundIcon className="size-6 shrink-0" strokeWidth={2.2} /> {soundLabel}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
