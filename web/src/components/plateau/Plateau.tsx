"use client";

import { useCallback, useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { useLang } from "@/lib/i18n";
import { CarAudio } from "./audio";
import { Car, type Blinker, type CarEvent, type Gear } from "./car";
import { Coach, type Focus, type Tip } from "./coach";
import { GearGate, HandWheel, Hands, Pedal, RoundButton, useTap } from "./controls";
import { getPlan, type PlanId, type T2 } from "./plan";
import { Exam, FAULTS, type Fault, type Mode } from "./rules";
import { View, type Camera, type Look } from "./view";
import "./plateau.css";

/** Vues du bouton œil : au volant, plan du terrain, derrière la voiture, au-dessus. */
const VIEWS: Camera[] = ["driver", "map", "behind", "top"];
/** Réglages gardés sur l'appareil. */
interface Prefs { sticky: boolean; mirrors: boolean; low: boolean }
const PREFS: Prefs = { sticky: true, mirrors: true, low: false };
const KEY = "codemaroc-plateau";
function readPrefs(): Prefs {
  try {
    return { ...PREFS, ...(JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Prefs>) };
  } catch {
    return PREFS;
  }
}

/** Refus de la voiture, dits simplement. */
const REFUSED: Partial<Record<CarEvent, T2>> = {
  needClutch: ["Embrayage à fond d'abord.", "اضغط القابض إلى الآخر أولا."],
  needNeutral: ["Mets le levier au point mort pour démarrer.", "ضع المبدل في الوضع المحايد للتشغيل."],
  needStop: ["Arrête la voiture d'abord.", "أوقف السيارة أولا."],
  needBrake: ["Le frein d'abord, puis P.", "الفرامل أولا، ثم P."],
  needRing: ["Marche arrière : pose le doigt sur la bague dorée, sous le pommeau.", "الرجوع إلى الخلف: ضع إصبعك على الحلقة الذهبية تحت المقبض."],
};
const WHY: Record<Fault, T2> = {
  bar: ["Toucher ou renverser une barre est éliminatoire le jour de l'examen.", "لمس العمود أو إسقاطه يقصيك يوم الامتحان."],
  kerb: ["Monter sur le trottoir est éliminatoire le jour de l'examen.", "الصعود فوق الرصيف يقصيك يوم الامتحان."],
  stalls: ["Au troisième calage, le candidat est déclaré inapte.", "عند توقف المحرك للمرة الثالثة يعتبر المترشح غير مؤهل."],
  stopped: ["La marche arrière se fait d'un seul coup, sur 20 m, sans s'arrêter.", "الرجوع إلى الخلف يتم دفعة واحدة على 20 مترا دون توقف."],
  side: ["Il faut passer à gauche de la barre avant de tourner.", "يجب المرور على يسار العمود قبل الانعطاف."],
  moves: ["Deux corrections au plus pour se garer.", "تصحيحان على الأكثر عند التوقف."],
};
const PLANS: { id: PlanId; title: T2; desc: T2 }[] = [
  { id: "entrainement", title: ["Terrain d'entraînement", "ساحة التدريب"], desc: ["Le plan avec les étapes : marche arrière, poteau, demi-tour, garage.", "المخطط بالمراحل: الرجوع، العمود، نصف دورة، المرآب."] },
  { id: "examen", title: ["Terrain de l'examen", "ساحة الامتحان"], desc: ["Le plan du jour J : marche arrière, barre, créneau, garage.", "مخطط يوم الامتحان: الرجوع، العمود، التوقف بين الأعمدة، المرآب."] },
];

interface Hud {
  gear: Gear;
  running: boolean;
  epb: boolean;
  blinker: Blinker;
  stalls: number;
  step: number;
  misses: number;
  tip: Tip;
  steer: T2 | null;
  measure: { text: T2; hit: boolean } | null;
  fault: Fault | null;
  over: "passed" | "failed" | null;
  turns: number;
  look: boolean;
  report: { time: number; stalls: number; faults: Exam["faults"] } | null;
}
interface Game { car: Car; exam: Exam; view: View; coach: Coach }
interface Run { plan: PlanId; mode: Mode; step: number; key: number }

const Icon = ({ d, flip }: { d: string; flip?: boolean }) => (
  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden style={flip ? { transform: "scaleX(-1)" } : undefined}>
    <path d={d} />
  </svg>
);
const ARROW = "M4 12h15M13 6l6 6-6 6", GLASS = "M3 18 8 6h11l2 12ZM13 3v18", BACK = "M9 7 4 12l5 5M4 12h10a5 5 0 0 1 0 10h-2", CLOSE = "M6 6l12 12M18 6 6 18", PAUSE = "M8 5v14M16 5v14", EYE = "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12ZM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z";

/** Simulation du plateau : accueil, conduite, résultat. `sound` : réglage de l'application. */
export function Plateau({ sound, onExit }: { sound: boolean; onExit: () => void }) {
  const [run, setRun] = useState<Run | null>(null);
  return (
    <div className="plateau fixed inset-0 z-[80] overflow-hidden bg-[#10151a] text-white">
      {run ? <Drive key={run.key} run={run} sound={sound} onMenu={() => setRun(null)} onAgain={(step) => setRun({ ...run, step, key: run.key + 1 })} /> : <Menu onExit={onExit} onStart={(r) => setRun({ ...r, key: 1 })} />}
    </div>
  );
}

function Menu({ onExit, onStart }: { onExit: () => void; onStart: (r: Omit<Run, "key">) => void }) {
  const { lang, t } = useLang(), L = (p: T2) => p[lang === "ar" ? 1 : 0];
  const [plan, setPlan] = useState<PlanId>("entrainement");
  const [help, setHelp] = useState(true);
  const [step, setStep] = useState(0);
  const steps = getPlan(plan).steps;
  const start = () => {
    // Sur le site : plein écran et paysage quand le navigateur le permet.
    const root = document.documentElement, o = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
    if (!("ReactNativeWebView" in window) && matchMedia("(pointer: coarse)").matches) void root.requestFullscreen?.().then(() => o.lock?.("landscape")).catch(() => {});
    onStart({ plan, mode: help ? "guide" : "examen", step: help ? step : 0 });
  };
  return (
    <div className="absolute inset-0 overflow-y-auto overscroll-contain" lang={lang} dir={lang === "ar" ? "rtl" : "ltr"}>
      <div className="mx-auto flex min-h-full max-w-[880px] flex-col justify-center gap-3 px-[max(16px,env(safe-area-inset-left))] py-3">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <h1 className="text-[22px] font-extrabold leading-tight">{t("Épreuve de manœuvres en 3D", "اختبار المناورات ثلاثي الأبعاد")}</h1>
            <p className="mt-1 text-[14px] text-white/75">{t("Au volant d'une Peugeot 308 rouge, boîte manuelle. Tourne ton téléphone à l'horizontale.", "خلف مقود بوجو 308 حمراء بعلبة سرعات يدوية. أدر هاتفك أفقيا.")}</p>
          </div>
          <RoundButton label={t("Fermer", "إغلاق")} onClick={onExit}><Icon d={CLOSE} /></RoundButton>
        </div>
        <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label={t("Terrain", "الساحة")}>
          {PLANS.map((p) => (
            <button
              key={p.id}
              type="button"
              role="radio"
              aria-checked={plan === p.id}
              onClick={() => { setPlan(p.id); setStep(0); }}
              className={`rounded-[16px] border-2 px-4 py-3 text-start ${plan === p.id ? "border-[#19d3a2] bg-white/12" : "border-white/20 bg-white/5"}`}
            >
              <span className="block text-[17px] font-extrabold">{L(p.title)}</span>
              <span className="mt-1 block text-[14px] leading-snug text-white/75">{L(p.desc)}</span>
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2 rounded-[14px] bg-white/8 p-1" role="radiogroup" aria-label={t("Aide", "المساعدة")}>
          {([[true, t("Avec aide", "مع المساعدة")], [false, t("Comme à l'examen", "كما في الامتحان")]] as const).map(([v, label]) => (
            <button key={label} type="button" role="radio" aria-checked={help === v} onClick={() => setHelp(v)} className={`min-h-11 rounded-[11px] px-3 text-[15px] font-bold ${help === v ? "bg-white text-[#17191c]" : "text-white/80"}`}>{label}</button>
          ))}
        </div>
        <p className="text-[14px] text-white/75">
          {help
            ? t("Trajet au sol, conseils et distances. Une faute ne t'arrête pas : tu recommences l'étape.", "المسار على الأرض ونصائح ومسافات. الخطأ لا يوقفك: تعيد المرحلة.")
            : t("Ni trajet ni conseils. Barre touchée, trottoir monté ou trois calages : éliminé. Deux essais par manœuvre.", "دون مسار ولا نصائح. لمس عمود أو صعود الرصيف أو توقف المحرك ثلاث مرات: إقصاء. محاولتان لكل مناورة.")}
        </p>
        <div className="flex flex-col gap-3 sm:flex-row">
        {help && (
          <label className="flex flex-1 items-center gap-3 text-[15px] font-bold">
            {t("Dès l'étape", "من المرحلة")}
            <select value={step} onChange={(e) => setStep(+e.target.value)} className="min-h-11 min-w-0 flex-1 rounded-[11px] border border-white/30 bg-[#1b232b] px-3 text-[15px] text-white">
              {steps.map((s, i) => <option key={s.id} value={i}>{`${i + 1}. ${L(s.title)}`}</option>)}
            </select>
          </label>
        )}
        <button type="button" onClick={start} className="min-h-[50px] flex-1 rounded-[14px] bg-[#c8102e] px-6 text-[17px] font-extrabold shadow-[0_4px_0_#8d0b20] active:translate-y-[3px] active:shadow-none">
          {t("Prendre le volant", "ابدأ القيادة")}
        </button>
        </div>
      </div>
    </div>
  );
}

function Drive({ run, sound, onMenu, onAgain }: { run: Run; sound: boolean; onMenu: () => void; onAgain: (step: number) => void }) {
  const { lang, t } = useLang(), L = (p: T2) => p[lang === "ar" ? 1 : 0], guide = run.mode === "guide";
  const canvas = useRef<HTMLCanvasElement>(null), game = useRef<Game | null>(null), car = useRef<Car | null>(null), audio = useRef<CarAudio | null>(null);
  const hands = useRef<Hands>(new Hands());
  const paint = useRef(new Set<() => void>());
  const wheelPtr = useRef<{ id: number; a: number } | null>(null), lookPtr = useRef<{ id: number; x: number; y: number } | null>(null);
  const keys = useRef(new Set<string>());
  const mirrorL = useRef<HTMLButtonElement>(null), mirrorR = useRef<HTMLButtonElement>(null);
  const [hud, setHud] = useState<Hud | null>(null);
  const [toast, setToast] = useState<{ text: T2; bad: boolean; n: number } | null>(null);
  const [paused, setPaused] = useState(false);
  const [prefs, setPrefs] = useState<Prefs>(readPrefs);
  const [cam, setCam] = useState<Camera>("driver");
  const [look, setLook] = useState<Look>("front");
  const [broken, setBroken] = useState(false);
  const [mute, setMute] = useState(!sound);
  const pausedRef = useRef(false);
  const plan = getPlan(run.plan);

  const say = useCallback((text: T2, bad = false) => setToast((p) => ({ text, bad, n: (p?.n ?? 0) + 1 })), []);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), toast.bad ? 4200 : 2400);
    return () => clearTimeout(id);
  }, [toast]);
  useEffect(() => { pausedRef.current = paused; }, [paused]);
  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { /* stockage refusé : le réglage vaut pour cette fois */ }
  }, [prefs]);

  /* rétroviseurs agrandis : dessinés dans la scène, à la place des cadres de la page */
  const place = useCallback(() => {
    const g = game.current, c = canvas.current;
    if (!g || !c) return;
    const b = c.getBoundingClientRect(), r = (el: HTMLElement | null) => {
      if (!el) return undefined;
      const q = el.getBoundingClientRect();
      return { x: q.left - b.left + 2, y: q.top - b.top + 2, w: q.width - 4, h: q.height - 4 };
    };
    const l = r(mirrorL.current), rr = r(mirrorR.current);
    g.view.insets = { ...(l && { left: l }), ...(rr && { right: rr }) };
  }, []);

  /* ───── boucle ───── */
  useEffect(() => {
    const el = canvas.current!, at = plan.steps[run.step].path[0], h = hands.current;
    let view: View;
    try {
      view = new View(el, plan);
    } catch {
      const id = requestAnimationFrame(() => setBroken(true)); // appareil sans WebGL
      return () => cancelAnimationFrame(id);
    }
    const c = new Car(at), exam = new Exam(plan, run.mode, c, run.step), coach = new Coach(), snd = new CarAudio();
    snd.on = sound;
    snd.unlock();
    game.current = { car: c, exam, view, coach };
    car.current = c;
    audio.current = snd;
    const box = new ResizeObserver(() => { view.resize(el.clientWidth, el.clientHeight); place(); });
    box.observe(el);
    view.resize(el.clientWidth, el.clientHeight);
    if (run.mode === "guide") view.label(plan, lang === "ar" ? 1 : 0);
    const guideOn = () => {
      view.world.setGuide(run.mode === "guide" ? exam.step.path : null);
      view.world.aimAt(exam.step.id);
    };
    guideOn();
    let raf = 0, last = 0, time = 0, hudAt = 0, ended = 0, stop = false;
    const frame = (now: number) => {
      if (stop) return;
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, Math.max(0, (now - (last || now)) / 1000));
      last = now;
      if (pausedRef.current) return;
      time += dt;
      /* clavier (ordinateur) */
      const k = keys.current;
      if (k.size) {
        const turn = (k.has("ArrowLeft") ? 1 : 0) - (k.has("ArrowRight") ? 1 : 0);
        if (turn) c.turn(turn * 4.6 * dt);
      }
      if (!exam.over && !exam.fault) c.update(dt, h, !!wheelPtr.current || c.kmh < 9);
      else c.update(dt, { clutch: 1, brake: 1, gas: 0 });
      for (const e of c.takeEvents()) {
        if (e === "stall") { snd.stall(); navigator.vibrate?.(160); say(["Calé !", "توقف المحرك!"], true); }
        else if (e === "crunch") snd.crunch();
        else if (e === "gear") snd.gear();
        else if (e === "epbOff" || e === "epbOn") snd.gear();
        if (e === "epbOff") say(["Frein à main desserré", "تم تحرير فرامل الوقوف"]);
        const why = REFUSED[e];
        if (why) say(why);
      }
      for (const e of exam.update(dt, c)) {
        if (e.type === "bar") { view.world.hit(e.bar.id, e.vx, e.vy); snd.clang(); navigator.vibrate?.(120); }
        else if (e.type === "kerb") { snd.thud(); if (e.up) c.bump(0.45); navigator.vibrate?.(60); }
        else if (e.type === "wall") say(["Bord du terrain : reviens vers le plateau.", "حافة الميدان: ارجع نحو الساحة."]);
        else if (e.type === "step") { snd.chime(true); guideOn(); if (run.mode === "guide") say(["Étape réussie", "نجحت في المرحلة"]); }
        else if (e.type === "end") snd.chime(e.passed);
        else if (e.type === "fault" && run.mode === "guide" && !exam.fault) say([`${FAULTS[e.fault][0]}. ${WHY[e.fault][0]}`, `${FAULTS[e.fault][1]}. ${WHY[e.fault][1]}`], true);
      }
      view.render(dt, c, { onKerb: exam.onKerb, ringUp: h.ringUp, knob: h.knob });
      snd.update(c, time);
      for (const f of paint.current) f();
      if (exam.over || exam.fault) ended += dt;
      else ended = 0;
      hudAt += dt;
      if (hudAt > 0.12) {
        hudAt = 0;
        // On laisse voir la barre tomber avant d'afficher le résultat.
        const help = run.mode === "guide", show = ended > 1.3;
        const next: Hud = {
          gear: c.gear, running: c.running, epb: c.epb, blinker: c.blinker, stalls: exam.stalls(c), step: exam.index, misses: exam.misses,
          tip: help ? coach.tip(c, exam) : { text: exam.step.text }, steer: help ? coach.steer(c, exam) : null, measure: help ? coach.measure(c, exam) : null,
          fault: show ? exam.fault : null, over: show ? exam.over : null, turns: Math.round((c.wheel / (2 * Math.PI)) * 4) / 4, look: view.lookingFront,
          report: show && exam.over ? { time: Math.round(exam.time), stalls: exam.stalls(c), faults: exam.faults } : null,
        };
        setHud((p) => (p && JSON.stringify(p) === JSON.stringify(next) ? p : next));
      }
    };
    raf = requestAnimationFrame(frame);
    const hide = () => { if (document.hidden) setPaused(true); };
    document.addEventListener("visibilitychange", hide);
    return () => {
      stop = true;
      cancelAnimationFrame(raf);
      box.disconnect();
      document.removeEventListener("visibilitychange", hide);
      snd.dispose();
      view.dispose();
      game.current = null;
      car.current = null;
    };
    // Une partie = un montage : tout est recréé par `key` quand on recommence.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { audio.current?.setOn(!mute && !paused); }, [mute, paused]);
  useEffect(() => { if (game.current) game.current.view.camera = cam; }, [cam]);
  useEffect(() => { if (game.current) game.current.view.cabin.tilt(prefs.low); }, [prefs.low]);
  const ready = hud !== null;
  useEffect(place, [place, prefs.mirrors, cam, ready]);

  /* ───── clavier ───── */
  useEffect(() => {
    let clutchUp = 0;
    const h = hands.current;
    const down = (e: KeyboardEvent) => {
      if (e.repeat) return void (/^(Arrow|Space)/.test(e.code) && e.preventDefault());
      const c = car.current;
      if (!c) return;
      keys.current.add(e.code);
      if (/^(Arrow|Space)/.test(e.code)) e.preventDefault();
      if (e.code === "Space") { cancelAnimationFrame(clutchUp); h.clutch = 1; }
      if (e.code === "ArrowUp") h.gas = 0.35;
      if (e.code === "ArrowDown") h.brake = 0.6;
      if (e.code === "Enter") c.startStop();
      if (/^(Digit|Numpad)[0-6]$/.test(e.code)) c.shift(+e.code.slice(-1) as Gear);
      if (e.key === "r" || e.key === "R") c.shift(-1);
      if (e.key === "p" || e.key === "P") c.toggleEpb();
      if (e.code === "Escape") setPaused((p) => !p);
    };
    const up = (e: KeyboardEvent) => {
      keys.current.delete(e.code);
      if (e.code === "ArrowUp") h.gas = 0;
      if (e.code === "ArrowDown") h.brake = 0;
      if (e.code === "Space") {
        // Au clavier, la pédale remonte doucement : 2,4 s de course.
        let t0 = 0;
        const lift = (now: number) => {
          t0 ||= now;
          h.clutch = Math.max(0, 1 - (now - t0) / 2400);
          if (h.clutch > 0) clutchUp = requestAnimationFrame(lift);
        };
        clutchUp = requestAnimationFrame(lift);
      }
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      cancelAnimationFrame(clutchUp);
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, []);

  /* ───── volant et regard, sur l'image ───── */
  const angle = (e: PointerEvent) => {
    const w = game.current?.view.wheelCircle(), b = canvas.current!.getBoundingClientRect();
    if (!w) return null;
    const x = e.clientX - b.left - w.x, y = e.clientY - b.top - w.y, d = Math.hypot(x, y);
    return { a: Math.atan2(-y, x), d: d / w.r };
  };
  const onDown = (e: PointerEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    audio.current?.unlock();
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = angle(e);
    if (p && p.d < 1.35 && !wheelPtr.current) wheelPtr.current = { id: e.pointerId, a: p.a };
    else if (!lookPtr.current) lookPtr.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
  };
  const onMove = (e: PointerEvent) => {
    const w = wheelPtr.current, l = lookPtr.current, g = game.current;
    if (!g) return;
    if (w?.id === e.pointerId) {
      const p = angle(e);
      if (!p) return;
      let d = p.a - w.a;
      if (d > Math.PI) d -= 2 * Math.PI;
      if (d < -Math.PI) d += 2 * Math.PI;
      w.a = p.a;
      // Tout près du moyeu, un petit geste ferait un tour entier : on l'ignore.
      if (p.d > 0.22) g.car.turn(d * 1.5);
    } else if (l?.id === e.pointerId) {
      g.view.drag(e.clientX - l.x, e.clientY - l.y);
      l.x = e.clientX;
      l.y = e.clientY;
    }
  };
  const onUp = (e: PointerEvent) => {
    if (wheelPtr.current?.id === e.pointerId) wheelPtr.current = null;
    if (lookPtr.current?.id === e.pointerId) lookPtr.current = null;
  };
  const see = (to: Look) => {
    const n = look === to && hud && !hud.look ? "front" : to;
    setLook(n);
    game.current?.view.look(n);
  };
  const tilt = useTap(() => setPrefs((p) => ({ ...p, low: !p.low })));
  const retry = () => {
    const g = game.current;
    if (!g) return;
    g.exam.retry(g.car);
    g.view.world.reset();
    g.coach.reset();
    Object.assign(hands.current, { clutch: 0, brake: 0, gas: 0 });
    see("front");
    setPaused(false);
    setToast(null);
  };

  if (broken)
    return (
      <Panel lang={lang} title={t("La 3D ne marche pas ici", "العرض ثلاثي الأبعاد غير متاح هنا")}>
        <p>{t("Ce téléphone ou ce navigateur n'affiche pas la 3D (WebGL). Mets à jour Chrome ou le composant WebView Android, puis réessaie.", "هذا الهاتف أو المتصفح لا يعرض الرسوم ثلاثية الأبعاد (WebGL). حدّث Chrome أو مكون WebView ثم أعد المحاولة.")}</p>
        <Row><Big onClick={onMenu}>{t("Retour", "رجوع")}</Big></Row>
      </Panel>
    );
  const step = plan.steps[hud?.step ?? run.step], focus: Focus | undefined = guide ? hud?.tip.focus : undefined;
  const wheelText = (() => {
    const v = hud?.turns ?? 0, n = Math.abs(v), whole = Math.floor(n), f = ["", "¼", "½", "¾"][Math.round((n - whole) * 4)];
    if (!n) return t("Volant droit", "المقود مستقيم");
    const q = `${whole || ""}${f}`;
    return v > 0 ? t(`${q} tour à gauche`, `${q} دورة يسارا`) : t(`${q} tour à droite`, `${q} دورة يمينا`);
  })();
  const dir = lang === "ar" ? "rtl" : "ltr";
  const blink = (b: Blinker) => car.current?.setBlinker(b);

  return (
    // Les commandes gardent leur place réelle (volant à gauche, pédales dans l'ordre) même en arabe.
    <div className="absolute inset-0 select-none" dir="ltr" lang={lang}>
      <canvas ref={canvas} data-testid="plateau-canvas" className="absolute inset-0 size-full touch-none bg-black" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} />

      {/* haut : pause, consigne, rétroviseurs */}
      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 px-[max(8px,env(safe-area-inset-left))] pt-2">
        <div className="pointer-events-auto flex gap-2">
          <RoundButton size={40} label={t("Pause", "توقف مؤقت")} onClick={() => setPaused(true)}><Icon d={PAUSE} /></RoundButton>
          {prefs.mirrors && cam === "driver" && <button ref={mirrorL} type="button" aria-label={t("Rétroviseur gauche : baisser ou relever", "المرآة اليسرى: خفض أو رفع")} {...tilt} className="plateau-mirror touch-none rounded-[10px] border-2 border-black/70" />}
        </div>
        <div dir={dir} className="min-w-0 max-w-[430px] flex-1 rounded-[12px] bg-black/60 px-3 py-1.5 text-center" aria-live="polite">
          <p className="truncate text-[13px] font-bold text-white/80">
            {`${(hud?.step ?? run.step) + 1}/${plan.steps.length} · ${L(step.title)}`}
            {!guide && ` · ${t("Essai", "المحاولة")} ${Math.min(2, (hud?.misses ?? 0) + 1)}/2 · ${t("Calages", "التوقفات")} ${hud?.stalls ?? 0}/3`}
          </p>
          <p className="text-[14px] font-bold leading-snug">{L(hud?.tip.text ?? step.text)}</p>
          {hud?.measure && <p className={`mt-0.5 text-[15px] font-extrabold ${hud.measure.hit ? "text-[#5ff0c4]" : "text-[#ffd24a]"}`}>{L(hud.measure.text)}</p>}
        </div>
        {prefs.mirrors && cam === "driver" ? <button ref={mirrorR} type="button" aria-label={t("Rétroviseur droit : baisser ou relever", "المرآة اليمنى: خفض أو رفع")} {...tilt} className="plateau-mirror pointer-events-auto touch-none rounded-[10px] border-2 border-black/70" /> : <span className="w-10" />}
      </div>

      {/* regard */}
      <div className="absolute right-[max(8px,env(safe-area-inset-right))] flex gap-2" style={{ bottom: 146 }}>
        {guide && <RoundButton size={40} label={t("Changer de vue", "تغيير المنظر")} active={cam !== "driver"} onClick={() => setCam((c) => VIEWS[(VIEWS.indexOf(c) + 1) % VIEWS.length])}><Icon d={EYE} /></RoundButton>}
        <RoundButton size={40} label={t("Regarder à gauche", "انظر يسارا")} active={look === "left" && !hud?.look} onClick={() => see("left")}><Icon d={ARROW} flip /></RoundButton>
        <RoundButton size={40} label={t("Regarder derrière", "انظر إلى الخلف")} active={look === "back" && !hud?.look} onClick={() => see("back")}><Icon d={BACK} /></RoundButton>
        <RoundButton size={40} label={t("Petite vitre arrière droite", "النافذة الخلفية اليمنى الصغيرة")} glow={guide && step.id === "creneau" && !!hud?.measure && look !== "quarter"} active={look === "quarter" && !hud?.look} onClick={() => see("quarter")}><Icon d={GLASS} /></RoundButton>
        <RoundButton size={40} label={t("Regarder à droite", "انظر يمينا")} active={look === "right" && !hud?.look} onClick={() => see("right")}><Icon d={ARROW} /></RoundButton>
      </div>

      {/* gauche : démarrage, frein de stationnement, clignotants */}
      <div className="absolute bottom-2 left-[max(8px,env(safe-area-inset-left))] grid grid-cols-2 gap-2">
        <RoundButton label="START/STOP" glow={focus === "start"} tone={hud?.running ? "bg-emerald-700/80" : "bg-black/60"} onClick={() => { audio.current?.unlock(); car.current?.startStop(); }}>
          <span className="text-center text-[9px] font-extrabold leading-[10px]">START<br />STOP</span>
        </RoundButton>
        <RoundButton label={t("Frein de stationnement", "فرامل الوقوف")} glow={focus === "epb"} tone={hud?.epb ? "bg-red-600/90" : "bg-black/60"} onClick={() => car.current?.toggleEpb()}><span className="text-[19px] font-extrabold">P</span></RoundButton>
        <RoundButton label={t("Clignotant gauche", "الوامض الأيسر")} active={hud?.blinker === "left"} onClick={() => blink("left")}><Icon d="M20 9h-9V4l-8 8 8 8v-5h9Z" /></RoundButton>
        <RoundButton label={t("Clignotant droit", "الوامض الأيمن")} active={hud?.blinker === "right"} onClick={() => blink("right")}><Icon d="M4 9h9V4l8 8-8 8v-5H4Z" /></RoundButton>
      </div>
      <p dir={dir} className="pointer-events-none absolute bottom-[112px] left-[max(8px,env(safe-area-inset-left))] rounded-[9px] bg-black/60 px-2 py-1 text-[13px] font-bold leading-snug">
        {wheelText}
        {hud?.steer && <span className="block text-[#5ff0c4]">{t("Vise : ", "الهدف: ")}{L(hud.steer)}</span>}
      </p>

      {(cam !== "driver" || (hud && !hud.look)) && (
        <div className="absolute bottom-2 left-[calc(max(8px,env(safe-area-inset-left))+150px)]"><HandWheel car={car} paint={paint} label={t("Volant", "المقود")} /></div>
      )}

      {/* droite : levier et pédales, dans l'ordre réel */}
      <div className="absolute bottom-2 right-[max(8px,env(safe-area-inset-right))] flex items-end gap-2">
        <GearGate car={car} hands={hands} paint={paint} glow={focus === "gear"} target={focus === "gear" ? hud?.tip.gear : undefined} gear={hud?.gear ?? 0} label={t("Levier de vitesses", "مبدل السرعات")} onShift={() => navigator.vibrate?.(18)} />
        <Pedal kind="clutch" label={t("Embrayage", "القابض")} hands={hands} paint={paint} sticky={prefs.sticky} zone={guide} glow={focus === "clutch"} />
        <Pedal kind="brake" label={t("Frein", "الفرامل")} hands={hands} paint={paint} sticky={false} zone={false} glow={focus === "brake"} />
        <Pedal kind="gas" label={t("Accél.", "المسرّع")} hands={hands} paint={paint} sticky={false} zone={false} glow={focus === "gas"} />
      </div>

      {toast && !hud?.fault && !hud?.over && (
        <div key={toast.n} role="status" dir={dir} className={`plateau-toast pointer-events-none absolute left-1/2 top-[38%] max-w-[min(440px,60%)] -translate-x-1/2 rounded-[14px] px-4 py-2 text-center text-[15px] font-extrabold ${toast.bad ? "bg-[#b0102a]" : "bg-[#0f6e56]"}`}>{L(toast.text)}</div>
      )}

      {hud?.over ? (
        <Panel lang={lang} title={hud.over === "passed" ? t("Épreuve réussie", "نجحت في الاختبار") : t("Éliminé", "إقصاء")} good={hud.over === "passed"}>
          {hud.over === "failed" && hud.report?.faults.length ? <p className="mb-1">{L(WHY[hud.report.faults[hud.report.faults.length - 1].fault])}</p> : null}
          {hud.report && <Report report={hud.report} steps={plan.steps.map((x) => x.title)} L={L} t={t} />}
          <Row>
            <Big onClick={() => onAgain(0)}>{t("Recommencer", "أعد المحاولة")}</Big>
            <Big plain onClick={onMenu}>{t("Menu", "القائمة")}</Big>
          </Row>
        </Panel>
      ) : hud?.fault ? (
        <Panel lang={lang} title={L(FAULTS[hud.fault])}>
          <p>{L(WHY[hud.fault])}</p>
          {!guide && <p className="mt-1 font-bold">{t("Il te reste un essai pour cette manœuvre.", "بقيت لك محاولة واحدة لهذه المناورة.")}</p>}
          <Row><Big onClick={retry}>{t("Recommencer l'étape", "أعد المرحلة")}</Big></Row>
        </Panel>
      ) : paused ? (
        <Panel lang={lang} title={t("Pause", "توقف مؤقت")}>
          <div className="grid gap-2">
            <Toggle on={prefs.sticky} onChange={(v) => setPrefs((p) => ({ ...p, sticky: v }))} label={t("L'embrayage reste où je le laisse", "يبقى القابض حيث أتركه")} />
            <Toggle on={prefs.mirrors} onChange={(v) => setPrefs((p) => ({ ...p, mirrors: v }))} label={t("Rétroviseurs agrandis", "مرايا مكبرة")} />
            <Toggle on={prefs.low} onChange={(v) => setPrefs((p) => ({ ...p, low: v }))} label={t("Rétroviseurs baissés vers les roues", "مرايا مخفضة نحو العجلات")} />
            <Toggle on={!mute} onChange={(v) => setMute(!v)} label={t("Sons", "الأصوات")} />
          </div>
          <Row>
            <Big onClick={() => setPaused(false)}>{t("Reprendre", "متابعة")}</Big>
            {guide && <Big plain onClick={retry}>{t("Recommencer l'étape", "أعد المرحلة")}</Big>}
            <Big plain onClick={onMenu}>{t("Quitter", "خروج")}</Big>
          </Row>
        </Panel>
      ) : null}

      <div className="plateau-turn absolute inset-0 place-items-center bg-[#10151a] p-6 text-center" dir={dir}>
        <div className="max-w-[320px]">
          <svg viewBox="0 0 64 64" width="72" height="72" className="mx-auto" fill="none" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="8" y="22" width="48" height="26" rx="5" /><path d="M20 12a20 20 0 0 1 26 2M47 6v9h-9" /></svg>
          <p className="mt-3 text-[20px] font-extrabold">{t("Tourne ton téléphone", "أدر هاتفك")}</p>
          <p className="mt-1 text-[15px] text-white/75">{t("La conduite se fait à l'horizontale, comme devant un pare-brise.", "القيادة تكون أفقيا، كأنك أمام الزجاج الأمامي.")}</p>
          <Row><Big plain onClick={onMenu}>{t("Quitter", "خروج")}</Big></Row>
        </div>
      </div>
    </div>
  );
}

function Report({ report, steps, L, t }: { report: NonNullable<Hud["report"]>; steps: T2[]; L: (p: T2) => string; t: (fr: string, ar: string) => string }) {
  const { time: s, stalls, faults } = report, time = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  return (
    <>
      <p>{t(`Durée ${time} · ${stalls} calage${stalls > 1 ? "s" : ""}`, `المدة ${time} · توقفات المحرك: ${stalls}`)}</p>
      {faults.length ? (
        <ul className="mt-2 grid gap-1">
          {faults.slice(-6).map((f, i) => <li key={i} className="rounded-[9px] bg-white/10 px-3 py-1.5 text-[14px]"><b>{L(FAULTS[f.fault])}</b> : {L(steps[f.step])}</li>)}
        </ul>
      ) : <p className="mt-1">{t("Aucune faute.", "دون أي خطأ.")}</p>}
    </>
  );
}
function Panel({ title, children, lang, good }: { title: string; children: ReactNode; lang: string; good?: boolean }) {
  return (
    <div role="dialog" aria-label={title} dir={lang === "ar" ? "rtl" : "ltr"} className="absolute inset-0 z-10 grid place-items-center overflow-y-auto bg-black/55 p-3">
      <div className="w-full max-w-[470px] rounded-[18px] border border-white/20 bg-[#18212a] p-4 text-[15px] leading-snug">
        <h2 className={`mb-2 text-[20px] font-extrabold ${good ? "text-[#5ff0c4]" : ""}`}>{title}</h2>
        {children}
      </div>
    </div>
  );
}
const Row = ({ children }: { children: ReactNode }) => <div className="mt-3 flex flex-wrap gap-2">{children}</div>;
const Big = ({ children, onClick, plain }: { children: ReactNode; onClick: () => void; plain?: boolean }) => (
  <button type="button" onClick={onClick} className={`min-h-11 flex-1 whitespace-nowrap rounded-[12px] px-4 text-[15px] font-extrabold ${plain ? "border border-white/35 bg-white/5" : "bg-[#c8102e]"}`}>{children}</button>
);
const Toggle = ({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) => (
  <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} className="flex min-h-10 items-center gap-3 text-start text-[15px] font-bold">
    <span className={`relative h-6 w-11 shrink-0 rounded-full ${on ? "bg-[#19b48a]" : "bg-white/25"}`} dir="ltr"><span className={`absolute top-0.5 size-5 rounded-full bg-white transition-[left] ${on ? "left-[22px]" : "left-0.5"}`} /></span>
    {label}
  </button>
);
