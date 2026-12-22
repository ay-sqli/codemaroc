"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { BookOpen, ChevronDown, LocateFixed } from "lucide-react";
import { asset } from "@/lib/base";
import { nameOf } from "@/lib/courses";
import { buildPath, currentIndex, type GamePath } from "@/lib/game";
import { openGuide } from "@/lib/guide";
import { useLang } from "@/lib/i18n";
import { useBank } from "@/lib/questions";
import { markStory, today, useStore } from "@/lib/store";
import { dailyQuests } from "@/lib/game";
import { useSyncStatus } from "@/components/CloudSync";
import { cx } from "@/components/ui";
import { BackupCard, BadgesCard, QuestsCard } from "../GameShell";
import { GameIcon } from "../GameIcon";
import { Mascot } from "../Mascot";
import { sfx } from "../sounds";
import { createEngine, type LightName, type Progress, type RoadMapEngine, type View } from "./engine";
import { Itinerary, Scene, Sheet, StepCard, type SceneId } from "./panels";
import { buildTrip, starsOf, type Backdrop } from "./trip";
import css from "./carte.module.css";

/**
 * « La Route du Maroc » : le parcours est une route posée sur une boule qui tourne quand on la fait glisser.
 * De Tanger au Sommet, chaque lieu est une partie du programme ; le petit taxi roule d'étape en étape.
 */

/** Étape où se trouvait le taxi à la dernière visite : au retour d'une étape réussie, il roule jusqu'à la suivante. */
const TAXI_KEY = "codemaroc-carte-taxi";
const LIGHT_KEY = "codemaroc-carte-lumiere";
const read = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key: string, v: string) => {
  try {
    localStorage.setItem(key, v);
  } catch {}
};

const LIGHTS: LightName[] = ["day", "evening", "night"];
/** Jour, soir ou nuit selon l'heure du téléphone. */
function lightNow(): LightName {
  const d = new Date();
  const h = d.getHours() + d.getMinutes() / 60;
  return h < 6.5 || h >= 19.5 ? "night" : h < 8 || h >= 17.5 ? "evening" : "day";
}

const horizon = (w: number, h: number) => (h / w > 1.3 ? 0.235 : 0.27);
const BACKDROPS: Backdrop[] = ["sea", "hills", "cedars", "dunes", "atlas", "plain", "peaks"];
const CLOUD = "M18 44a14 14 0 0 1 1-28 20 20 0 0 1 37-6 16 16 0 0 1 26 8 13 13 0 0 1 20 12c0 8-6 14-14 14z";

export function RoadMap() {
  const { bank, error } = useBank();
  const path = useMemo(() => (bank ? buildPath(bank) : null), [bank]);
  if (error)
    return (
      <div className="p-4">
        <p className="duo-card p-6 text-[var(--duo-red)]">{error}</p>
      </div>
    );
  return path ? <MapView path={path} /> : <Loading />;
}

function Loading() {
  const { t } = useLang();
  return (
    <div className="absolute inset-0 grid place-content-center justify-items-center gap-3 bg-[#8fd0ef]" role="status">
      <Mascot pose="travel" size={120} className="duo-mascot-in" />
      <p className="duo-h text-[18px]">{t("La route se prépare…", "الطريق يستعد…")}</p>
    </div>
  );
}

type Panel = { k: "step"; i: number } | { k: "trip" } | { k: "goals" } | null;

function MapView({ path }: { path: GamePath }) {
  const { lang, t } = useLang();
  const router = useRouter();
  const game = useStore((s) => s.game);
  const srs = useStore((s) => s.srs);
  const sync = useSyncStatus();
  const [now] = useState(() => Date.now());
  const trip = useMemo(() => buildTrip(path), [path]);
  const cur = currentIndex(path, game);
  const N = trip.nodes.length;
  const progress = useMemo<Progress>(
    () => ({
      cur,
      stars: trip.nodes.map((n) => starsOf(n, game)),
      // Étape validée mais dont des erreurs attendent dans le carnet : panneau orange « à revoir ».
      review: trip.nodes.map((n) => n.kind === "lesson" && !!game.done[n.id] && n.qids.some((id) => srs[id] && srs[id].box < 5 && srs[id].due <= now)),
    }),
    [trip, game, srs, cur, now],
  );

  const stage = useRef<HTMLDivElement>(null);
  const world = useRef<HTMLDivElement>(null);
  const hand = useRef<HTMLDivElement>(null);
  const engine = useRef<RoadMapEngine | null>(null);
  const [ready, setReady] = useState(false);
  const [flat, setFlat] = useState(false); // pas de WebGL : itinéraire en liste
  const [round, setRound] = useState(0); // mémoire graphique perdue : on reconstruit
  const [view, setView] = useState<View>(() => ({ place: trip.placeOf[Math.min(cur, N - 1)], step: Math.min(cur, N - 1), mode: "busy" }));
  const [panel, setPanel] = useState<Panel>(null);
  const [scene, setScene] = useState<{ id: SceneId; later?: boolean; go?: number } | null>(null);
  const [lead, setLead] = useState(false); // première prise en main : la main montre l'étape 1
  const [invite, setInvite] = useState(false);
  const [banner, setBanner] = useState({ text: "", on: false });
  const [light, setLight] = useState<LightName>(() => {
    const saved = read(LIGHT_KEY) as LightName;
    return LIGHTS.includes(saved) ? saved : lightNow();
  });

  const bannerTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const say = useCallback((text: string, ms = 2600) => {
    setBanner({ text, on: true });
    clearTimeout(bannerTimer.current);
    bannerTimer.current = setTimeout(() => setBanner((b) => ({ ...b, on: false })), ms);
  }, []);
  useEffect(() => () => clearTimeout(bannerTimer.current), []);

  /** Ouvre l'étape ; avant le tout premier défi, Zerbane fait son entrée. */
  const launch = (i: number, seen = false) => {
    setPanel(null);
    if (!seen && trip.kind[i] === "challenge" && !game.story?.zerbane) return setScene({ id: "zerbane", go: i });
    router.push(`/lecon/?id=${encodeURIComponent(trip.nodes[i].id)}`);
  };
  const pick = (i: number) => {
    if (lead && i !== cur) return;
    if (i > cur && !game.done[trip.nodes[i].id]) {
      sfx.locked();
      engine.current?.shake(i);
      const same = cur < N && trip.unitOf[i] === trip.unitOf[cur];
      return say(same ? t(`Termine d'abord l'étape ${trip.nodes[cur].index}`, `أكمل المرحلة ${trip.nodes[cur].index} أولا`) : t("Termine d'abord les étapes précédentes", "أكمل المراحل السابقة أولا"));
    }
    sfx.pop();
    if (lead) return launch(i);
    setPanel({ k: "step", i });
  };

  const onStep = useEffectEvent(pick);
  const onArrive = useEffectEvent((step: number, before: number) => {
    write(TAXI_KEY, String(step));
    if (step >= N) {
      sfx.summit();
      return say(t("Bravo, tu as terminé tout le voyage !", "أحسنت، أنهيت الرحلة كلها !"), 6000);
    }
    const place = trip.places[trip.placeOf[step]];
    const unit = trip.unitOf[step];
    if (trip.placeOf[Math.min(before, N - 1)] !== place.i) {
      sfx.city();
      say(place.hello[lang], 4200);
    } else if (unit && unit !== trip.unitOf[before]) say(nameOf(unit.chapter, lang), 3400);
    else if (before === 0) say(t("Fais glisser la route pour voir la suite", "اسحب الطريق لترى ما ينتظرك"), 4200);
  });
  const names = useEffectEvent((i: number) => {
    const u = trip.unitOf[i];
    return u ? nameOf(u.chapter, lang) : "";
  });
  const first = useEffectEvent(() => ({ lang, light, progress }));

  // Création de la carte (et destruction en quittant la page).
  useEffect(() => {
    const box = world.current!;
    const canvas = document.createElement("canvas");
    canvas.tabIndex = 0;
    box.append(canvas);
    const saved = Number(read(TAXI_KEY) ?? NaN);
    const start = first();
    let made: RoadMapEngine | null = null;
    try {
      made = createEngine(canvas, {
        trip,
        ...start,
        from: Number.isFinite(saved) ? saved : start.progress.cur,
        horizon(w, h) {
          const k = horizon(w, h);
          stage.current?.style.setProperty("--hz", `${k * 100}%`);
          return k;
        },
        names: (i) => names(i),
        onReady: () => setReady(true),
        onStep: (i) => onStep(i),
        onView: setView,
        onPlaced: (s) => write(TAXI_KEY, String(s)),
        onArrive: (s, b) => onArrive(s, b),
        onLost: () => setRound((r) => r + 1),
      });
    } catch (e) {
      console.warn("Carte 3D indisponible", e);
    }
    engine.current = made;
    if (made) (canvas as HTMLCanvasElement & { carte?: RoadMapEngine }).carte = made;
    else queueMicrotask(() => setFlat(true));
    return () => {
      engine.current = null;
      setReady(false);
      made?.destroy();
      canvas.remove();
    };
  }, [trip, round]);

  useEffect(() => engine.current?.setProgress(progress), [progress]);
  useEffect(() => engine.current?.setLang(lang), [lang]);
  useEffect(() => engine.current?.setPaused(!!panel || !!scene), [panel, scene, ready]);
  useEffect(() => {
    world.current?.firstElementChild?.setAttribute("aria-label", t("Carte du parcours. Flèches haut et bas pour avancer, Entrée pour ouvrir l'étape en cours.", "خريطة المسار. السهمان أعلى وأسفل للتنقل، وزر الإدخال لفتح المرحلة الحالية."));
  }, [t, ready]);
  // Au retour d'une étape sans nouvelle réussite, ou à la première visite : le taxi est déjà à sa place.
  useEffect(() => {
    if (ready && read(TAXI_KEY) === null) write(TAXI_KEY, String(cur));
  }, [ready, cur]);
  useEffect(() => {
    if (read(LIGHT_KEY)) return;
    const id = setInterval(() => setLight(lightNow()), 60_000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => engine.current?.setLight(light), [light]);
  useEffect(() => engine.current?.setHand(lead ? hand.current : null), [lead, ready]);

  // Première visite : Driss se présente. On attend la réponse du compte pour ne pas rejouer la scène sur un autre appareil.
  const known = sync.s === "saved" || sync.s === "error" || sync.s === "offline";
  const greet = ready && known && !game.story?.driss && !scene;
  useEffect(() => {
    if (!greet) return;
    const id = setTimeout(() => setScene({ id: "driss", later: cur > 0 }), 500);
    return () => clearTimeout(id);
  }, [greet, cur]);
  const endScene = async () => {
    const sc = scene!;
    markStory(sc.id);
    setScene(null);
    if (sc.go !== undefined) return launch(sc.go, true);
    if (sc.id === "driss") {
      engine.current?.setPaused(false);
      sfx.city();
      await engine.current?.tour();
      if (cur === 0) {
        setLead(true);
        sfx.pop();
      }
    }
  };
  // Une fois la première étape réussie, Driss propose le guide complet de l'application (une seule fois).
  const offer = ready && known && cur > 0 && view.mode === "play" && !game.onboarded && !!game.story?.driss && !game.story?.guide && !scene && !panel;
  useEffect(() => {
    if (!offer) return;
    const id = setTimeout(() => {
      setInvite(true);
      sfx.pop();
    }, 2600);
    return () => clearTimeout(id);
  }, [offer]);

  const place = trip.places[view.place];
  const unit = trip.unitOf[view.step];
  const next = trip.nodes[Math.min(cur, N - 1)];
  const [day] = useState(today);
  const quests = dailyQuests(game, day);
  const won = quests.filter((q) => q.value >= q.goal).length;
  const card = "flex h-[52px] items-center rounded-[16px] bg-white shadow-[0_3px_0_#0002,0_6px_18px_#0002]";

  if (flat)
    return (
      <div className="mx-auto h-full max-w-[600px] overflow-y-auto px-4 py-5">
        <h1 className="duo-h mb-4 text-[24px]">{t("La Route du Maroc", "طريق المغرب")}</h1>
        <Itinerary trip={trip} cur={cur} onPick={pick} />
        {panel?.k === "step" && <StepCard node={trip.nodes[panel.i]} unit={trip.unitOf[panel.i]} done={!!game.done[trip.nodes[panel.i].id]} review={progress.review[panel.i]} onStart={() => launch(panel.i)} onClose={() => setPanel(null)} />}
        {scene && <Scene {...scene} onEnd={endScene} />}
        <div className="mt-8 space-y-6 xl:hidden">
          <QuestsCard />
          <BadgesCard />
          <BackupCard />
        </div>
      </div>
    );

  return (
    <div ref={stage} className={css.stage} data-light={light} data-map="" data-ready={ready || undefined}>
      {/* Ciel et paysage, derrière la boule */}
      <div aria-hidden="true">
        {LIGHTS.map((l) => (
          <div key={l} className={cx(css.sky, css[l])} data-on={light === l} />
        ))}
        <span className={css.sun} />
        {[0, 1].map((k) => (
          <svg key={k} className={css.cloud} viewBox="0 0 120 50">
            <path d={CLOUD} />
          </svg>
        ))}
        {BACKDROPS.map((b) => (
          <div key={b} className={cx(css.land, css[b])} data-on={place.backdrop === b}>
            {b === "sea" ? (
              <svg className={css.ferry} viewBox="0 0 90 34">
                <path d="M4 20h82l-9 12H12z" fill="#fff" />
                <path d="M4 20h82l-3 4H7z" fill="#d92b2b" />
                <path d="M20 11h46v9H20zM30 4h26v7H30z" fill="#fff" />
                <path d="M60 0h7v11h-7z" fill="#0b7a4b" />
                <path d="M24 14h38v2H24z" fill="#5b8db0" />
              </svg>
            ) : (
              <span className={css.strip} />
            )}
            <span className={css.fill} />
          </div>
        ))}
      </div>
      <div ref={world} />
      <button
        className={css.sunButton}
        data-sound="switch"
        aria-label={t("Changer le moment de la journée", "تغيير وقت اليوم")}
        onClick={() => {
          const l = LIGHTS[(LIGHTS.indexOf(light) + 1) % 3];
          write(LIGHT_KEY, l);
          setLight(l);
        }}
      />

      {/* Lieu et unité regardés */}
      <div className="absolute left-1/2 top-2.5 flex w-[min(620px,calc(100%-20px))] -translate-x-1/2 items-center gap-2">
        <button onClick={() => setPanel({ k: "trip" })} data-map-place="" data-sound="open" className={cx(card, "min-w-0 flex-1 gap-2 px-4 text-start")}>
          <span className="min-w-0 flex-1">
            <span className="duo-h block text-[17px] leading-tight">{place.name[lang]}</span>
            <span className="block truncate text-[13px] font-[600] leading-snug text-[var(--duo-muted)]">{unit ? nameOf(unit.chapter, lang) : t("L'examen final", "الامتحان النهائي")}</span>
          </span>
          <ChevronDown className="size-5 shrink-0 text-[var(--duo-muted)]" strokeWidth={2.6} />
          <span className="sr-only">{t("Voir tout le voyage", "عرض الرحلة كاملة")}</span>
        </button>
        {unit && (
          <Link href={`/cours/${unit.chapter.slug}/`} data-map-course="" aria-label={t("Lire le cours de cette unité", "اقرأ درس هذه الوحدة")} className={cx(card, "w-[52px] shrink-0 justify-center text-[var(--duo-blue)]")}>
            <BookOpen className="size-6" strokeWidth={2.3} />
          </Link>
        )}
        <button
          onClick={() => setPanel({ k: "goals" })}
          data-map-goals=""
          data-sound="coins"
          aria-label={t(`Défis du jour : ${won} sur ${quests.length}. Badges et sauvegarde.`, `تحديات اليوم: ${won} من ${quests.length}. الشارات والحفظ.`)}
          className={cx(card, "relative w-[52px] shrink-0 justify-center xl:hidden")}
        >
          <GameIcon name={won === quests.length ? "chest-open" : "chest"} size={34} />
          <span className="duo-mono absolute -bottom-1.5 end-[-4px] rounded-full bg-[#178a4c] px-1.5 text-[12px] font-[700] leading-5 text-white" dir="ltr">
            {won}/{quests.length}
          </span>
        </button>
      </div>

      <p role="status" data-on={banner.on} className={cx(css.banner, "duo-h pointer-events-none absolute left-1/2 top-[76px] w-max max-w-[calc(100%-32px)] rounded-[14px] border-[3px] border-white bg-[#14508f] px-4 py-2 text-center text-[17px] !text-white shadow-[0_6px_20px_#0003]")}>
        {banner.text}
      </p>

      <div ref={hand} className={css.hand} hidden={!lead} aria-hidden="true">
        <svg viewBox="0 0 48 56">
          <path d="M17 53c-4-6-12-13-13-19-1-4 4-6 7-3l5 5V9c0-6 9-6 9 0v14c1-4 8-3 8 1 2-3 8-2 8 2 2-2 6-1 6 3v10c0 7-3 10-4 14z" />
        </svg>
      </div>

      {/* Bas de la carte : bulle de Driss, puis bouton principal */}
      <div className="pointer-events-none absolute bottom-4 left-1/2 w-[min(420px,calc(100%-32px))] -translate-x-1/2 [&>*]:pointer-events-auto">
        {lead ? (
          <Bubble pose="driss-explique">{t("Touche le panneau pour commencer ta première étape.", "المس العلامة لتبدأ مرحلتك الأولى.")}</Bubble>
        ) : invite ? (
          <div className="duo-pop-in">
            <Bubble pose="driss-bravo">{t("Première étape réussie, bravo ! Je te fais visiter le reste de l'application ?", "نجحت في مرحلتك الأولى، أحسنت ! هل أعرّفك على باقي التطبيق ؟")}</Bubble>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                onClick={() => {
                  markStory("guide");
                  setInvite(false);
                }}
                className="duo-btn duo-btn-ghost !px-2"
              >
                {t("Plus tard", "لاحقا")}
              </button>
              <button
                onClick={() => {
                  markStory("guide");
                  setInvite(false);
                  openGuide();
                }}
                className="duo-btn duo-btn-green !px-2"
              >
                {t("Visiter", "هيا بنا")}
              </button>
            </div>
          </div>
        ) : (
          ready && (
            <button
              onClick={() => {
                if (view.mode === "back") {
                  sfx.fly();
                  return engine.current?.home();
                }
                if (cur >= N) return setPanel({ k: "trip" });
                launch(cur);
              }}
              disabled={view.mode === "busy"}
              data-map-go=""
              className={cx("duo-btn w-full transition-opacity duration-300", view.mode === "busy" && "!opacity-0", (view.mode === "back" || cur >= N) && "duo-btn-ghost", view.mode === "play" && cur < N && next.kind !== "lesson" && "duo-btn-yellow")}
            >
              {view.mode === "back" ? (
                <>
                  <LocateFixed className="size-5" strokeWidth={2.6} /> {t("Revenir au taxi", "العودة إلى الطاكسي")}
                </>
              ) : cur >= N ? (
                t("Revoir le voyage", "شاهد الرحلة")
              ) : next.kind === "challenge" ? (
                t("Relever le défi", "ابدأ التحدي")
              ) : next.kind === "summit" ? (
                t("Monter au sommet", "اصعد إلى القمة")
              ) : (
                t(`Commencer l'étape ${next.index}`, `ابدأ المرحلة ${next.index}`)
              )}
            </button>
          )
        )}
      </div>

      {!ready && <Loading />}

      {panel?.k === "step" && <StepCard node={trip.nodes[panel.i]} unit={trip.unitOf[panel.i]} done={!!game.done[trip.nodes[panel.i].id]} review={progress.review[panel.i]} onStart={() => launch(panel.i)} onClose={() => setPanel(null)} />}
      {panel?.k === "trip" && (
        <Sheet tall title={t("Ton voyage", "رحلتك")} onClose={() => setPanel(null)}>
          <Itinerary
            trip={trip}
            cur={cur}
            onPick={(i) => {
              setPanel(null);
              sfx.fly();
              if (i === cur) engine.current?.home();
              else engine.current?.lookAt(i);
            }}
          />
          <button
            onClick={() => {
              setPanel(null);
              setScene({ id: "driss", later: cur > 0 });
            }}
            className="duo-btn duo-btn-plain mt-3 w-full"
          >
            {t("Revoir l'histoire", "أعد مشاهدة القصة")}
          </button>
        </Sheet>
      )}
      {panel?.k === "goals" && (
        <Sheet tall title={t("Mes objectifs", "أهدافي")} onClose={() => setPanel(null)}>
          <div className="space-y-5 pt-1">
            <QuestsCard />
            <BadgesCard />
            <BackupCard />
          </div>
        </Sheet>
      )}
      {scene && <Scene {...scene} onEnd={endScene} />}
    </div>
  );
}

/** Driss et sa bulle, au-dessus du bouton. Toujours à gauche, même en arabe : le premier panneau est à droite de la route. */
function Bubble({ pose, children }: { pose: string; children: React.ReactNode }) {
  const { lang } = useLang();
  return (
    <div className="flex items-end" dir="ltr">
      <img src={asset(`/carte/${pose}.webp`)} alt="" className="-mb-1 w-[108px] shrink-0 -scale-x-100 [@media(max-height:680px)]:w-[84px]" />
      <p dir={lang === "ar" ? "rtl" : "ltr"} className="mb-9 rounded-[18px] rounded-bl-[4px] bg-white px-4 py-3 text-[17px] font-[700] leading-snug text-[var(--duo-ink)] shadow-[0_8px_22px_#0003] [@media(max-height:680px)]:mb-5">
        {children}
      </p>
    </div>
  );
}
